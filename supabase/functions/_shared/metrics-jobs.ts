// Tarefas de servidor que dependem de métricas — todas usando o módulo único
// (metrics.ts) pelos dados-base (metrics-data.ts). Chamadas pela função
// `metrics` (cron) e pela `integrations` (logo depois de um sync).
//
// Nada aqui inventa fórmula: só grava em cache o que o módulo calculou, para
// quem lê no banco (Health Score, avisos de meta atrasada, histórico do
// Dashboard Executivo).
import { AUTO_GOAL_TYPES, goalAutoStatus, goalCurrentValue, monthlyFeeFor, todayIso, type Metrics } from './metrics.ts'
import { fetchMonthsForClients } from './metrics-data.ts'
import { detectRisks, healthRisks } from '../cassie/context.ts'
import { fetchAuditInput } from '../cassie/audit-input.ts'

// deno-lint-ignore no-explicit-any
type Db = any

async function activeClientIds(db: Db, opts: { includeDemo: boolean }): Promise<string[]> {
  let q = db.from('clients').select('id').in('status', ['active', 'onboarding'])
  if (!opts.includeDemo) q = q.eq('is_demo', false)
  const { data, error } = await q
  if (error) throw error
  return ((data ?? []) as Array<{ id: string }>).map((c) => c.id)
}

/** Grava `smart_goals.current_value` e o status das metas automáticas (cache
 * do módulo; status pelo ritmo do mês, ver goalAutoStatus) e
 * `client_metric_cache` (entrada do Health Score). */
export async function refreshClientCaches(db: Db, clientIds?: string[], today: string = todayIso()) {
  const ids = clientIds ?? (await activeClientIds(db, { includeDemo: true }))
  if (ids.length === 0) return { goals: 0, clients: 0 }
  const months = await fetchMonthsForClients(db, ids, 2, today)

  const { data: goals, error } = await db
    .from('smart_goals')
    .select('id, client_id, metric_type, current_value, target_value, status')
    .in('client_id', ids)
    .neq('status', 'completed')
  if (error) throw error

  let updatedGoals = 0
  for (const g of (goals ?? []) as Array<{ id: string; client_id: string; metric_type: string | null; current_value: number | null; target_value: number | null; status: string }>) {
    if (!AUTO_GOAL_TYPES.has(g.metric_type ?? '')) continue
    const current = months.get(g.client_id)?.[0]
    if (!current) continue
    const value = goalCurrentValue(g.metric_type, current.metrics, { labels: current.labels, markedQualifiedLeads: current.qualifiedLeads })
    const target = g.target_value == null ? null : Number(g.target_value)
    // Sem investimento no mês (conta sem anúncio ligado) não há ritmo para julgar.
    const status = (current.metrics.spend > 0 ? goalAutoStatus(g.metric_type, value, target, current.metrics.period) : null) ?? g.status
    if ((value ?? null) === (g.current_value == null ? null : Number(g.current_value)) && status === g.status) continue
    const { error: upErr } = await db.from('smart_goals').update({ current_value: value, status }).eq('id', g.id)
    if (upErr) throw upErr
    updatedGoals++
  }

  // Riscos ALTOS da Auditora (mesma verificação da Cassie) que entram no
  // Health Score: cada um tira 15 pontos do pilar dele e limita a nota a 74.
  const { data: plans, error: planErr } = await db.from('clients').select('id, plan').in('id', ids)
  if (planErr) throw planErr
  const planOf = new Map(((plans ?? []) as Array<{ id: string; plan: string | null }>).map((c) => [c.id, c.plan]))
  const cplGoalOf = new Map<string, number>()
  for (const g of (goals ?? []) as Array<{ client_id: string; metric_type: string | null; target_value: number | null }>) {
    if (g.metric_type === 'cpl' && g.target_value != null) cplGoalOf.set(g.client_id, Number(g.target_value))
  }
  const highRisksOf = new Map<string, Array<{ title: string; pillar: string }>>()
  for (const id of ids) {
    const audit = await fetchAuditInput(db, id, planOf.get(id) ?? null, today, {
      monthSpendToDate: months.get(id)?.[0]?.metrics.spend ?? 0,
      cplGoal: cplGoalOf.get(id) ?? null,
      abTests: [], // teste A/B sem decisão é risco médio: não entra na nota
    })
    highRisksOf.set(id, healthRisks(detectRisks(audit)))
  }

  const cacheRows = ids.map((id) => {
    const [cur, prev] = months.get(id) ?? []
    const m: Metrics | undefined = cur?.metrics
    return {
      client_id: id,
      roas_current: m?.roas ?? null,
      roas_previous: prev?.metrics.roas ?? null,
      revenue_below_cost: m && m.revenue != null && m.spend > 0 ? m.revenue < m.spend : null,
      high_risks: highRisksOf.get(id) ?? [],
      updated_at: new Date().toISOString(),
    }
  })
  const { error: cacheErr } = await db.from('client_metric_cache').upsert(cacheRows, { onConflict: 'client_id' })
  if (cacheErr) throw cacheErr
  return { goals: updatedGoals, clients: ids.length }
}

