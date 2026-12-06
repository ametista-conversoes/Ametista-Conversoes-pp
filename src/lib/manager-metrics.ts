import type {
  ManagerClientRecord,
  ManagerIncidentRecord,
  ManagerTaskRecord,
} from '@/hooks/useManagerPortalData'
import { isPlanKey, PLAN_MONTHLY_FEE, type MetricSeriesPoint } from '@/lib/metrics'

export interface ExecutiveKpis {
  mrrTotal: number
  activeClients: number
  churnRate: number | null
  openIncidents: number
  atRiskClients: number
  workload: number
  productivity: number | null
  managedBudget: number
}

const OPEN_TASK_STATUSES = ['backlog', 'todo', 'in_progress', 'review']

/**
 * Calcula os 8 KPIs do Dashboard Executivo a partir dos dados já
 * carregados. MRR = mensalidade do plano dos clientes ativos; budget
 * gerenciado = investimento do mês atual (Meta + Google) dos clientes ativos,
 * somado pelo módulo único de métricas (`monthSpendByClient`).
 */
export function computeExecutiveKpis(
  clients: ManagerClientRecord[],
  incidents: ManagerIncidentRecord[],
  tasks: ManagerTaskRecord[],
  monthSpendByClient: Map<string, number>,
): ExecutiveKpis {
  const activeClients = clients.filter((c) => c.status === 'active')
  const churnedClients = clients.filter((c) => c.status === 'churned')

  const mrrTotal = activeClients.reduce((sum, c) => sum + (isPlanKey(c.plan) ? PLAN_MONTHLY_FEE[c.plan] : 0), 0)
  const churnRate = clients.length > 0 ? (churnedClients.length / clients.length) * 100 : null
  const openIncidents = incidents.filter((i) => i.status === 'open' || i.status === 'in_progress').length
  const atRiskClients = clients.filter((c) => (c.health_score ?? 100) < 50).length

  const openTasks = tasks.filter((t) => OPEN_TASK_STATUSES.includes(t.status)).length
  const doneTasks = tasks.filter((t) => t.status === 'done').length
  const productivity = tasks.length > 0 ? (doneTasks / tasks.length) * 100 : null

  const managedBudget = activeClients.reduce((sum, c) => sum + (monthSpendByClient.get(c.id) ?? 0), 0)

  return {
    mrrTotal,
    activeClients: activeClients.length,
    churnRate,
    openIncidents,
    atRiskClients,
    workload: openTasks,
    productivity,
    managedBudget,
  }
}

// Fase 23 — histórico diário dos 8 KPIs executivos (executive_kpi_snapshots,
// capturado por cron, ver migration-050) — espelha as colunas da tabela.
export interface ExecutiveKpiSnapshotRecord {
  id: string
  snapshot_date: string
  mrr_total: number
  active_clients: number
  churn_rate: number | null
  open_incidents: number
  at_risk_clients: number
  workload: number
  productivity: number | null
  managed_budget: number
}

export type ExecutiveMetricField = Exclude<keyof ExecutiveKpiSnapshotRecord, 'id' | 'snapshot_date'>

/** Série diária de UM KPI executivo, pro `MetricDetailDialog` (mesmo
 * componente já usado no Portal Cliente, Fase 22) — aqui os pontos já
 * vêm prontos da tabela, sem precisar recalcular por dia (diferente
 * de `buildMetricSeries`, que soma retratos brutos do cliente). */
export function buildExecutiveMetricSeries(snapshots: ExecutiveKpiSnapshotRecord[], field: ExecutiveMetricField): MetricSeriesPoint[] {
  return snapshots
    .slice()
    .sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date))
    .map((s) => ({ date: s.snapshot_date, value: s[field] }))
}

// Fase 24 — histórico diário do Health Score por cliente
// (client_health_score_snapshots, gravado dentro de
// `recompute_client_health_score` a cada recálculo, ver migration-051).
export interface ClientHealthScoreSnapshotRecord {
  id: string
  client_id: string
  snapshot_date: string
  health_score: number | null
}

/** Série diária do Health Score de UM cliente, pro `MetricDetailDialog`
 * — mesma ideia de `buildExecutiveMetricSeries`, os pontos já vêm
 * prontos da tabela. */
export function buildHealthScoreSeries(snapshots: ClientHealthScoreSnapshotRecord[]): MetricSeriesPoint[] {
  return snapshots
    .slice()
    .sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date))
    .map((s) => ({ date: s.snapshot_date, value: s.health_score }))
}
