-- Ametista Conversões — Métricas com fonte única (1/2): dados-base.
--
-- Como usar: `npx supabase db query --remote --yes -f` (ou SQL Editor).
-- Seguro rodar de novo. Só ADICIONA: nada é apagado aqui (a limpeza dos
-- valores derivados fica na migration-115, depois das telas trocadas).
--
-- 1. clients.contract_start_date — data da contratação, preenchida sozinha
--    no dia em que o cliente é cadastrado (a 1ª mensalidade é paga na hora;
--    as seguintes, todo dia 20 do mês seguinte). Clientes existentes: data de
--    cadastro.
-- 2. Leads sem duplicados: form_responses.contact_key passa a valer também
--    pro Google Forms (preenchido pela resposta de telefone/e-mail) e leads
--    manuais usam o campo "contato". Mesma normalização do formulário do site
--    (`contactKeyFrom`, site-form.ts): tel:<dígitos sem 55> ou email:<minúsculo>.
-- 3. Funções que SÓ SOMAM os dados-base por período (nenhuma fórmula aqui —
--    toda métrica sai de supabase/functions/_shared/metrics.ts). security
--    invoker: o RLS das tabelas vale, então cliente só soma o que é dele.
--    Datas no fuso America/Manaus.
-- 4. client_metric_cache — números do Health Score calculados pelo módulo
--    (função `metrics`), no lugar das colunas roas/revenue de
--    performance_snapshots, que o sync nunca preencheu.

-- ------------------------------------------------ 1. data de contratação
alter table public.clients add column if not exists contract_start_date date;
update public.clients
   set contract_start_date = (created_at at time zone 'America/Manaus')::date
 where contract_start_date is null;
alter table public.clients
  alter column contract_start_date set default ((now() at time zone 'America/Manaus')::date),
  alter column contract_start_date set not null;

-- ------------------------------------------------ 2. chave de contato dos leads
create or replace function public.normalize_contact_key(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_value is null then null
    when p_value !~ '@' and length(regexp_replace(p_value, '\D', '', 'g')) >= 8 then
      'tel:' || case
        when length(regexp_replace(p_value, '\D', '', 'g')) >= 12 and regexp_replace(p_value, '\D', '', 'g') like '55%'
          then substr(regexp_replace(p_value, '\D', '', 'g'), 3)
        else regexp_replace(p_value, '\D', '', 'g')
      end
    when lower(btrim(p_value)) ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then 'email:' || lower(btrim(p_value))
    else null
  end
$$;

-- Google Forms: a resposta chega depois do lead; o 1º telefone (pergunta com
-- "tel/fone/whats/celular/zap" no título) ou e-mail vira a chave do lead.
create or replace function public.fill_form_response_contact_key()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
begin
  select case
           when q.title ~* '(tel|fone|phone|whats|celular|zap)' then public.normalize_contact_key(new.answer_text)
           when new.answer_text ~ '@' then public.normalize_contact_key(new.answer_text)
         end
    into v_key
    from public.form_responses r
    left join public.form_questions q
      on q.connection_id = r.connection_id and q.external_question_id = new.external_question_id
   where r.id = new.response_id;
  if v_key is not null then
    update public.form_responses set contact_key = v_key where id = new.response_id and contact_key is null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_form_answers_contact_key on public.form_answers;
create trigger trg_form_answers_contact_key
  after insert on public.form_answers
  for each row execute function public.fill_form_response_contact_key();

-- Respostas já existentes.
update public.form_responses r
   set contact_key = k.key
  from (
    select distinct on (a.response_id) a.response_id,
           public.normalize_contact_key(a.answer_text) as key
      from public.form_answers a
      join public.form_responses r2 on r2.id = a.response_id
      left join public.form_questions q
        on q.connection_id = r2.connection_id and q.external_question_id = a.external_question_id
     where r2.contact_key is null
       and (q.title ~* '(tel|fone|phone|whats|celular|zap)' or a.answer_text ~ '@')
       and public.normalize_contact_key(a.answer_text) is not null
     order by a.response_id, (q.title ~* '(tel|fone|phone|whats|celular|zap)') desc nulls last
  ) k
 where r.id = k.response_id and r.contact_key is null;

-- ------------------------------------------------ 3. somas por período
-- Anúncios por campanha (a soma das campanhas é o total da conta).
create or replace function public.metrics_campaign_totals(p_client_ids uuid[], p_start date, p_end date)
returns table (
  client_id uuid,
  channel text,
  campaign_id text,
  spend numeric,
  impressions bigint,
  clicks bigint,
  conversions bigint,
  conversion_value numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  select s.client_id,
         s.channel,
         s.connection_id::text || ':' || s.external_campaign_id,
         coalesce(sum(s.spend), 0),
         coalesce(sum(s.impressions), 0)::bigint,
         coalesce(sum(s.clicks), 0)::bigint,
         coalesce(sum(s.conversions), 0)::bigint,
         coalesce(sum(s.conversion_value), 0)
    from public.campaign_performance_snapshots s
   where s.client_id = any(p_client_ids)
     and s.snapshot_date between p_start and p_end
   group by 1, 2, 3
$$;

-- Anúncios por dia e canal (gráficos).
create or replace function public.metrics_daily_totals(p_client_ids uuid[], p_start date, p_end date)
returns table (
  client_id uuid,
  day date,
  channel text,
  spend numeric,
  impressions bigint,
  clicks bigint,
  conversions bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select s.client_id,
         s.snapshot_date,
         s.channel,
         coalesce(sum(s.spend), 0),
         coalesce(sum(s.impressions), 0)::bigint,
         coalesce(sum(s.clicks), 0)::bigint,
         coalesce(sum(s.conversions), 0)::bigint
    from public.campaign_performance_snapshots s
   where s.client_id = any(p_client_ids)
     and s.snapshot_date between p_start and p_end
   group by 1, 2, 3
   order by 2
$$;

-- Leads distintos do período (pela data do lead; o status é o de agora — um
-- lead de novembro marcado como Venda em dezembro conta como venda de novembro).
create or replace function public.metrics_lead_totals(p_client_ids uuid[], p_start date, p_end date)
returns table (
  client_id uuid,
  leads bigint,
  sale_leads bigint,
  qualified_leads bigint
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
         count(distinct k) filter (where status in ('qualificado', 'agendado', 'venda'))
    from l
   where d between p_start and p_end
   group by client_id
$$;

revoke execute on function public.metrics_campaign_totals(uuid[], date, date) from public, anon;
revoke execute on function public.metrics_daily_totals(uuid[], date, date) from public, anon;
revoke execute on function public.metrics_lead_totals(uuid[], date, date) from public, anon;
grant execute on function public.metrics_campaign_totals(uuid[], date, date) to authenticated, service_role;
grant execute on function public.metrics_daily_totals(uuid[], date, date) to authenticated, service_role;
grant execute on function public.metrics_lead_totals(uuid[], date, date) to authenticated, service_role;

create index if not exists campaign_performance_snapshots_client_date_idx
  on public.campaign_performance_snapshots (client_id, snapshot_date);

-- ------------------------------------------------ 4. cache do Health Score
create table if not exists public.client_metric_cache (
  client_id uuid primary key references public.clients(id) on delete cascade,
  roas_current numeric,
  roas_previous numeric,
  revenue_below_cost boolean,
  updated_at timestamptz not null default now()
);
alter table public.client_metric_cache enable row level security;
drop policy if exists "client_metric_cache select" on public.client_metric_cache;
create policy "client_metric_cache select" on public.client_metric_cache
  for select using (public.current_user_role() in ('admin', 'gestor'));
