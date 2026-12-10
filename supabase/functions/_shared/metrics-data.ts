// Busca dos dados-base no servidor (Edge Functions) — mesmas funções de soma
// do banco que o front usa (`metrics_campaign_totals`, `metrics_lead_totals`,
// `metrics_daily_totals`, migration-114) e o mesmo cálculo
// (`computeMetrics`). Recebe um cliente do supabase-js (service role).
import {
  addDays,
  addMonths,
  computeMetrics,
  labelsForMonth,
  monthPeriod,
  sumCampaigns,
  todayIso,
  type CampaignTotals,
  type DailyAdRow,
  type LabelCounts,
  type Metrics,
  type Period,
} from './metrics.ts'

// deno-lint-ignore no-explicit-any
type Db = any

const num = (v: unknown) => Number(v ?? 0)

export interface ClientProfile {
  id: string
  plan: string | null
  average_ticket: number | null
  contract_start_date: string | null
  monthly_fee: number | null
}

export async function fetchProfiles(db: Db, clientIds: string[]): Promise<Map<string, ClientProfile>> {
  const { data, error } = await db.from('clients').select('id, plan, average_ticket, contract_start_date, monthly_fee').in('id', clientIds)
  if (error) throw error
  return new Map(
    ((data ?? []) as Array<Record<string, unknown>>).map((c) => [
      c.id as string,
      {
        id: c.id as string,
        plan: (c.plan as string | null) ?? null,
        average_ticket: c.average_ticket == null ? null : Number(c.average_ticket),
        contract_start_date: (c.contract_start_date as string | null) ?? null,
        monthly_fee: c.monthly_fee == null ? null : Number(c.monthly_fee),
      },
    ]),
  )
}

export async function fetchCampaignTotals(db: Db, clientIds: string[], start: string, end: string): Promise<Map<string, CampaignTotals[]>> {
  const { data, error } = await db.rpc('metrics_campaign_totals', { p_client_ids: clientIds, p_start: start, p_end: end })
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

export interface LeadTotals {
  leads: number
  saleLeads: number
  qualifiedLeads: number
  scheduledLeads: number
}

export async function fetchLeadTotals(db: Db, clientIds: string[], start: string, end: string): Promise<Map<string, LeadTotals>> {
  const { data, error } = await db.rpc('metrics_lead_totals', { p_client_ids: clientIds, p_start: start, p_end: end })
  if (error) throw error
  return new Map(
    ((data ?? []) as Array<Record<string, unknown>>).map((r) => [
      r.client_id as string,
      { leads: num(r.leads), saleLeads: num(r.sale_leads), qualifiedLeads: num(r.qualified_leads), scheduledLeads: num(r.scheduled_leads) },
    ]),
  )
}

export async function fetchDailyTotals(db: Db, clientId: string, start: string, end: string): Promise<DailyAdRow[]> {
  const { data, error } = await db.rpc('metrics_daily_totals', { p_client_ids: [clientId], p_start: start, p_end: end })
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

export interface MonthResult {
  period: Period
  metrics: Metrics
  labels: LabelCounts | null
  qualifiedLeads: number
}

/** Métricas dos últimos `count` meses de vários clientes (mais recente primeiro). */
export async function fetchMonthsForClients(
  db: Db,
  clientIds: string[],
  count: number,
  today: string = todayIso(),
): Promise<Map<string, MonthResult[]>> {
  const out = new Map<string, MonthResult[]>(clientIds.map((id) => [id, []]))
  if (clientIds.length === 0) return out
  const periods = Array.from({ length: count }, (_, i) => monthPeriod(addMonths(monthPeriod(today, today).month, -i), today))
  const oldest = periods[periods.length - 1]
  const [profiles, salesRes, weeksRes, ...perMonth] = await Promise.all([
    fetchProfiles(db, clientIds),
    db.from('client_monthly_sales').select('client_id, month, sales').in('client_id', clientIds).gte('month', oldest.month),
    db
      .from('client_weekly_labels')
      .select('client_id, week_start, novo, qualificado, agendado, venda, perdido')
      .in('client_id', clientIds)
      .gte('week_start', addDays(oldest.month, -6)),
    ...periods.map((p) => Promise.all([fetchCampaignTotals(db, clientIds, p.start, p.end), fetchLeadTotals(db, clientIds, p.start, p.end)])),
  ])
  if (salesRes.error) throw salesRes.error
  if (weeksRes.error) throw weeksRes.error
  const sales = (salesRes.data ?? []) as Array<{ client_id: string; month: string; sales: number }>
  const weeks = (weeksRes.data ?? []) as Array<{ client_id: string; week_start: string } & LabelCounts>
  periods.forEach((p, i) => {
    const [camps, leads] = perMonth[i] as [Map<string, CampaignTotals[]>, Map<string, LeadTotals>]
    for (const id of clientIds) {
      const profile = profiles.get(id)
      const lead = leads.get(id)
      const reported = sales.find((s) => s.client_id === id && s.month === p.month)?.sales
      out.get(id)!.push({
        period: p,
        metrics: computeMetrics({
          ads: sumCampaigns(camps.get(id) ?? []),
          leads: lead?.leads ?? 0,
          saleLeads: lead?.saleLeads ?? 0,
          scheduledLeads: lead?.scheduledLeads ?? 0,
          reportedSales: reported == null ? null : Number(reported),
          averageTicket: profile?.average_ticket ?? null,
          plan: profile?.plan ?? null,
          contractStart: profile?.contract_start_date ?? null,
          negotiatedFee: profile?.monthly_fee ?? null,
          period: p,
        }),
        labels: labelsForMonth(weeks.filter((w) => w.client_id === id), p.month),
        qualifiedLeads: lead?.qualifiedLeads ?? 0,
      })
    }
  })
  return out
}

/** Investimento e leads dos últimos 7 dias (até hoje, inclusive). */
export async function fetchLast7(db: Db, clientId: string, today: string = todayIso()) {
  const start = addDays(today, -6)
  const [camps, leads] = await Promise.all([
    fetchCampaignTotals(db, [clientId], start, today),
    fetchLeadTotals(db, [clientId], start, today),
  ])
  const ads = sumCampaigns(camps.get(clientId) ?? [])
  return { spend: ads.spend, conversions: ads.conversions, leads: leads.get(clientId)?.leads ?? 0 }
}
