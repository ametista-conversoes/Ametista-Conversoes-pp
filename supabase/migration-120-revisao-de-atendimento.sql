-- Ametista Conversões — Fase 67: Revisão de atendimento (Partes 1 a 5).
--
-- Como usar: `npx supabase db query --remote --yes -f`. Seguro rodar de novo.
-- Só ADICIONA (nenhum dado existente muda; a função de soma de leads ganha
-- uma coluna nova no fim).
--
-- Tudo aqui é dado de trabalho do gestor: RLS só admin/gestor. O cliente vê
-- só o Roteiro v2 publicado (PDF em Arquivos + seção na Análise do Gestor),
-- que já tem o RLS dele.
--
-- 1. clients.segment (odontologia, médico, estética, fisioterapia, nutrição,
--    outro) e clients.allow_price_talk (a C.A.S.S.I.E. pode citar preço,
--    desconto e "grátis"; padrão: pode — decisão do usuário, cada cliente
--    escolhe).
-- 2. metrics_lead_totals ganha scheduled_leads (leads com status Agendado —
--    decisão do usuário) para lead → agendamento.
-- 3. Ciclos, conversas, prints (bucket privado), histórico e respostas
--    rápidas geradas.
-- 4. Prints apagados 90 dias depois de o ciclo encerrar (função `metrics`
--    /daily, pela API do Storage), com registro no histórico.
-- 5. Push ao cliente quando o Roteiro v2 é publicado: o cron de 1 em 1
--    minuto (notifications/tick) detecta os ciclos publicados.
-- 6. cassie_model_config 'revisao_atendimento' (modelo intermediário).

-- ------------------------------------------------ 1. cliente
alter table public.clients
  add column if not exists segment text check (segment in ('odontologia', 'medico', 'estetica', 'fisioterapia', 'nutricao', 'outro')),
  add column if not exists allow_price_talk boolean not null default true;

-- ------------------------------------------------ 2. agendados no funil
drop function if exists public.metrics_lead_totals(uuid[], date, date);
create function public.metrics_lead_totals(p_client_ids uuid[], p_start date, p_end date)
returns table (
  client_id uuid,
  leads bigint,
  sale_leads bigint,
  qualified_leads bigint,
  scheduled_leads bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  with l as (
    select f.client_id,
           coalesce(f.contact_key, 'id:' || f.id::text) as k,
           f.status::text as status,
           (coalesce(f.submitted_at, f.created_at) at time zone 'America/Manaus')::date as d
      from public.form_responses f
     where f.client_id = any(p_client_ids)
    union all
    select m.client_id,
           coalesce(public.normalize_contact_key(m.contact), 'id:' || m.id::text),
           m.status::text,
           (m.created_at at time zone 'America/Manaus')::date
      from public.manual_leads m
     where m.client_id = any(p_client_ids)
  )
  select client_id,
         count(distinct k),
         count(distinct k) filter (where status = 'venda'),
         count(distinct k) filter (where status in ('qualificado', 'agendado', 'venda')),
         count(distinct k) filter (where status = 'agendado')
    from l
   where d between p_start and p_end
   group by client_id
$$;
revoke execute on function public.metrics_lead_totals(uuid[], date, date) from public, anon;
grant execute on function public.metrics_lead_totals(uuid[], date, date) to authenticated, service_role;

-- ------------------------------------------------ 3. ciclos
create table if not exists public.service_review_cycles (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  reference_month date not null check (extract(day from reference_month) = 1),
  status text not null default 'coletando'
    check (status in ('coletando', 'classificando', 'respostas_em_revisao', 'roteiro_publicado', 'medindo_resultado', 'encerrado')),
  -- respostas rápidas que o cliente já usa (coladas pelo gestor) — vão para a IA
  current_quick_replies text,
  -- mudanças de processo e meta do Roteiro v2
  process_changes text,
  next_month_goal text,
  -- mês em que o "depois" é medido (mês seguinte ao da publicação)
  measure_month date,
  published_at timestamptz,
  roteiro_file_id uuid references public.file_items (id) on delete set null,
  manager_analysis_id uuid references public.manager_analyses (id) on delete set null,
  closed_at timestamptz,
  prints_deleted_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, reference_month)
);
drop trigger if exists set_updated_at on public.service_review_cycles;
create trigger set_updated_at before update on public.service_review_cycles
  for each row execute procedure public.set_updated_at();