/** MRR e budget gerenciado do dia (histórico do Dashboard Executivo) — mesmas
 * contas da tela: mensalidade (negociada ou do plano) e investimento do mês atual dos
 * clientes ativos que não são demonstração. */
export async function captureExecutiveMoney(db: Db, today: string = todayIso()) {
  const { data, error } = await db.from('clients').select('id, plan, monthly_fee').eq('status', 'active').eq('is_demo', false)
  if (error) throw error
  const clients = (data ?? []) as Array<{ id: string; plan: string | null; monthly_fee: number | string | null }>
  const months = await fetchMonthsForClients(db, clients.map((c) => c.id), 1, today)
  const mrr = clients.reduce((s, c) => s + (monthlyFeeFor(c.plan, c.monthly_fee == null ? null : Number(c.monthly_fee)) ?? 0), 0)
  const managedBudget = clients.reduce((s, c) => s + (months.get(c.id)?.[0]?.metrics.spend ?? 0), 0)
  const { error: upErr } = await db
    .from('executive_kpi_snapshots')
    .update({ mrr_total: mrr, managed_budget: managedBudget })
    .eq('snapshot_date', today)
  if (upErr) throw upErr
  return { mrr, managedBudget }
}

const THRESHOLD_LABELS: Record<string, string> = {
  cpa: 'CPA (custo por venda)',
  roas: 'ROAS',
  ctr: 'CTR',
  spend: 'Investimento',
  revenue: 'Receita',
}

/** Alertas de limite configurados por cliente, conferidos contra as métricas
 * do MÊS ATUAL (mesmo número que o cliente vê no Dashboard). */
export async function checkMetricAlerts(db: Db, today: string = todayIso()) {
  const { data, error } = await db
    .from('metric_alert_thresholds')
    .select('client_id, metric, comparison, threshold_value, clients!inner(is_demo)')
    .eq('enabled', true)
    .eq('clients.is_demo', false)
  if (error) throw error
  const thresholds = (data ?? []) as Array<{ client_id: string; metric: string; comparison: 'above' | 'below'; threshold_value: number }>
  if (thresholds.length === 0) return { created: 0 }
  const months = await fetchMonthsForClients(db, [...new Set(thresholds.map((t) => t.client_id))], 1, today)
  let created = 0
  for (const t of thresholds) {
    const m = months.get(t.client_id)?.[0]?.metrics
    if (!m) continue
    const value = ({ cpa: m.cpa, roas: m.roas, ctr: m.ctr, spend: m.spend, revenue: m.revenue } as Record<string, number | null>)[t.metric]
    if (value == null) continue
    const limit = Number(t.threshold_value)
    if (!((t.comparison === 'above' && value > limit) || (t.comparison === 'below' && value < limit))) continue
    const label = THRESHOLD_LABELS[t.metric] ?? t.metric
    const title = `${label} ${t.comparison === 'above' ? 'acima' : 'abaixo'} do limite configurado`
    const { data: open } = await db
      .from('alerts')
      .select('id')
      .eq('client_id', t.client_id)
      .eq('category', 'limiar_metrica')
      .eq('resolved', false)
      .eq('title', title)
      .limit(1)
    if ((open ?? []).length > 0) continue
    const { error: insErr } = await db.from('alerts').insert({
      title,
      message: `${label} no mês (até hoje): ${Math.round(value * 100) / 100} (limite: ${t.comparison === 'above' ? 'acima de ' : 'abaixo de '}${limit})`,
      client_id: t.client_id,
      severity: 'medium',
      category: 'limiar_metrica',
    })
    if (insErr) throw insErr
    created++
  }
  return { created }
}
