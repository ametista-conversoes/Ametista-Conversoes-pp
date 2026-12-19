-- Migration 125 — Health Score considera os riscos ALTOS da Auditora.
--
-- A rotina de métricas (função `metrics`, de hora em hora) roda a mesma
-- verificação de riscos da Cassie (modo Auditora) e grava os riscos de
-- gravidade alta em `client_metric_cache.high_risks` ([{title, pillar}]).
-- Regra: cada risco alto tira 15 pontos do pilar dele (verba → Financeiro;
-- tarefas do cliente atrasadas → Entrega; CPL acima da meta, conversões
-- zeradas e leads parados → Desempenho) e, com qualquer risco alto aberto,
-- a nota final fica no máximo em 74. Incidentes graves continuam só no
-- Relacionamento (não contam duas vezes).
--
-- O cliente passa a ler a própria linha do cache (para ver, no detalhamento
-- do Health Score, quais riscos tiraram pontos).
--
-- NÃO recalcula as notas aqui: o recálculo de todos os clientes roda à
-- parte, depois de conferir a comparação antes × depois.

alter table public.client_metric_cache
  add column if not exists high_risks jsonb not null default '[]'::jsonb;

drop policy if exists "client_metric_cache select" on public.client_metric_cache;
create policy "client_metric_cache select" on public.client_metric_cache
  for select using (
    public.current_user_role() in ('admin', 'gestor')
    or client_id = public.current_user_client_id()
  );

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

  v_high_risks jsonb;
  v_risk_desempenho integer := 0;
  v_risk_financeiro integer := 0;
  v_risk_entrega integer := 0;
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

  -- Riscos ALTOS da Auditora (gravados pela rotina de métricas, mesma
  -- verificação da Cassie): −15 no pilar de cada um; com qualquer risco
  -- alto aberto, a nota final fica no máximo em 74 (faixa amarela).
  select coalesce(high_risks, '[]'::jsonb) into v_high_risks
    from public.client_metric_cache
   where client_id = p_client_id;
  v_high_risks := coalesce(v_high_risks, '[]'::jsonb);
  select count(*) filter (where r->>'pillar' = 'desempenho'),
         count(*) filter (where r->>'pillar' = 'financeiro'),
         count(*) filter (where r->>'pillar' = 'entrega')
    into v_risk_desempenho, v_risk_financeiro, v_risk_entrega
    from jsonb_array_elements(v_high_risks) r;
  if v_risk_desempenho > 0 then v_performance := greatest(0, coalesce(v_performance, 100) - 15 * v_risk_desempenho); end if;
  if v_risk_financeiro > 0 then v_financeiro := greatest(0, coalesce(v_financeiro, 100) - 15 * v_risk_financeiro); end if;
  if v_risk_entrega > 0 then v_entrega := greatest(0, coalesce(v_entrega, 100) - 15 * v_risk_entrega); end if;

  if v_performance is not null then v_sum := v_sum + v_performance; v_count := v_count + 1; end if;
  if v_financeiro is not null then v_sum := v_sum + v_financeiro; v_count := v_count + 1; end if;
  if v_entrega is not null then v_sum := v_sum + v_entrega; v_count := v_count + 1; end if;
  if v_relacionamento is not null then v_sum := v_sum + v_relacionamento; v_count := v_count + 1; end if;

  v_overall := case when v_count > 0 then round(v_sum / v_count) else null end;
  if v_overall is not null and jsonb_array_length(v_high_risks) > 0 then
    v_overall := least(v_overall, 74);
  end if;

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
