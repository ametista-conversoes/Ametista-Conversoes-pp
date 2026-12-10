// Métricas de um cliente num mês — a ÚNICA forma de as telas obterem números
// de desempenho. Busca os dados-base (somas do banco: campanhas, leads,
// vendas informadas, etiquetas, plano/ticket/contratação) e calcula tudo com
// o módulo único (`@/lib/metrics`). Dashboard do Cliente, Relatórios, PDF,
// Portal do Gestor e Análise do Gestor usam este hook — mesmo cliente e
// mesmo mês dão sempre o mesmo número.
import { useQueries, useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import {
  AUTO_GOAL_TYPES,
  addMonths,
  computeMetrics,
  dailySeries,
  goalCurrentValue,
  labelsForMonth,
  monthPeriod,
  sumCampaigns,
  todayIso,
  type CampaignTotals,
  type DailyAdRow,
  type DailyPoint,
  type LabelCounts,
  type Metrics,
  type Period,
} from '@/lib/metrics'

export interface ClientMetricsProfile {
  plan: string | null
  average_ticket: number | null
  contract_start_date: string | null
  monthly_fee: number | null
}

interface LeadTotals {
  leads: number
  saleLeads: number
  qualifiedLeads: number
  scheduledLeads: number
}

export interface MonthMetricsResult {
  period: Period
  metrics: Metrics
  campaigns: CampaignTotals[]
  daily: DailyPoint[]
  dailyRows: DailyAdRow[]
  labels: LabelCounts | null
  /** Leads marcados como Qualificado/Agendado/Venda (meta "leads qualificados" sem etiquetas). */
  qualifiedLeads: number
}

export interface ClientMetricsData {
  current: MonthMetricsResult
  previous: MonthMetricsResult
}

const num = (v: unknown) => Number(v ?? 0)

async function fetchCampaigns(clientIds: string[], p: Period): Promise<Map<string, CampaignTotals[]>> {
  const { data, error } = await supabase.rpc('metrics_campaign_totals', { p_client_ids: clientIds, p_start: p.start, p_end: p.end })
  if (error) throw error
  const out = new Map<string, CampaignTotals[]>()
  for (const r of (data ?? []) as Array<Record<string, unknown>>) {
    const list = out.get(r.client_id as string) ?? []
    list.push({
      channel: r.channel as string,
      campaignId: r.campaign_id as string,
      spend: num(r.spend),
      impressions: num(r.impressions),
      clicks: num(r.clicks),
      conversions: num(r.conversions),
      conversionValue: num(r.conversion_value),
    })
    out.set(r.client_id as string, list)
  }
  return out
}

async function fetchLeads(clientIds: string[], p: Period): Promise<Map<string, LeadTotals>> {
  const { data, error } = await supabase.rpc('metrics_lead_totals', { p_client_ids: clientIds, p_start: p.start, p_end: p.end })
  if (error) throw error
  const out = new Map<string, LeadTotals>()
  for (const r of (data ?? []) as Array<Record<string, unknown>>) {
    out.set(r.client_id as string, { leads: num(r.leads), saleLeads: num(r.sale_leads), qualifiedLeads: num(r.qualified_leads), scheduledLeads: num(r.scheduled_leads) })
  }
  return out
}

async function fetchDaily(clientId: string, p: Period): Promise<DailyAdRow[]> {
  const { data, error } = await supabase.rpc('metrics_daily_totals', { p_client_ids: [clientId], p_start: p.start, p_end: p.end })
  if (error) throw error
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
    date: r.day as string,
    channel: r.channel as string,
    spend: num(r.spend),
    impressions: num(r.impressions),
    clicks: num(r.clicks),
    conversions: num(r.conversions),
  }))
}

async function fetchProfile(clientId: string): Promise<ClientMetricsProfile> {
  const { data, error } = await supabase
    .from('clients')
    .select('plan, average_ticket, contract_start_date, monthly_fee')
    .eq('id', clientId)
    .single()
  if (error) throw error
  return { plan: data.plan, average_ticket: data.average_ticket == null ? null : Number(data.average_ticket), contract_start_date: data.contract_start_date, monthly_fee: data.monthly_fee == null ? null : Number(data.monthly_fee) }
}

