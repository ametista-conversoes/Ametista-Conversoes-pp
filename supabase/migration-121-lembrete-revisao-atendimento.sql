-- Ametista Conversões — Fase 67, Parte 6: lembrete da Revisão de atendimento
-- em "Lembretes do gestor".
--
-- Como usar: `npx supabase db query --remote --yes -f`. Seguro rodar de novo.
-- Só ADICIONA (a linha do lembrete de concorrentes não muda).
--
-- manager_reminder_settings ganha second_day_of_month e frequency; linha nova
-- 'service_review' (ligado; dia 20 = pedir as conversas, dia 25 = revisar o
-- roteiro; mensal). detect_new_service_review_reminders(p_today) devolve
-- (cliente, etapa) dos clientes Escala/Dominação ativos e não demo no dia
-- certo, grava 1 linha por cliente/etapa/mês em manager_reminder_log (não
-- duplica) e cria a pendência em Atividades (activity_checklist_items).
-- Frequência "primeiro_mes": cada etapa só na 1ª vez depois da contratação.

alter table public.manager_reminder_settings drop constraint if exists manager_reminder_settings_kind_check;
alter table public.manager_reminder_settings add constraint manager_reminder_settings_kind_check
  check (kind in ('competitor_analysis', 'service_review'));
alter table public.manager_reminder_settings
  add column if not exists second_day_of_month integer check (second_day_of_month between 1 and 31),
  add column if not exists frequency text not null default 'mensal' check (frequency in ('mensal', 'primeiro_mes'));

insert into public.manager_reminder_settings (kind, enabled, day_of_month, second_day_of_month, frequency)
values ('service_review', true, 20, 25, 'mensal')
on conflict (kind) do nothing;

create or replace function public.detect_new_service_review_reminders(
  p_today date default (now() at time zone 'America/Manaus')::date
)
returns table(client_id uuid, step text)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
declare
  s record;
  v_last_day integer := extract(day from (date_trunc('month', p_today) + interval '1 month - 1 day'))::integer;
  v_day integer := extract(day from p_today)::integer;
  v_step text;
  v_kind text;
  v_month text := to_char(p_today, 'MM/YYYY');
begin
  select * into s from public.manager_reminder_settings where kind = 'service_review';
  if s is null or not s.enabled then
    return;
  end if;

  for v_step in select unnest(array['pedir', 'revisar']) loop
    if v_day <> least(case when v_step = 'pedir' then s.day_of_month else coalesce(s.second_day_of_month, 25) end, v_last_day) then
      continue;
    end if;
    v_kind := 'service_review_' || v_step;

    return query
    with eligible as (
      select c.id
        from public.clients c
       where c.plan in ('escala', 'dominacao') and c.status = 'active' and c.is_demo = false
         and (
           s.frequency = 'mensal'
           or (
             p_today >= coalesce(c.contract_start_date, c.created_at::date)
             and not exists (select 1 from public.manager_reminder_log l where l.kind = v_kind and l.client_id = c.id)
           )
         )
    ),
    logged as (
      insert into public.manager_reminder_log (kind, client_id, period)
      select v_kind, e.id, date_trunc('month', p_today)::date from eligible e
      on conflict (kind, client_id, period) do nothing
      returning manager_reminder_log.client_id
    ),
    activity as (
      insert into public.activity_checklist_items (client_id, title, category, completed, step_order)
      select l.client_id,
             case when v_step = 'pedir'
                  then 'Revisão de atendimento: pedir os prints das conversas (' || v_month || ')'
                  else 'Revisão de atendimento: revisar o roteiro (' || v_month || ')' end,
             'Revisão de atendimento', false, 0
        from logged l
      returning activity_checklist_items.client_id
    )
    select a.client_id, v_step from activity a;
  end loop;
end;
$$;

revoke execute on function public.detect_new_service_review_reminders(date) from public, anon, authenticated;
