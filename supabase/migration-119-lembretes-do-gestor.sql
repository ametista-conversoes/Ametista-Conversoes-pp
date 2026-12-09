-- Ametista Conversões — Análise de concorrentes (Parte 5): "Lembretes do
-- gestor" nas Configurações, começando pelo lembrete mensal da análise de
-- concorrentes (padrão: ligado, dia 22).
--
-- Como usar: `npx supabase db query --remote --yes -f`. Seguro rodar de novo.
-- Só ADICIONA (nenhum dado existente muda).
--
-- 1. manager_reminder_settings — um lembrete por linha (kind), com
--    ligado/desligado e dia do mês. Admin/gestor leem e editam.
-- 2. manager_reminder_log — 1 linha por lembrete, cliente e mês: o cron de 1
--    em 1 minuto (notifications/tick) só envia o push quando a linha é nova,
--    então não duplica.
-- 3. detect_new_competitor_analysis_reminders(p_today) — no dia configurado
--    (ou no último dia do mês, se o mês não tiver esse dia), devolve os
--    clientes Dominação ativos, não demo, que ainda não foram lembrados no mês.
--    Só a função `notifications` (service role) chama.

create table if not exists public.manager_reminder_settings (
  kind text primary key check (kind in ('competitor_analysis')),
  enabled boolean not null default true,
  day_of_month integer not null default 22 check (day_of_month between 1 and 31),
  updated_at timestamptz not null default now()
);

insert into public.manager_reminder_settings (kind, enabled, day_of_month)
values ('competitor_analysis', true, 22)
on conflict (kind) do nothing;

drop trigger if exists set_updated_at on public.manager_reminder_settings;
create trigger set_updated_at before update on public.manager_reminder_settings
  for each row execute procedure public.set_updated_at();

alter table public.manager_reminder_settings enable row level security;

drop policy if exists "admin_gestor_le_lembretes" on public.manager_reminder_settings;
create policy "admin_gestor_le_lembretes" on public.manager_reminder_settings for select
  using (public.current_user_role() in ('admin', 'gestor'));

drop policy if exists "admin_gestor_edita_lembretes" on public.manager_reminder_settings;
create policy "admin_gestor_edita_lembretes" on public.manager_reminder_settings for update
  using (public.current_user_role() in ('admin', 'gestor'))
  with check (public.current_user_role() in ('admin', 'gestor'));

create table if not exists public.manager_reminder_log (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  client_id uuid not null references public.clients (id) on delete cascade,
  period date not null,
  created_at timestamptz not null default now(),
  unique (kind, client_id, period)
);

alter table public.manager_reminder_log enable row level security;

drop policy if exists "admin_gestor_le_log_lembretes" on public.manager_reminder_log;
create policy "admin_gestor_le_log_lembretes" on public.manager_reminder_log for select
  using (public.current_user_role() in ('admin', 'gestor'));

create or replace function public.detect_new_competitor_analysis_reminders(
  p_today date default (now() at time zone 'America/Manaus')::date
)
returns table(id uuid)
language plpgsql security definer set search_path = public
as $$
declare
  v_enabled boolean;
  v_day integer;
  v_last_day integer := extract(day from (date_trunc('month', p_today) + interval '1 month - 1 day'))::integer;
begin
  select enabled, day_of_month into v_enabled, v_day
    from public.manager_reminder_settings where kind = 'competitor_analysis';
  if not coalesce(v_enabled, false) then
    return;
  end if;
  if extract(day from p_today)::integer <> least(v_day, v_last_day) then
    return;
  end if;

  return query
  insert into public.manager_reminder_log (kind, client_id, period)
  select 'competitor_analysis', c.id, date_trunc('month', p_today)::date
  from public.clients c
  where c.plan = 'dominacao' and c.status = 'active' and c.is_demo = false
  on conflict (kind, client_id, period) do nothing
  returning manager_reminder_log.client_id;
end;
$$;

revoke execute on function public.detect_new_competitor_analysis_reminders(date) from public, anon, authenticated;
