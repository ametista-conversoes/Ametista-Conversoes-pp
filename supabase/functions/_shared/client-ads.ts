// Anúncios do cliente, por anúncio (tabela `client_ads`, gravada pela
// sincronização diária dos clientes Dominação). Aqui ficam só regras puras —
// formato do anúncio a partir do que cada plataforma devolve e o resumo usado
// nos campos automáticos do cliente na Análise de concorrentes. Mesmo arquivo
// no servidor e no front (como o módulo de métricas).
import { daysBetween, monthStart } from './metrics.ts'

export type AdChannel = 'meta_ads' | 'google_ads'
export type AdFormat = 'video' | 'carrossel' | 'imagem' | 'pesquisa' | 'performance_max' | 'outro'

export const AD_FORMAT_LABEL: Record<AdFormat, string> = {
  video: 'Vídeo',
  carrossel: 'Carrossel',
  imagem: 'Imagem',
  pesquisa: 'Pesquisa',
  performance_max: 'Performance Max',
  outro: 'Outro',
}

/** Formato de um anúncio do Meta pelo criativo (`object_type` e anexos). */
export function metaAdFormat(creative: {
  object_type?: string | null
  video_id?: string | null
  object_story_spec?: { video_data?: unknown; link_data?: { child_attachments?: unknown[] } } | null
  asset_feed_spec?: { videos?: unknown[] } | null
} | null | undefined): AdFormat {
  if (!creative) return 'outro'
  const type = (creative.object_type ?? '').toUpperCase()
  const children = creative.object_story_spec?.link_data?.child_attachments
  if (Array.isArray(children) && children.length > 1) return 'carrossel'
  if (type === 'VIDEO' || creative.video_id || creative.object_story_spec?.video_data || (creative.asset_feed_spec?.videos?.length ?? 0) > 0) return 'video'
  if (type === 'PHOTO' || type === 'SHARE' || type === 'STATUS' || type === 'LINK') return 'imagem'
  return 'outro'
}

/** Formato de um anúncio do Google pelo tipo do anúncio (`ad_group_ad.ad.type`). */
export function googleAdFormat(adType: string | null | undefined): AdFormat {
  const t = (adType ?? '').toUpperCase()
  if (t.includes('VIDEO')) return 'video'
  if (t === 'RESPONSIVE_SEARCH_AD' || t === 'EXPANDED_TEXT_AD' || t === 'TEXT_AD' || t === 'CALL_AD' || t === 'EXPANDED_DYNAMIC_SEARCH_AD') return 'pesquisa'
  if (t.includes('DISPLAY') || t === 'IMAGE_AD' || t.includes('DISCOVERY') || t.includes('DEMAND_GEN') || t.includes('APP')) return 'imagem'
  return 'outro'
}

export interface ClientAdRow {
  channel: AdChannel
  format: AdFormat
  active: boolean
  started_at: string
  started_is_first_seen: boolean
}

export interface ClientAdSummary {
  /** Campo 1 — anúncios ativos no Meta. */
  metaActive: number
  /** Campo 2 — anuncia no Google e quantos anúncios ativos. */
  googleAdvertises: boolean
  googleActive: number
  /** Campo 3 — formatos dos anúncios ativos (ordem fixa). */
  formats: AdFormat[]
  /** Campo 4 — anúncios ativos iniciados no mês de referência. */
  newInMonth: number
  /** Campo 5 — dias no ar do anúncio ativo mais antigo (null sem anúncio ativo). */
  oldestActiveDays: number | null
  /** A data do mais antigo é "visto pelo app desde" (Google), não a data real. */
  oldestIsFirstSeen: boolean
}

const FORMAT_ORDER: AdFormat[] = ['video', 'carrossel', 'imagem', 'pesquisa', 'performance_max', 'outro']

/** Resumo dos anúncios do cliente para um mês de referência (AAAA-MM-DD,
 * qualquer dia do mês), contado até `asOf` (hoje, ou o fim do mês fechado). */
export function clientAdSummary(ads: ClientAdRow[], referenceMonth: string, asOf: string): ClientAdSummary {
  const active = ads.filter((a) => a.active)
  const month = monthStart(referenceMonth).slice(0, 7)
  const oldest = active.reduce<ClientAdRow | null>((o, a) => (o == null || a.started_at < o.started_at ? a : o), null)
  const formats = new Set(active.map((a) => a.format))
  const googleActive = active.filter((a) => a.channel === 'google_ads').length
  return {
    metaActive: active.filter((a) => a.channel === 'meta_ads').length,
    googleAdvertises: googleActive > 0,
    googleActive,
    formats: FORMAT_ORDER.filter((f) => formats.has(f)),
    newInMonth: active.filter((a) => a.started_at.slice(0, 7) === month && !a.started_is_first_seen).length,
    oldestActiveDays: oldest ? Math.max(0, daysBetween(oldest.started_at, asOf)) : null,
    oldestIsFirstSeen: oldest?.started_is_first_seen ?? false,
  }
}
