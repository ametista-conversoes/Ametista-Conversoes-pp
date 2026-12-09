// Análise de concorrentes — busca dos dados que o app já tem do cliente
// (anúncios sincronizados, parcela de impressões, criativo aprovado). Mesma
// função no front (cliente supabase do navegador) e na C.A.S.S.I.E. (cliente
// de serviço), pra "Sugerir conclusão" usar exatamente os números da tela.
import { clientAdSummary, type ClientAdRow } from './client-ads.ts'
import { clientAutoValues, weightedImpressionShare, type EntryValues } from './competitor-compare.ts'
import { monthPeriod, todayIso } from './metrics.ts'

// deno-lint-ignore no-explicit-any
type Db = { from: (table: string) => any }

export interface ClientAuto {
  values: Partial<EntryValues>
  hasMeta: boolean
  hasGoogle: boolean
  oldestIsFirstSeen: boolean
  /** Sugestão para a oferta principal: o criativo aprovado mais recente. */
  offerSuggestion: string | null
}

export async function fetchClientAuto(db: Db, clientId: string, referenceMonth: string, today: string = todayIso()): Promise<ClientAuto> {
  const period = monthPeriod(referenceMonth, today)
  const [conns, ads, snaps, creative] = await Promise.all([
    db.from('digital_asset_connections').select('provider, digital_assets!inner(client_id)').eq('digital_assets.client_id', clientId),
    db.from('client_ads').select('channel, format, active, started_at, started_is_first_seen').eq('client_id', clientId),
    db
      .from('campaign_performance_snapshots')
      .select('impressions, search_impression_share')
      .eq('client_id', clientId)
      .eq('channel', 'google_ads')
      .gte('snapshot_date', period.start)
      .lte('snapshot_date', period.end),
    db
      .from('catalog_entries')
      .select('conteudo')
      .eq('client_id', clientId)
      .eq('catalog_type', 'criativo')
      .eq('tipo', 'texto')
      .eq('status', 'aprovado_implementado')
      .order('created_at', { ascending: false })
      .limit(1),
  ])
  for (const r of [conns, ads, snaps, creative]) if (r.error) throw r.error
  const providers = new Set(((conns.data ?? []) as Array<{ provider: string }>).map((c) => c.provider))
  const adRows = (ads.data ?? []) as ClientAdRow[]
  const hasMeta = providers.has('meta_ads') || adRows.some((a) => a.channel === 'meta_ads')
  const hasGoogle = providers.has('google_ads') || adRows.some((a) => a.channel === 'google_ads')
  const summary = clientAdSummary(adRows, referenceMonth, period.end)
  const share = weightedImpressionShare(
    ((snaps.data ?? []) as Array<{ impressions: number | string; search_impression_share: number | string | null }>).map((s) => ({
      impressions: Number(s.impressions ?? 0),
      search_impression_share: s.search_impression_share == null ? null : Number(s.search_impression_share),
    })),
  )
  const offer = ((creative.data ?? []) as Array<{ conteudo: string }>)[0]?.conteudo ?? null
  return {
    values: clientAutoValues(summary, { hasMeta, hasGoogle, impressionShare: share }),
    hasMeta,
    hasGoogle,
    oldestIsFirstSeen: summary.oldestIsFirstSeen,
    offerSuggestion: offer ? offer.split('\n')[0].slice(0, 140) : null,
  }
}
