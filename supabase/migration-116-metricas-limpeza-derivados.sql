-- Ametista Conversões — Métricas com fonte única (3/3): remove do banco os
-- valores derivados gravados prontos. DESTRUTIVA: só rodar com ok do usuário.
-- Faz cópia de segurança antes (schema `backup_metricas`), fora da API.
--
-- Situação conferida em 05/12/2026 antes de escrever:
--   performance_snapshots: 0 linhas (dado-base agora é só por campanha)
--   client_monthly_reports: 0 linhas (relatório mensal é calculado na hora)
--   projects.spend/revenue/roas/cpa/ctr: 1 projeto com valor digitado
--   clients.monthly_fee: 2 clientes com valor digitado (a mensalidade agora
--     vem do plano: Validação 1.200 / Escala 2.200 / Dominação 3.500)

create schema if not exists backup_metricas;
revoke all on schema backup_metricas from public, anon, authenticated;

create table if not exists backup_metricas.performance_snapshots as select * from public.performance_snapshots;
create table if not exists backup_metricas.client_monthly_reports as select * from public.client_monthly_reports;
create table if not exists backup_metricas.projects_metricas as
  select id, client_id, spend, revenue, roas, cpa, ctr from public.projects;
create table if not exists backup_metricas.clients_monthly_fee as
  select id, name, plan, monthly_fee from public.clients where monthly_fee is not null;

-- remove_demo_data sem as tabelas que saem.
create or replace function public.remove_demo_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  demo_ids uuid[];
begin
  if public.current_user_role() is not null and public.current_user_role() not in ('admin', 'gestor') then
    raise exception 'Não autorizado';
  end if;

  select array_agg(id) into demo_ids from public.clients where is_demo = true;
  if demo_ids is null then return; end if;

  delete from public.digital_assets where client_id = any(demo_ids);
  delete from public.projects where client_id = any(demo_ids);

  delete from public.activity_checklist_items where client_id = any(demo_ids);
  delete from public.alerts where client_id = any(demo_ids);
  delete from public.approvals where client_id = any(demo_ids);
  delete from public.audit_logs where client_id = any(demo_ids);
  delete from public.campaign_performance_snapshots where client_id = any(demo_ids);
  delete from public.cassie_messages where client_id = any(demo_ids);
  delete from public.catalog_entries where client_id = any(demo_ids);
  delete from public.client_90day_milestones where client_id = any(demo_ids);
  delete from public.client_health_score_snapshots where client_id = any(demo_ids);
  delete from public.client_meeting_recurrence where client_id = any(demo_ids);
  delete from public.client_metric_cache where client_id = any(demo_ids);
  delete from public.client_weekly_labels where client_id = any(demo_ids);
  delete from public.client_monthly_sales where client_id = any(demo_ids);
  delete from public.client_optimization_log where client_id = any(demo_ids);
  delete from public.client_tasks where client_id = any(demo_ids);
  delete from public.comments where client_id = any(demo_ids);
  delete from public.file_items where client_id = any(demo_ids);
  delete from public.form_responses where client_id = any(demo_ids);
  delete from public.incidents where client_id = any(demo_ids);
  delete from public.manager_analyses where client_id = any(demo_ids);
  delete from public.manual_leads where client_id = any(demo_ids);
  delete from public.meetings where client_id = any(demo_ids);
  delete from public.metric_alert_thresholds where client_id = any(demo_ids);
  delete from public.onboarding_steps where client_id = any(demo_ids);
  delete from public.persuasive_copy_messages where client_id = any(demo_ids);
  delete from public.smart_goals where client_id = any(demo_ids);
  delete from public.tasks where client_id = any(demo_ids);
end;
$$;

drop table if exists public.performance_snapshots;
drop table if exists public.client_monthly_reports;
alter table public.projects
  drop column if exists spend,
  drop column if exists revenue,
  drop column if exists roas,
  drop column if exists cpa,
  drop column if exists ctr;
alter table public.clients drop column if exists monthly_fee;
