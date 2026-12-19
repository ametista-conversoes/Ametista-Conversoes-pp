-- Ametista Conversões — Fase 69: limpeza da demo cobre as abas novas.
--
-- Como usar: `npx supabase db query --remote --yes -f`. Seguro rodar de novo.
-- Só troca a função remove_demo_data() (nenhuma linha existente muda agora):
-- "Recriar/Remover dados de demonstração" passam a apagar também a análise
-- de concorrentes, os ciclos de revisão de atendimento e o registro de
-- lembretes dos clientes demo (is_demo = true). Clientes reais não são
-- tocados.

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
  -- Fase 66/67/69: concorrentes, revisão de atendimento e lembretes (filhos
  -- saem em cascata; os prints do Storage são apagados antes pela função
  -- demo-data).
  delete from public.competitor_analyses where client_id = any(demo_ids);
  delete from public.competitors where client_id = any(demo_ids);
  delete from public.service_review_cycles where client_id = any(demo_ids);
  delete from public.manager_reminder_log where client_id = any(demo_ids);
end;
$$;
