-- Ametista Conversões — Métricas com fonte única (2/3): o banco para de
-- calcular métricas. Tudo passa a sair do módulo único
-- (supabase/functions/_shared/metrics.ts), pela função `metrics`.
--
-- Como usar: `npx supabase db query --remote --yes -f`. Seguro rodar de novo.
-- NÃO apaga dado nenhum (a limpeza das tabelas/colunas derivadas é a
-- migration-116, que só roda com ok do usuário).
--
-- 1. Gatilhos de "Vendas do mês" e "Etiquetas da semana": não recalculam
--    mais metas nem relatório no banco; e as etiquetas NÃO mudam mais as
--    vendas do mês (definição 5: a fonte oficial de vendas é "Vendas do mês";
--    a etiqueta Venda serve só ao funil).
-- 2. Saem as funções SQL que calculavam métrica: metas automáticas
--    (refresh_smart_goals_*), limites de alerta (check_metric_alert_thresholds),
--    fechamento mensal (generate_monthly_client_reports), números da Cassie
--    (cassie_monthly_kpis) e a soma de semanas em vendas.
-- 3. Health Score: a parte de ROAS lê o cache que o módulo grava
--    (client_metric_cache) em vez das colunas roas/revenue de
--    performance_snapshots, que nenhuma sincronização preenchia.
-- 4. Histórico do Dashboard Executivo: MRR e budget gerenciado passam a ser
--    gravados pela função `metrics` (/daily); o SQL só grava os contadores.
-- 5. Crons: sai o recálculo de metas em SQL e o fechamento mensal; entram
--    metrics/refresh (de hora em hora) e metrics/daily (03:10 UTC). O
--    cabeçalho com o segredo é copiado do job existente `sync-integrations`
--    (o segredo não aparece neste arquivo).

-- ------------------------------------------------ 1. gatilhos
create or replace function public.on_client_monthly_sales_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Métricas (metas, receita, ROAS) são calculadas pelo módulo único na
  -- leitura e pelo cron metrics/refresh — nada a recalcular aqui.
  return new;
end;
$$;

create or replace function public.on_client_weekly_labels_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Etiquetas servem ao funil; não alteram "Vendas do mês" (definição 5).
  return null;
end;
$$;

-- ------------------------------------------------ 2. funções de cálculo em SQL
drop function if exists public.refresh_smart_goals_from_ads(uuid);
drop function if exists public.refresh_smart_goals_internal(uuid);
drop function if exists public.check_metric_alert_thresholds();
drop function if exists public.generate_monthly_client_reports(date);
drop function if exists public.cassie_monthly_kpis(uuid, integer);
drop function if exists public.sync_monthly_sales_from_weeks(uuid, date);

-- ------------------------------------------------ 3. Health Score
create or replace function public.recompute_client_health_score(p_client_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'America/Manaus')::date;
  v_status public.client_status;
  v_renewal_date date;
  v_performance numeric;
  v_financeiro numeric;
  v_entrega numeric;
  v_relacionamento numeric;
  v_overall numeric;
  v_sum numeric := 0;
  v_count integer := 0;

  v_goal_avg numeric;
  v_trend_score numeric;
  v_recent_roas numeric;
  v_previous_roas numeric;

  v_base numeric;
  v_roi_penalty numeric := 0;
  v_revenue_below_cost boolean;

  v_task_count integer;
  v_overdue_tasks integer;
  v_task_score numeric;
  v_activity_total integer;
  v_activity_done integer;
  v_activity_score numeric;

  v_relacionamento_score numeric := 100;
  v_auto_approved integer;
  v_cancelled_meetings integer;
  v_severe_incidents integer;
  v_severe_alerts integer;
