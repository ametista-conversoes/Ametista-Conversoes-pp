-- Ametista Conversões — avisos de atraso no celular (admin/gestor).
--
-- Como usar: `npx supabase db query --remote --yes -f`. Seguro rodar de novo.
-- Só ADICIONA (nenhum dado existente muda).
--
-- 1. meeting_overdue — reunião ainda "Agendada" 24 h depois do horário
--    (não marcada como concluída nem cancelada). 1 aviso por reunião; se o
--    horário mudar, pode avisar de novo.
-- 2. task_overdue — tarefa do Kanban não concluída e não arquivada com o prazo
--    vencido (prazo antes de hoje, fuso America/Manaus). 1 aviso por tarefa;
--    se o prazo mudar, pode avisar de novo.
-- A Análise do Gestor vencida já avisava (manager_analysis_overdue,
-- migration-089). Cliente de demonstração nunca gera aviso.
-- Detectados pelo cron de 1 em 1 minuto (notifications/tick), só quando há
-- pelo menos 1 aparelho de admin/gestor inscrito — senão o aviso seria dado
-- como enviado sem chegar a ninguém.

alter table public.push_notification_log drop constraint if exists push_notification_log_kind_check;
alter table public.push_notification_log add constraint push_notification_log_kind_check check (kind in (
  'incident_created', 'alert_created', 'client_at_risk', 'meeting_reminder_1h', 'meeting_reminder_15m',
  'smart_goal_overdue', 'renewal_reminder_30d', 'renewal_reminder_7d', 'renewal_reminder_1d',
  'manager_analysis_published', 'manager_analysis_overdue', 'service_script_published',
  'meeting_overdue', 'task_overdue'
));

create or replace function public.detect_new_overdue_meetings()
returns table(id uuid)
language plpgsql security definer set search_path = public
as $$
begin
  return query
  insert into public.push_notification_log (kind, entity_id)
  select 'meeting_overdue', m.id
    from public.meetings m
    join public.clients c on c.id = m.client_id
   where m.status = 'scheduled' and m.date < now() - interval '24 hours' and c.is_demo = false
     and exists (select 1 from public.push_subscriptions s join public.profiles p on p.id = s.user_id where p.role in ('admin', 'gestor'))
  on conflict (kind, entity_id) do nothing
  returning push_notification_log.entity_id;
end;
$$;
revoke execute on function public.detect_new_overdue_meetings() from public, anon, authenticated;

create or replace function public.detect_new_overdue_tasks()
returns table(id uuid)
language plpgsql security definer set search_path = public
as $$
begin
  return query
  insert into public.push_notification_log (kind, entity_id)
  select 'task_overdue', t.id
    from public.tasks t
    join public.clients c on c.id = t.client_id
   where t.status <> 'done' and t.archived_at is null and t.due_date is not null
     and t.due_date < (now() at time zone 'America/Manaus')::date and c.is_demo = false
     and exists (select 1 from public.push_subscriptions s join public.profiles p on p.id = s.user_id where p.role in ('admin', 'gestor'))
  on conflict (kind, entity_id) do nothing
  returning push_notification_log.entity_id;
end;
$$;
revoke execute on function public.detect_new_overdue_tasks() from public, anon, authenticated;

-- Horário/prazo mudou: libera um aviso novo.
create or replace function public.clear_overdue_push_log()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_table_name = 'meetings' and new.date is distinct from old.date then
    delete from public.push_notification_log where kind = 'meeting_overdue' and entity_id = new.id;
  elsif tg_table_name = 'tasks' and new.due_date is distinct from old.due_date then
    delete from public.push_notification_log where kind = 'task_overdue' and entity_id = new.id;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_meetings_clear_overdue_push on public.meetings;
create trigger trg_meetings_clear_overdue_push after update of date on public.meetings
  for each row execute procedure public.clear_overdue_push_log();
drop trigger if exists trg_tasks_clear_overdue_push on public.tasks;
create trigger trg_tasks_clear_overdue_push after update of due_date on public.tasks
  for each row execute procedure public.clear_overdue_push_log();
