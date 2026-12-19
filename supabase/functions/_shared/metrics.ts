// Ametista Conversões — módulo único de métricas.
//
// Toda métrica exibida no app (Dashboard do Cliente, Portal do Gestor,
// Dashboard Executivo, relatório em PDF, Análise do Gestor, metas, Health
// Score, alertas, ritmo de verba e C.A.S.S.I.E.) sai daqui. Funções puras:
// recebem os dados-base já somados pelo banco (só somas, nenhuma fórmula em
// SQL) e devolvem o valor cheio. Arredondar é trabalho da tela.
//
// Usado pelo front (via `src/lib/metrics/index.ts`) e pelas Edge Functions
// (import relativo) — mesmo arquivo, mesmo código.
//
// Definições (decididas pelo usuário em 04/12/2026):
//  1. Período = mês civil no fuso America/Manaus; o período vai escrito na tela.
//  2. Investimento = soma do gasto diário Meta + Google no período.
//  3. Conversões = o que as plataformas reportam ("Conversões (plataformas)").
//  4. Leads = leads registrados no app no período, sem duplicados.
//  5. Vendas = "Vendas do mês" informadas; sem informação, leads com status
//     Venda no mês. A etiqueta Venda não entra.
//  6. Etiquetas da semana = só funil; a semana conta no mês da sua sexta.
//  7. CPL = investimento ÷ leads.
//  8. CPA (custo por venda) = investimento ÷ vendas; custo por conversão =
//     investimento ÷ conversões.
//  9. Receita = valor de conversão das plataformas quando TODAS as campanhas
//     com gasto no período têm valor; senão vendas × ticket ("estimada").
// 10. ROAS = receita ÷ investimento do mesmo período.
// 11. Mensalidade = preço do plano. Sem proporcional: a 1ª é paga na
//     contratação e as seguintes todo dia 20 do mês seguinte.
// 12. Gasto total = investimento + mensalidade; Resultado estimado =
//     receita − gasto total.
// 13. Projeção do mês = linear pelos dias, só a partir do 7º dia.
// 14. Divisão por zero = null ("—"); nada de 0, NaN ou Infinity.

export const TIMEZONE = 'America/Manaus'
export const MIN_PROJECTION_DAYS = 7

export type PlanKey = 'validacao' | 'escala' | 'dominacao'

/** Mensalidade de cada plano (R$). */
export const PLAN_MONTHLY_FEE: Record<PlanKey, number> = { validacao: 1200, escala: 2200, dominacao: 3500 }
/** Verba de mídia incluída em cada plano (Anexo I do contrato). */
export const INCLUDED_MEDIA_BUDGET: Record<PlanKey, number> = { validacao: 15000, escala: 30000, dominacao: 90000 }
/** Dia do mês em que vencem as mensalidades depois da primeira. */
export const FEE_DUE_DAY = 20

export function isPlanKey(plan: string | null | undefined): plan is PlanKey {
  return plan === 'validacao' || plan === 'escala' || plan === 'dominacao'
}

// ------------------------------------------------------------- datas

