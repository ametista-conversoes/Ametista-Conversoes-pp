// Dados que a verificação de riscos (detectRisks, modo Auditora) precisa.
// Usado pela Cassie (Auditora) e pela rotina de métricas (riscos altos que
// entram no Health Score) — os dois veem exatamente os mesmos riscos.
import { fetchLast7 } from '../_shared/metrics-data.ts'
import type { AbTest, AuditInput } from './context.ts'

// deno-lint-ignore no-explicit-any
type Db = any

function isoDaysAgo(today: string, days: number): string {
  return new Date(Date.parse(`${today}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)
}

export async function fetchAuditInput(
  supabase: Db,
  clientId: string,
  plan: string | null,
  today: string,
  known: { monthSpendToDate: number; cplGoal: number | null; abTests: AbTest[] },
): Promise<AuditInput> {
  const threeDaysAgo = new Date(Date.parse(`${today}T12:00:00Z`) - 3 * 86_400_000).toISOString()
  const thirtyDaysAgo = new Date(Date.parse(`${today}T12:00:00Z`) - 30 * 86_400_000).toISOString()
  const [last7Res, campaignRes, clientTasksRes, tasksRes, staleRes, analysisRes, alertsRes, incidentsRes] = await Promise.all([
    fetchLast7(supabase, clientId, today),
    supabase
      .from('campaign_performance_snapshots')
      .select('external_campaign_id, external_campaign_name, snapshot_date, spend, impressions, clicks, conversions')
      .eq('client_id', clientId)
      .gte('snapshot_date', isoDaysAgo(today, 20))
      .limit(1000),
    supabase.from('client_tasks').select('title, due_date').eq('client_id', clientId).neq('status', 'done').is('archived_at', null).lt('due_date', today),
    supabase.from('tasks').select('title, due_date').eq('client_id', clientId).neq('status', 'done').is('archived_at', null).lt('due_date', today),
    supabase
      .from('form_responses')
      .select('id', { count: 'exact', head: true })
      .eq('client_id', clientId)
      .eq('status', 'novo')
      .lt('submitted_at', threeDaysAgo)
      .gte('submitted_at', thirtyDaysAgo),
    supabase
      .from('manager_analyses')
      .select('published_at')
      .eq('client_id', clientId)
      .eq('status', 'publicada')
      .order('published_at', { ascending: false })
      .limit(1),
    supabase.from('alerts').select('title, severity').eq('client_id', clientId).eq('resolved', false).gte('created_at', thirtyDaysAgo),
    supabase.from('incidents').select('title, severity').eq('client_id', clientId).in('status', ['open', 'in_progress']),
  ])

  const last7 = last7Res

  return {
    today,
    plan,
    last7,
    cplGoal: known.cplGoal,
    monthSpendToDate: known.monthSpendToDate,
    campaignDays: ((campaignRes.data ?? []) as Array<Record<string, unknown>>).map((r) => ({
      campaign: String(r.external_campaign_name ?? r.external_campaign_id),
      date: String(r.snapshot_date),
      spend: Number(r.spend ?? 0),
      impressions: Number(r.impressions ?? 0),
      clicks: Number(r.clicks ?? 0),
      conversions: Number(r.conversions ?? 0),
    })),
    overdueClientTasks: (clientTasksRes.data ?? []) as Array<{ title: string; due_date: string }>,
    overdueManagerTasks: (tasksRes.data ?? []) as Array<{ title: string; due_date: string }>,
    staleNewLeads: staleRes.count ?? 0,
    lastPublishedAnalysisAt: (analysisRes.data?.[0] as { published_at: string | null } | undefined)?.published_at ?? null,
    abTests: known.abTests,
    openAlerts: (alertsRes.data ?? []) as Array<{ title: string; severity: string }>,
    openIncidents: (incidentsRes.data ?? []) as Array<{ title: string; severity: string }>,
  }
}