begin
  if public.current_user_role() is not null and public.current_user_role() not in ('admin', 'gestor') then
    raise exception 'Não autorizado';
  end if;

  select status, renewal_date into v_status, v_renewal_date from public.clients where id = p_client_id;
  if not found then
    return;
  end if;

  select avg(
    greatest(0,
      (case status
        when 'completed' then 100
        when 'on_track' then 85
        when 'at_risk' then 55
        when 'off_track' then 25
      end)
      - (case when status <> 'completed' and target_date is not null and target_date < v_today then 20 else 0 end)
    )
  )
  into v_goal_avg
  from public.smart_goals
  where client_id = p_client_id;

  -- ROAS do mês atual × mês anterior e "receita abaixo do investimento",
  -- calculados pelo módulo único de métricas (cache gravado pela função
  -- `metrics`).
  select roas_current, roas_previous, revenue_below_cost
    into v_recent_roas, v_previous_roas, v_revenue_below_cost
    from public.client_metric_cache
   where client_id = p_client_id;

  if v_recent_roas is not null and v_previous_roas is not null and v_previous_roas > 0 then
    v_trend_score := case
      when v_recent_roas >= v_previous_roas * 0.95 then 90
      when v_recent_roas >= v_previous_roas * 0.80 then 60
      else 30
    end;
  else
    v_trend_score := null;
  end if;

  if v_goal_avg is not null and v_trend_score is not null then
    v_performance := (v_goal_avg + v_trend_score) / 2;
  else
    v_performance := coalesce(v_goal_avg, v_trend_score);
  end if;

  v_base := case v_status
    when 'active' then 100
    when 'onboarding' then 90
    when 'paused' then 45
    when 'churned' then 0
  end;

  if v_status in ('active', 'onboarding') and v_renewal_date is not null and v_renewal_date <= v_today + 15 then
    v_base := greatest(0, v_base - 20);
  end if;

  if coalesce(v_revenue_below_cost, false) then
    v_roi_penalty := 15;
  end if;

  v_financeiro := greatest(0, v_base - v_roi_penalty);

  select count(*) into v_task_count from public.tasks where client_id = p_client_id;
  select count(*) into v_overdue_tasks
    from public.tasks
    where client_id = p_client_id and status <> 'done' and due_date is not null and due_date < v_today;

  if v_task_count > 0 then
    v_task_score := greatest(0, 100 - v_overdue_tasks * 15);
  else
    v_task_score := null;
  end if;

  select count(*), count(*) filter (where completed) into v_activity_total, v_activity_done
    from public.activity_checklist_items
    where client_id = p_client_id;

  if v_activity_total > 0 then
    v_activity_score := (v_activity_done::numeric / v_activity_total) * 100;
  else
    v_activity_score := null;
  end if;

  if v_task_score is not null and v_activity_score is not null then
    v_entrega := (v_task_score + v_activity_score) / 2;
  else
    v_entrega := coalesce(v_task_score, v_activity_score);
  end if;

  select count(*) into v_auto_approved
    from public.approvals
    where client_id = p_client_id and auto_approved = true and updated_at >= now() - interval '90 days';
  v_relacionamento_score := v_relacionamento_score - least(40, v_auto_approved * 10);

  select count(*) into v_cancelled_meetings
    from public.meetings
    where client_id = p_client_id and status = 'cancelled' and date >= now() - interval '90 days';
  v_relacionamento_score := v_relacionamento_score - least(30, v_cancelled_meetings * 10);

  select count(*) into v_severe_incidents
    from public.incidents
    where client_id = p_client_id and status in ('open', 'in_progress') and severity in ('high', 'critical');
  v_relacionamento_score := v_relacionamento_score - least(45, v_severe_incidents * 15);

  select count(*) into v_severe_alerts
    from public.alerts
    where client_id = p_client_id and resolved = false and severity in ('high', 'critical');
  v_relacionamento_score := v_relacionamento_score - least(30, v_severe_alerts * 10);

  v_relacionamento := greatest(0, v_relacionamento_score);

  if v_performance is not null then v_sum := v_sum + v_performance; v_count := v_count + 1; end if;
  if v_financeiro is not null then v_sum := v_sum + v_financeiro; v_count := v_count + 1; end if;
  if v_entrega is not null then v_sum := v_sum + v_entrega; v_count := v_count + 1; end if;
  if v_relacionamento is not null then v_sum := v_sum + v_relacionamento; v_count := v_count + 1; end if;

  v_overall := case when v_count > 0 then round(v_sum / v_count) else null end;

  update public.clients
  set health_score = v_overall,
      health_performance = round(v_performance),
      health_financial = round(v_financeiro),
      health_delivery = round(v_entrega),
      health_relationship = round(v_relacionamento)
  where id = p_client_id;

  insert into public.client_health_score_snapshots (client_id, snapshot_date, health_score)
  values (p_client_id, v_today, v_overall)
  on conflict (client_id, snapshot_date) do update set health_score = excluded.health_score;