/** Data de hoje (AAAA-MM-DD) no fuso do app. */
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function daysInMonth(iso: string): number {
  const [y, m] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

export function monthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`
}

export function addMonths(iso: string, months: number): string {
  const [y, m] = iso.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + months, 1))
  return d.toISOString().slice(0, 10)
}

/** Dias corridos entre duas datas (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000)
}

export interface Period {
  /** Primeiro dia (inclusive). */
  start: string
  /** Último dia (inclusive). */
  end: string
  /** Mês civil do período (AAAA-MM-01). */
  month: string
  /** Mês ainda em andamento (termina hoje). */
  partial: boolean
  daysElapsed: number
  daysInMonth: number
}

/** Mês civil que contém `anyDay`, cortado em hoje se for o mês atual. */
export function monthPeriod(anyDay: string, today: string = todayIso()): Period {
  const start = monthStart(anyDay)
  const total = daysInMonth(start)
  const lastDay = `${start.slice(0, 8)}${String(total).padStart(2, '0')}`
  const partial = start === monthStart(today) && today < lastDay
  const end = partial ? today : lastDay
  return { start, end, month: start, partial, daysElapsed: daysBetween(start, end) + 1, daysInMonth: total }
}

const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function monthName(iso: string): string {
  const [y, m] = iso.split('-').map(Number)
  return `${MONTH_NAMES[m - 1]} de ${y}`
}

/** "dezembro de 2026, parcial: 1 a 4/12" ou "novembro de 2026". */
export function periodLabel(p: Period): string {
  if (!p.partial) return monthName(p.month)
  const [, m, d] = p.end.split('-')
  return `${monthName(p.month)}, parcial: 1 a ${Number(d)}/${m}`
}

// ------------------------------------------------------------- dados-base

/** Totais de anúncio de UMA campanha no período (soma feita no banco). */
export interface CampaignTotals {
  channel: string
  campaignId: string
  spend: number
  impressions: number
  clicks: number
  conversions: number
  conversionValue: number
}

export interface AdTotals {
  spend: number
  impressions: number
  clicks: number
  conversions: number
  conversionValue: number
  campaignsWithSpend: number
  campaignsWithValue: number
}

export const EMPTY_AD_TOTALS: AdTotals = {
  spend: 0,
  impressions: 0,
  clicks: 0,
  conversions: 0,
  conversionValue: 0,
  campaignsWithSpend: 0,
  campaignsWithValue: 0,
}

/** Soma as campanhas (opcionalmente só de um canal). */
export function sumCampaigns(rows: CampaignTotals[], channel?: string): AdTotals {
  return rows
    .filter((r) => !channel || r.channel === channel)
    .reduce<AdTotals>(
      (acc, r) => ({
        spend: acc.spend + r.spend,
        impressions: acc.impressions + r.impressions,
        clicks: acc.clicks + r.clicks,
        conversions: acc.conversions + r.conversions,
        conversionValue: acc.conversionValue + r.conversionValue,
        campaignsWithSpend: acc.campaignsWithSpend + (r.spend > 0 ? 1 : 0),
        campaignsWithValue: acc.campaignsWithValue + (r.spend > 0 && r.conversionValue > 0 ? 1 : 0),
      }),
      EMPTY_AD_TOTALS,
    )
}

export interface MetricInputs {
  ads: AdTotals
  /** Leads distintos registrados no período. */
  leads: number
  /** Leads distintos do período com status Venda. */
  saleLeads: number
  /** Leads distintos do período com status Agendado (funil da Revisão de atendimento). */
  scheduledLeads?: number
  /** "Vendas do mês" informadas (só faz sentido em período de mês inteiro). */
  reportedSales: number | null
  averageTicket: number | null
  plan: string | null
  /** Data de contratação (AAAA-MM-DD); define a partir de que mês há mensalidade. */
  contractStart: string | null
  /** Mensalidade negociada (condição de lançamento etc.); vazia = preço do plano. */
  negotiatedFee?: number | null
  period: Period
}

export type SalesSource = 'informadas' | 'leads'

export interface Metrics {
  period: Period
  spend: number
  impressions: number
  clicks: number
  conversions: number
  ctr: number | null
  cpc: number | null
  cpm: number | null
  /** Conversões ÷ cliques (%). */
  conversionRate: number | null
  leads: number
  costPerLead: number | null
  sales: number | null
  salesSource: SalesSource | null
  /** Custo por venda. */
  cpa: number | null
  costPerConversion: number | null
  /** Vendas ÷ leads (%). */
  leadToSale: number | null
  /** Leads com status Agendado. */
  scheduled: number
  /** Agendados ÷ leads (%). */
  leadToScheduled: number | null
  /** Vendas ÷ agendados (%). Como "agendado" é só o status Agendado (quem
   * virou venda sai dele), pode passar de 100%. */
  scheduledToSale: number | null
  revenue: number | null
  revenueEstimated: boolean
  roas: number | null
  /** Mensalidade do mês (cheia, sem proporcional). */
  agencyFee: number | null
  /** Dia em que a mensalidade deste mês vence (contratação, no 1º mês; senão dia 20). */
  agencyFeeDue: string | null
  /** Mês em andamento e a mensalidade ainda não venceu: fica fora do gasto
   * total e do resultado até o vencimento (decisão do usuário, 06/12). */
  agencyFeePending: boolean
  /** Investimento + mensalidade já vencida no período. */
  totalCost: number | null
  estimatedResult: number | null
}

/** a ÷ b; null sem base (b ≤ 0) ou resultado não finito. */
export function ratio(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a == null || b == null || !(b > 0)) return null
  const r = a / b
  return Number.isFinite(r) ? r : null
}

export function percent(a: number | null | undefined, b: number | null | undefined): number | null {
  const r = ratio(a, b)
  return r == null ? null : r * 100
}

/** Vendas pela definição 5. Sem "Vendas do mês" informadas e sem nenhum lead
 * marcado como Venda, fica null: marcar status é opcional, então zero
 * marcado não quer dizer zero vendas. */
export function salesFrom(reportedSales: number | null, saleLeads: number): { sales: number | null; source: SalesSource | null } {
  if (reportedSales != null) return { sales: reportedSales, source: 'informadas' }
  if (saleLeads > 0) return { sales: saleLeads, source: 'leads' }
  return { sales: null, source: null }
}

/** Receita pela definição 9. */
export function revenueFrom(ads: AdTotals, sales: number | null, averageTicket: number | null): { revenue: number | null; estimated: boolean } {
  if (ads.campaignsWithSpend > 0 && ads.campaignsWithValue === ads.campaignsWithSpend) {
    return { revenue: ads.conversionValue, estimated: false }
  }
  if (sales != null && averageTicket != null && averageTicket > 0) return { revenue: sales * averageTicket, estimated: true }
  return { revenue: null, estimated: false }
}

/** Mensalidade do cliente: a negociada, quando houver (condição de
 * lançamento, preço combinado); senão o preço do plano; null sem nenhum. */
export function monthlyFeeFor(plan: string | null, negotiatedFee?: number | null): number | null {
  if (negotiatedFee != null && negotiatedFee > 0) return negotiatedFee
  return isPlanKey(plan) ? PLAN_MONTHLY_FEE[plan] : null
}

/** Mensalidade devida no mês do período (definição 11): a do cliente
 * (negociada ou do plano) em todo mês a partir do mês da contratação, sem
 * proporcional. */
export function agencyFeeFor(plan: string | null, contractStart: string | null, period: Period, negotiatedFee?: number | null): number | null {
  if (contractStart && monthStart(contractStart) > period.month) return null
  return monthlyFeeFor(plan, negotiatedFee)
}

/** Vencimento da mensalidade de um mês: no mês da contratação, o próprio
 * dia da contratação; nos seguintes, o dia 20. */
export function feeDueDateInMonth(month: string, contractStart: string | null): string {
  if (contractStart && monthStart(contractStart) === monthStart(month)) return contractStart
  return `${monthStart(month).slice(0, 8)}${FEE_DUE_DAY}`
}

/** Próximo pagamento de mensalidade a partir de `today`: a 1ª no dia da
 * contratação, as seguintes no dia 20 de cada mês seguinte. */
export function nextFeeDueDate(contractStart: string, today: string = todayIso()): string {
  if (today <= contractStart) return contractStart
  let due = `${addMonths(contractStart, 1).slice(0, 8)}${FEE_DUE_DAY}`
  while (due < today) due = `${addMonths(due, 1).slice(0, 8)}${FEE_DUE_DAY}`
  return due
}

export function computeMetrics(i: MetricInputs): Metrics {
  const { ads } = i
  const { sales, source } = salesFrom(i.reportedSales, i.saleLeads)
  const { revenue, estimated } = revenueFrom(ads, sales, i.averageTicket)
  const agencyFee = agencyFeeFor(i.plan, i.contractStart, i.period, i.negotiatedFee)
  const agencyFeeDue = agencyFee == null ? null : feeDueDateInMonth(i.period.month, i.contractStart)
  const agencyFeePending = agencyFeeDue != null && i.period.partial && agencyFeeDue > i.period.end
  const totalCost = agencyFee == null ? null : ads.spend + (agencyFeePending ? 0 : agencyFee)
  return {
    period: i.period,
    spend: ads.spend,
    impressions: ads.impressions,
    clicks: ads.clicks,
    conversions: ads.conversions,
    ctr: percent(ads.clicks, ads.impressions),
    cpc: ratio(ads.spend, ads.clicks),
    cpm: ads.impressions > 0 ? (ads.spend / ads.impressions) * 1000 : null,
    conversionRate: percent(ads.conversions, ads.clicks),
    leads: i.leads,
    costPerLead: ratio(ads.spend, i.leads),
    sales,
    salesSource: source,
    cpa: ratio(ads.spend, sales),
    costPerConversion: ratio(ads.spend, ads.conversions),
    leadToSale: percent(sales, i.leads),
    scheduled: i.scheduledLeads ?? 0,
    leadToScheduled: percent(i.scheduledLeads ?? 0, i.leads),
    scheduledToSale: percent(sales, i.scheduledLeads ?? 0),
    revenue,
    revenueEstimated: estimated,
    roas: ratio(revenue, ads.spend),
    agencyFee,
    agencyFeeDue,
    agencyFeePending,
    totalCost,
    estimatedResult: revenue != null && totalCost != null ? revenue - totalCost : null,
  }
}

/** Projeção linear do mês (definição 13); null antes do 7º dia ou em mês fechado. */
export function projectMonth(value: number | null, period: Period): number | null {
  if (value == null || !period.partial || period.daysElapsed < MIN_PROJECTION_DAYS) return null
  return (value / period.daysElapsed) * period.daysInMonth
}

/** Variação percentual (atual vs anterior); null sem base. */
export function variation(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null || previous === 0) return null
  return ((current - previous) / Math.abs(previous)) * 100
}

// ------------------------------------------------------------- séries diárias

export interface DailyAdRow {
  date: string
  channel: string
  spend: number
  impressions: number
  clicks: number
  conversions: number
}

export interface DailyPoint {
  date: string
  spend: number
  impressions: number
  clicks: number
  conversions: number
  ctr: number | null
  cpc: number | null
  costPerConversion: number | null
  conversionRate: number | null
}

/** Soma os canais por dia e aplica as mesmas fórmulas de `computeMetrics`. */
export function dailySeries(rows: DailyAdRow[]): DailyPoint[] {
  const byDate = new Map<string, { spend: number; impressions: number; clicks: number; conversions: number }>()
  for (const r of rows) {
    const acc = byDate.get(r.date) ?? { spend: 0, impressions: 0, clicks: 0, conversions: 0 }
    acc.spend += r.spend
    acc.impressions += r.impressions
    acc.clicks += r.clicks
    acc.conversions += r.conversions
    byDate.set(r.date, acc)
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, t]) => ({
      date,
      ...t,
      ctr: percent(t.clicks, t.impressions),
      cpc: ratio(t.spend, t.clicks),
      costPerConversion: ratio(t.spend, t.conversions),
      conversionRate: percent(t.conversions, t.clicks),
    }))
}

// ------------------------------------------------------------- metas

export interface LabelCounts {
  novo: number
  qualificado: number
  agendado: number
  venda: number
  perdido: number
}

/** Mês em que uma semana de etiquetas conta: o da sua sexta-feira
 * (`week_start` é segunda). */
export function labelWeekMonth(weekStart: string): string {
  return monthStart(addDays(weekStart, 4))
}

/** Soma as etiquetas das semanas que contam no mês; null sem nenhuma semana. */
export function labelsForMonth(
  weeks: Array<{ week_start: string } & LabelCounts>,
  month: string,
): LabelCounts | null {
  const inMonth = weeks.filter((w) => labelWeekMonth(w.week_start) === monthStart(month))
  if (inMonth.length === 0) return null
  return inMonth.reduce<LabelCounts>(
    (acc, w) => ({
      novo: acc.novo + w.novo,
      qualificado: acc.qualificado + w.qualificado,
      agendado: acc.agendado + w.agendado,
      venda: acc.venda + w.venda,
      perdido: acc.perdido + w.perdido,
    }),
    { novo: 0, qualificado: 0, agendado: 0, venda: 0, perdido: 0 },
  )
}

/** Tipos de meta calculados pelo app (os outros são preenchidos à mão). */
export const AUTO_GOAL_TYPES = new Set([
  'leads', 'leads_qualificados', 'vendas', 'faturamento', 'roas', 'orcamento', 'impressoes',
  'cliques', 'conversoes', 'cpa', 'cpc', 'ctr', 'cpm', 'taxa_conversao', 'cpl',
])

/** Valor atual de uma meta automática no mês (null = meta manual ou sem dado).
 * "Leads qualificados" vêm das etiquetas da semana (etapas acumuladas);
 * sem etiquetas no mês, dos leads marcados um a um. */
export function goalCurrentValue(
  metricType: string | null,
  m: Metrics,
  extra: { labels: LabelCounts | null; markedQualifiedLeads: number },
): number | null {
  switch (metricType) {
    case 'leads':
      return m.leads
    case 'leads_qualificados':
      return extra.labels ? extra.labels.qualificado + extra.labels.agendado + extra.labels.venda : extra.markedQualifiedLeads
    case 'vendas':
      return m.sales
    case 'faturamento':
      return m.revenue
    case 'roas':
      return m.roas
    case 'orcamento':
      return m.spend
    case 'impressoes':
      return m.impressions
    case 'cliques':
      return m.clicks
    case 'conversoes':
      return m.conversions
    case 'cpa':
      return m.cpa
    case 'cpc':
      return m.cpc
    case 'ctr':
      return m.ctr
    case 'cpm':
      return m.cpm
    case 'taxa_conversao':
      return m.conversionRate
    case 'cpl':
      return m.costPerLead
    default:
      return null
  }
}

/** Metas em que menor é melhor. */
export const LOWER_IS_BETTER = new Set(['cpa', 'cpc', 'cpm', 'cpl'])

/** % de atingimento da meta (menor é melhor em custo). */
export function goalAttainment(metricType: string | null, current: number | null, target: number | null): number | null {
  if (current == null || target == null || target <= 0) return null
  if (LOWER_IS_BETTER.has(metricType ?? '')) return current > 0 ? (target / current) * 100 : null
  return (current / target) * 100
}

export type AutoGoalStatus = 'on_track' | 'at_risk' | 'off_track'

/** Metas de volume (somam ao longo do mês): comparadas pela projeção do fim
 * do mês enquanto o mês está aberto. */
export const VOLUME_GOAL_TYPES = new Set(['leads', 'leads_qualificados', 'vendas', 'faturamento', 'impressoes', 'cliques', 'conversoes'])

/** Status de uma meta automática pelo ritmo do mês (null = sem dado para
 * decidir; o status gravado fica como está). Regras:
 * - volume (leads, vendas, faturamento, cliques…): projeção do fim do mês
 *   (ou o total, com o mês fechado) ≥ 100% da meta = no caminho certo,
 *   80–99% = em risco, < 80% = fora da rota;
 * - custo, menor é melhor (CPA, CPL, CPC, CPM): até a meta = no caminho
 *   certo, até 15% acima = em risco, mais que isso = fora da rota;
 * - taxa, maior é melhor (ROAS, CTR, taxa de conversão): na meta ou acima =
 *   no caminho certo, até 15% abaixo = em risco, mais que isso = fora da rota;
 * - orçamento (verba do mês): projeção a até 10% da meta, para mais ou para
 *   menos = no caminho certo, até 20% = em risco, além disso = fora da rota.
 * No começo do mês (antes do 7º dia) não decide: poucos dias oscilam. */
export function goalAutoStatus(metricType: string | null, current: number | null, target: number | null, period: Period): AutoGoalStatus | null {
  const type = metricType ?? ''
  if (!AUTO_GOAL_TYPES.has(type) || current == null || target == null || target <= 0) return null
  if (period.partial && period.daysElapsed < MIN_PROJECTION_DAYS) return null
  if (type === 'orcamento' || VOLUME_GOAL_TYPES.has(type)) {
    const value = period.partial ? projectMonth(current, period) : current
    if (value == null) return null
    if (type === 'orcamento') {
      const deviation = Math.abs(value / target - 1)
      return deviation <= 0.1 ? 'on_track' : deviation <= 0.2 ? 'at_risk' : 'off_track'
    }
    const r = value / target
    return r >= 1 ? 'on_track' : r >= 0.8 ? 'at_risk' : 'off_track'
  }
  if (LOWER_IS_BETTER.has(type)) {
    if (current <= 0) return null
    const r = current / target
    return r <= 1 ? 'on_track' : r <= 1.15 ? 'at_risk' : 'off_track'
  }
  const r = current / target
  return r >= 1 ? 'on_track' : r >= 0.85 ? 'at_risk' : 'off_track'
}

// ------------------------------------------------------------- verba

/** Gasto dos últimos 7 dias do período (até `period.end`, inclusive). */
export function last7DaysSpend(daily: Array<{ date: string; spend: number }>, period: Period): number {
  const from = addDays(period.end, -6)
  return daily.filter((d) => d.date >= from && d.date <= period.end).reduce((s, d) => s + d.spend, 0)
}

/** Ritmo de verba do mês: gasto até hoje + média diária dos últimos 7 dias ×
 * dias restantes. null antes do 7º dia (definição 13). */
export function projectedMonthSpend(spendToDate: number, last7Spend: number, period: Period): number | null {
  if (!period.partial || period.daysElapsed < MIN_PROJECTION_DAYS) return null
  return spendToDate + (last7Spend / 7) * (period.daysInMonth - period.daysElapsed)
}