create table if not exists public.service_review_conversations (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.service_review_cycles (id) on delete cascade,
  position integer not null default 0,
  final_label text check (final_label in ('novo', 'qualificado', 'agendado', 'venda', 'perdido')),
  first_response_minutes numeric check (first_response_minutes >= 0),
  loss_point text check (loss_point in ('sem_resposta', 'so_preco', 'preco_alto', 'horario_distancia', 'nao_qualificado', 'faltou', 'sumiu_meio', 'outro')),
  loss_point_other text,
  lead_question text,
  clinic_answer text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists service_review_conversations_cycle_idx on public.service_review_conversations (cycle_id, position);
drop trigger if exists set_updated_at on public.service_review_conversations;
create trigger set_updated_at before update on public.service_review_conversations
  for each row execute procedure public.set_updated_at();

create table if not exists public.service_review_prints (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.service_review_cycles (id) on delete cascade,
  conversation_id uuid not null references public.service_review_conversations (id) on delete cascade,
  storage_path text not null,
  created_at timestamptz not null default now()
);
create index if not exists service_review_prints_cycle_idx on public.service_review_prints (cycle_id);

create table if not exists public.service_review_history (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.service_review_cycles (id) on delete cascade,
  event text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists service_review_history_cycle_idx on public.service_review_history (cycle_id, created_at);

create table if not exists public.service_review_responses (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.service_review_cycles (id) on delete cascade,
  loss_point text not null,
  shortcut text not null,
  message text not null,
  why text,
  process_recommendation text,
  status text not null default 'rascunho' check (status in ('rascunho', 'aprovada', 'descartada')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists service_review_responses_cycle_idx on public.service_review_responses (cycle_id);
drop trigger if exists set_updated_at on public.service_review_responses;
create trigger set_updated_at before update on public.service_review_responses
  for each row execute procedure public.set_updated_at();

-- Histórico automático das mudanças de status.
create or replace function public.service_review_log_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.service_review_history (cycle_id, event, details) values (new.id, 'ciclo_criado', jsonb_build_object('status', new.status));
  elsif new.status is distinct from old.status then
    insert into public.service_review_history (cycle_id, event, details)
    values (new.id, 'status', jsonb_build_object('de', old.status, 'para', new.status));
  end if;
  return new;
end;
$$;
drop trigger if exists trg_service_review_log_status on public.service_review_cycles;
create trigger trg_service_review_log_status after insert or update of status on public.service_review_cycles
  for each row execute procedure public.service_review_log_status();

-- Bucket privado dos prints (só admin/gestor).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('service-review-prints', 'service-review-prints', false, 10485760, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "admin_gestor_full_service_review_prints_storage" on storage.objects;
create policy "admin_gestor_full_service_review_prints_storage" on storage.objects for all
  using (bucket_id = 'service-review-prints' and public.current_user_role() in ('admin', 'gestor'))
  with check (bucket_id = 'service-review-prints' and public.current_user_role() in ('admin', 'gestor'));

alter table public.service_review_cycles enable row level security;
alter table public.service_review_conversations enable row level security;
alter table public.service_review_prints enable row level security;
alter table public.service_review_history enable row level security;
alter table public.service_review_responses enable row level security;

drop policy if exists "admin_gestor_full_service_review_cycles" on public.service_review_cycles;
create policy "admin_gestor_full_service_review_cycles" on public.service_review_cycles for all
  using (public.current_user_role() in ('admin', 'gestor')) with check (public.current_user_role() in ('admin', 'gestor'));
drop policy if exists "admin_gestor_full_service_review_conversations" on public.service_review_conversations;
create policy "admin_gestor_full_service_review_conversations" on public.service_review_conversations for all
  using (public.current_user_role() in ('admin', 'gestor')) with check (public.current_user_role() in ('admin', 'gestor'));
drop policy if exists "admin_gestor_full_service_review_prints" on public.service_review_prints;
create policy "admin_gestor_full_service_review_prints" on public.service_review_prints for all
  using (public.current_user_role() in ('admin', 'gestor')) with check (public.current_user_role() in ('admin', 'gestor'));
drop policy if exists "admin_gestor_le_service_review_history" on public.service_review_history;
create policy "admin_gestor_le_service_review_history" on public.service_review_history for select
  using (public.current_user_role() in ('admin', 'gestor'));
drop policy if exists "admin_gestor_registra_service_review_history" on public.service_review_history;
create policy "admin_gestor_registra_service_review_history" on public.service_review_history for insert
  with check (public.current_user_role() in ('admin', 'gestor'));
drop policy if exists "admin_gestor_full_service_review_responses" on public.service_review_responses;
create policy "admin_gestor_full_service_review_responses" on public.service_review_responses for all
  using (public.current_user_role() in ('admin', 'gestor')) with check (public.current_user_role() in ('admin', 'gestor'));

-- ------------------------------------------------ 5. push do Roteiro v2
alter table public.push_notification_log drop constraint if exists push_notification_log_kind_check;
alter table public.push_notification_log add constraint push_notification_log_kind_check check (kind in (
  'incident_created', 'alert_created', 'client_at_risk', 'meeting_reminder_1h', 'meeting_reminder_15m',
  'smart_goal_overdue', 'renewal_reminder_30d', 'renewal_reminder_7d', 'renewal_reminder_1d',
  'manager_analysis_published', 'manager_analysis_overdue', 'service_script_published'
));

create or replace function public.detect_new_service_scripts_published()
returns table(id uuid)
language plpgsql security definer set search_path = public
as $$
begin
  return query
  insert into public.push_notification_log (kind, entity_id)
  select 'service_script_published', c.id
    from public.service_review_cycles c
    join public.clients cl on cl.id = c.client_id
   where c.published_at is not null and cl.is_demo = false
  on conflict (kind, entity_id) do nothing
  returning push_notification_log.entity_id;
end;
$$;
revoke execute on function public.detect_new_service_scripts_published() from public, anon, authenticated;

-- ------------------------------------------------ 6. modelo da IA
alter table public.cassie_model_config drop constraint if exists cassie_model_config_key_check;
alter table public.cassie_model_config add constraint cassie_model_config_key_check
  check (key in ('assistente', 'analista', 'consultora', 'auditora', 'persuasive_copy', 'analysis_draft', 'eval_judge', 'revisao_atendimento'));
insert into public.cassie_model_config (key, model, reasoning_effort, input_price_usd, cached_input_price_usd, output_price_usd)
select 'revisao_atendimento', model, reasoning_effort, input_price_usd, cached_input_price_usd, output_price_usd
  from public.cassie_model_config where key = 'assistente'
on conflict (key) do nothing;