/** Métricas de um mês de um cliente (com o mês anterior, pra comparar). */
export async function fetchClientMonthMetrics(clientId: string, anyDayOfMonth: string, today: string = todayIso()): Promise<ClientMetricsData> {
  const current = monthPeriod(anyDayOfMonth, today)
  const previous = monthPeriod(addMonths(current.month, -1), today)
  const [profile, campCur, campPrev, leadsCur, leadsPrev, dailyCur, dailyPrev, sales, weeks] = await Promise.all([
    fetchProfile(clientId),
    fetchCampaigns([clientId], current),
    fetchCampaigns([clientId], previous),
    fetchLeads([clientId], current),
    fetchLeads([clientId], previous),
    fetchDaily(clientId, current),
    fetchDaily(clientId, previous),
    supabase.from('client_monthly_sales').select('month, sales').eq('client_id', clientId).in('month', [current.month, previous.month]),
    supabase
      .from('client_weekly_labels')
      .select('week_start, novo, qualificado, agendado, venda, perdido')
      .eq('client_id', clientId)
      .gte('week_start', addMonths(previous.month, 0).slice(0, 8) + '01')
      .lte('week_start', current.end),
  ])
  if (sales.error) throw sales.error
  if (weeks.error) throw weeks.error
  const weekRows = (weeks.data ?? []) as Array<{ week_start: string } & LabelCounts>
  // Semana começando nos últimos dias do mês anterior ao "previous" pode contar nele.
  const build = (p: Period, camps: CampaignTotals[], leads: LeadTotals | undefined, daily: DailyAdRow[]): MonthMetricsResult => {
    const reported = (sales.data ?? []).find((s) => s.month === p.month)?.sales
    return {
      period: p,
      metrics: computeMetrics({
        ads: sumCampaigns(camps),
        leads: leads?.leads ?? 0,
        saleLeads: leads?.saleLeads ?? 0,
        scheduledLeads: leads?.scheduledLeads ?? 0,
        reportedSales: reported == null ? null : Number(reported),
        averageTicket: profile.average_ticket,
        plan: profile.plan,
        contractStart: profile.contract_start_date,
        negotiatedFee: profile.monthly_fee,
        period: p,
      }),
      campaigns: camps,
      daily: dailySeries(daily),
      dailyRows: daily,
      labels: labelsForMonth(weekRows, p.month),
      qualifiedLeads: leads?.qualifiedLeads ?? 0,
    }
  }
  return {
    current: build(current, campCur.get(clientId) ?? [], leadsCur.get(clientId), dailyCur),
    previous: build(previous, campPrev.get(clientId) ?? [], leadsPrev.get(clientId), dailyPrev),
  }
}

export const metricsQueryKey = (clientId: string | null | undefined, month: string) => ['client-metrics', clientId, month]

/** Mês atual por padrão. `month` = qualquer dia do mês (AAAA-MM-DD). */
export function useClientMetrics(clientId: string | null | undefined, month?: string) {
  const day = month ?? todayIso()
  return useQuery({
    queryKey: metricsQueryKey(clientId, day.slice(0, 7)),
    queryFn: () => fetchClientMonthMetrics(clientId as string, day),
    enabled: !!clientId,
  })
}

/** Investimento do mês atual de vários clientes (Dashboard Executivo). */
export function useMonthSpendByClient(clientIds: string[]) {
  const period = monthPeriod(todayIso())
  return useQuery({
    queryKey: ['month-spend-by-client', period.month, [...clientIds].sort().join(',')],
    queryFn: async () => {
      if (clientIds.length === 0) return new Map<string, number>()
      const camps = await fetchCampaigns(clientIds, period)
      return new Map(clientIds.map((id) => [id, sumCampaigns(camps.get(id) ?? []).spend]))
    },
  })
}

/** Metas com o valor atual das metas automáticas calculado AO VIVO pelo
 * módulo (mês atual), igual ao das outras telas; metas manuais mantêm o valor
 * digitado. */
export function withLiveGoalValues<T extends { client_id?: string; metric_type: string | null; current_value: number | null }>(
  goals: T[],
  monthByClient: (clientId: string | undefined) => MonthMetricsResult | undefined,
): T[] {
  return goals.map((g) => {
    if (!AUTO_GOAL_TYPES.has(g.metric_type ?? '')) return g
    const month = monthByClient(g.client_id)
    if (!month) return g
    return {
      ...g,
      current_value: goalCurrentValue(g.metric_type, month.metrics, { labels: month.labels, markedQualifiedLeads: month.qualifiedLeads }),
    }
  })
}

/** Métricas do mês atual de vários clientes (telas com metas de vários clientes). */
export function useClientsMetrics(clientIds: string[]) {
  return useQueries({
    queries: [...new Set(clientIds)].map((id) => ({
      queryKey: metricsQueryKey(id, todayIso().slice(0, 7)),
      queryFn: () => fetchClientMonthMetrics(id, todayIso()),
    })),
    combine: (results) => {
      const ids = [...new Set(clientIds)]
      const map = new Map<string, ClientMetricsData>()
      results.forEach((r, i) => r.data && map.set(ids[i], r.data))
      return { data: map, isLoading: results.some((r) => r.isLoading) }
    },
  })
}

/** Busca as métricas do mês atual dos clientes das metas e devolve as metas
 * com o valor atual calculado pelo módulo (usado nos hooks de metas, então
 * toda tela de metas mostra o mesmo número do Dashboard). */
export async function attachLiveGoalValues<T extends { client_id?: string; metric_type: string | null; current_value: number | null }>(goals: T[]): Promise<T[]> {
  const ids = [...new Set(goals.filter((g) => AUTO_GOAL_TYPES.has(g.metric_type ?? '') && g.client_id).map((g) => g.client_id as string))]
  if (ids.length === 0) return goals
  const today = todayIso()
  const data = new Map(await Promise.all(ids.map(async (id) => [id, (await fetchClientMonthMetrics(id, today, today)).current] as const)))
  return withLiveGoalValues(goals, (id) => (id ? data.get(id) : undefined))
}