end;
$$;

-- ------------------------------------------------ 4. histórico executivo
create or replace function public.capture_executive_kpi_snapshot()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total_clients integer;
  v_active_clients integer;
  v_churned_clients integer;
  v_at_risk integer;
  v_open_incidents integer;
  v_total_tasks integer;
  v_open_tasks integer;
  v_done_tasks integer;
  v_today date := (now() at time zone 'America/Manaus')::date;
begin
  if public.current_user_role() is not null and public.current_user_role() not in ('admin', 'gestor') then
    raise exception 'Não autorizado';
  end if;

  select
    count(*),
    count(*) filter (where status = 'active'),
    count(*) filter (where status = 'churned'),
    count(*) filter (where coalesce(health_score, 100) < 50)
  into v_total_clients, v_active_clients, v_churned_clients, v_at_risk
  from public.clients
  where is_demo = false;

  select count(*) into v_open_incidents
  from public.incidents i
  join public.clients c on c.id = i.client_id
  where i.status in ('open', 'in_progress') and c.is_demo = false;

  select
    count(*),
    count(*) filter (where t.status in ('backlog', 'todo', 'in_progress', 'review')),
    count(*) filter (where t.status = 'done')
  into v_total_tasks, v_open_tasks, v_done_tasks
  from public.tasks t
  join public.clients c on c.id = t.client_id
  where c.is_demo = false;

  -- MRR e budget gerenciado: gravados logo depois pela função `metrics`
  -- (/daily), com o módulo único. Aqui entram como 0 só na 1ª gravação do dia.
  insert into public.executive_kpi_snapshots (
    snapshot_date, mrr_total, active_clients, churn_rate, open_incidents, at_risk_clients, workload, productivity, managed_budget
  ) values (
    v_today,
    0,
    v_active_clients,
    case when v_total_clients > 0 then (v_churned_clients::numeric / v_total_clients) * 100 else null end,
    v_open_incidents,
    v_at_risk,
    v_open_tasks,
    case when v_total_tasks > 0 then (v_done_tasks::numeric / v_total_tasks) * 100 else null end,
    0
  )
  on conflict (snapshot_date) do update set
    active_clients = excluded.active_clients,
    churn_rate = excluded.churn_rate,
    open_incidents = excluded.open_incidents,
    at_risk_clients = excluded.at_risk_clients,
    workload = excluded.workload,
    productivity = excluded.productivity;
end;
$$;

-- ------------------------------------------------ 5. crons
do $$
begin
  if exists (select 1 from cron.job where jobname = 'refresh-smart-goals') then
    perform cron.unschedule('refresh-smart-goals');
  end if;
  if exists (select 1 from cron.job where jobname = 'close-monthly-reports') then
    perform cron.unschedule('close-monthly-reports');
  end if;
  if exists (select 1 from cron.job where jobname = 'metrics-refresh') then
    perform cron.unschedule('metrics-refresh');
  end if;
  if exists (select 1 from cron.job where jobname = 'metrics-daily') then
    perform cron.unschedule('metrics-daily');
  end if;
end;
$$;

select cron.schedule(
  'metrics-refresh',
  '15 * * * *',
  replace((select command from cron.job where jobname = 'sync-integrations'), 'integrations/sync-all', 'metrics/refresh')
);
select cron.schedule(
  'metrics-daily',
  '10 3 * * *',
  replace((select command from cron.job where jobname = 'sync-integrations'), 'integrations/sync-all', 'metrics/daily')
);
