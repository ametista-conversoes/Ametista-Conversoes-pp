// Ametista Conversões — Fase 53: funil reverso (Impressões → Cliques →
// Leads → Leads Qualificados → Vendas) calculado de trás pra frente a partir
// da verba OU da meta de vendas. O funil não tem tabela própria: cada etapa
// vira (ou atualiza) uma meta SMART do cliente — ver `FUNNEL_GOAL_METRICS`.
import { planRevenueFromLeads, ratio } from './metrics'

export type FunnelMode = 'verba' | 'vendas'

export interface FunnelInputs {
  mode: FunnelMode
  /** Verba mensal de mídia (R$) — usada no modo "verba". */
  budget: number | null
  /** Vendas no mês — usada no modo "vendas". */
  salesGoal: number | null
  /** Custo por lead alvo (verba ÷ leads). */
  cpl: number
  /** Percentuais (ex: 2 = 2%). */
  ctr: number
  conversionRate: number
  /** `null` = sem dado: Leads Qualificados fica sem meta (nunca 0). */
  qualificationRate: number | null
  leadsToClose: number | null
  averageTicket: number | null
}

export interface FunnelResult {
  budget: number
  impressions: number
  clicks: number
  leads: number
  qualifiedLeads: number | null
  sales: number | null
  revenue: number | null
  roas: number | null
  /** CPC que o funil pressupõe (verba ÷ cliques = CPL × taxa de conversão). */
  impliedCpc: number
}

const round2 = (value: number) => Math.round(value * 100) / 100

/** `null` quando falta algum dado essencial (taxa zerada, verba/meta vazia,
 * modo "vendas" sem "Leads p/ fechar 1 venda"). */
export function computeFunnel(inputs: FunnelInputs): FunnelResult | null {
  const { mode, cpl, ctr, conversionRate, qualificationRate, leadsToClose, averageTicket } = inputs
  if (!(cpl > 0) || !(ctr > 0) || !(conversionRate > 0)) return null

  let leads: number
  let budget: number
  let sales: number | null
  if (mode === 'verba') {
    if (!inputs.budget || inputs.budget <= 0) return null
    budget = inputs.budget
    leads = budget / cpl
    sales = leadsToClose && leadsToClose > 0 ? leads / leadsToClose : null
  } else {
    if (!inputs.salesGoal || inputs.salesGoal <= 0 || !leadsToClose || leadsToClose <= 0) return null
    sales = inputs.salesGoal
    leads = sales * leadsToClose
    budget = leads * cpl
  }

  const clicks = leads / (conversionRate / 100)
  const impressions = clicks / (ctr / 100)
  const revenue = planRevenueFromLeads(leads, leadsToClose, averageTicket)
  const roas = ratio(revenue, budget)

  return {
    budget: round2(budget),
    impressions: Math.round(impressions),
    clicks: Math.round(clicks),
    leads: Math.round(leads),
    qualifiedLeads: qualificationRate == null ? null : Math.round(leads * (qualificationRate / 100)),
    sales: sales == null ? null : Math.round(sales * 10) / 10,
    revenue: revenue == null ? null : round2(revenue),
    roas: roas == null ? null : round2(roas),
    impliedCpc: round2(budget / clicks),
  }
}

/** Taxa de conversão (%) que o CPL-alvo exige com o CPC real — `null` sem
 * CPC real. Usada no aviso de coerência: se for maior que a taxa digitada,
 * o CPL-alvo não fecha com o leilão atual. */
export function requiredConversionRate(cpl: number, realCpc: number | null): number | null {
  if (realCpc == null || !(cpl > 0)) return null
  return round2((realCpc / cpl) * 100)
}

/** Ordem em que as metas do funil aparecem/são salvas. */
export const FUNNEL_GOAL_METRICS = [
  'orcamento',
  'impressoes',
  'cliques',
  'leads',
  'leads_qualificados',
  'vendas',
  'cpl',
  'ctr',
  'taxa_conversao',
  'faturamento',
  'roas',
] as const

export type FunnelGoalMetric = (typeof FUNNEL_GOAL_METRICS)[number]

/** Valor-alvo de cada meta a partir do funil calculado + entradas. */
export function funnelGoalTargets(inputs: FunnelInputs, result: FunnelResult): Record<FunnelGoalMetric, number | null> {
  return {
    orcamento: result.budget,
    impressoes: result.impressions,
    cliques: result.clicks,
    leads: result.leads,
    leads_qualificados: result.qualifiedLeads,
    vendas: result.sales,
    cpl: inputs.cpl,
    ctr: inputs.ctr,
    taxa_conversao: inputs.conversionRate,
    faturamento: result.revenue,
    roas: result.roas,
  }
}

/** Último dia do mês corrente (YYYY-MM-DD) — prazo padrão das metas do funil. */
export function endOfMonthIso(today: string): string {
  const [year, month] = today.split('-').map(Number)
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${today.slice(0, 7)}-${String(last).padStart(2, '0')}`
}
