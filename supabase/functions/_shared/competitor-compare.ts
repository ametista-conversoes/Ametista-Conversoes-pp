// Análise de concorrentes — regras puras, iguais no front e no servidor
// (a C.A.S.S.I.E. monta o resumo para "Sugerir conclusão" com estas mesmas
// funções): campos do mês, valores automáticos do cliente, "quem está na
// frente", mudanças desde o mês anterior e o que "Copiar do mês anterior"
// copia. Nada de print passa por aqui.
import { AD_FORMAT_LABEL, type AdFormat, type ClientAdSummary } from './client-ads.ts'

export type AdDestination = 'site' | 'whatsapp' | 'formulario' | 'outro'

export const AD_DESTINATION_LABEL: Record<AdDestination, string> = {
  site: 'Site',
  whatsapp: 'WhatsApp',
  formulario: 'Formulário',
  outro: 'Outro',
}

/** Os valores de uma linha do mês (concorrente ou cliente). */
export interface EntryValues {
  meta_active_ads: number | null
  google_advertises: boolean | null
  google_ads_count: number | null
  formats: string[]
  new_ads_month: number | null
  oldest_ad_days: number | null
  main_offer: string | null
  ad_destination: AdDestination | null
  maps_rating: number | null
  maps_reviews: number | null
  responds_reviews: boolean | null
  instagram_followers: number | null
  instagram_posts_month: number | null
  page_speed_mobile: number | null
  whatsapp_response_minutes: number | null
  auction_overlap_rate: number | null
  auction_impression_share: number | null
}

export const ENTRY_VALUE_KEYS: Array<keyof EntryValues> = [
  'meta_active_ads',
  'google_advertises',
  'google_ads_count',
  'formats',
  'new_ads_month',
  'oldest_ad_days',
  'main_offer',
  'ad_destination',
  'maps_rating',
  'maps_reviews',
  'responds_reviews',
  'instagram_followers',
  'instagram_posts_month',
  'page_speed_mobile',
  'whatsapp_response_minutes',
  'auction_overlap_rate',
  'auction_impression_share',
]

export const emptyEntry = (): EntryValues => ({
  meta_active_ads: null,
  google_advertises: null,
  google_ads_count: null,
  formats: [],
  new_ads_month: null,
  oldest_ad_days: null,
  main_offer: null,
  ad_destination: null,
  maps_rating: null,
  maps_reviews: null,
  responds_reviews: null,
  instagram_followers: null,
  instagram_posts_month: null,
  page_speed_mobile: null,
  whatsapp_response_minutes: null,
  auction_overlap_rate: null,
  auction_impression_share: null,
})

/** Só os campos de valor de uma linha do banco (o resto é ignorado). */
export function pickEntryValues(row: Partial<Record<keyof EntryValues, unknown>> | null | undefined): EntryValues {
  const out = emptyEntry()
  if (!row) return out
  for (const key of ENTRY_VALUE_KEYS) {
    const v = row[key]
    if (v === undefined) continue
    if (key === 'formats') out.formats = Array.isArray(v) ? (v as string[]) : []
    else (out as unknown as Record<string, unknown>)[key] = v === null ? null : typeof v === 'string' && !Number.isNaN(Number(v)) && NUMERIC_KEYS.has(key) ? Number(v) : v
  }
  return out
}

const NUMERIC_KEYS = new Set<keyof EntryValues>([
  'meta_active_ads',
  'google_ads_count',
  'new_ads_month',
  'oldest_ad_days',
  'maps_rating',
  'maps_reviews',
  'instagram_followers',
  'instagram_posts_month',
  'page_speed_mobile',
  'whatsapp_response_minutes',
  'auction_overlap_rate',
  'auction_impression_share',
])

/** Os 13 campos do prompt, na ordem, com onde o gestor olha o dado do
 * concorrente e quais chaves o campo preenche. */
export interface FieldGroup {
  n: number
  label: string
  keys: Array<keyof EntryValues>
  /** Onde olhar o dado do concorrente. */
  source: string
  /** O app preenche o lado do cliente sozinho (quando tem o dado). */
  clientAuto: Array<keyof EntryValues>
}

export const FIELD_GROUPS: FieldGroup[] = [
  { n: 1, label: 'Anúncios ativos no Meta', keys: ['meta_active_ads'], source: 'Biblioteca de Anúncios da Meta', clientAuto: ['meta_active_ads'] },
  { n: 2, label: 'Anuncia no Google? Quantos anúncios', keys: ['google_advertises', 'google_ads_count'], source: 'Centro de Transparência de Anúncios do Google', clientAuto: ['google_advertises', 'google_ads_count'] },
  { n: 3, label: 'Formatos ativos', keys: ['formats'], source: 'Biblioteca de Anúncios / Centro de Transparência', clientAuto: ['formats'] },
  { n: 4, label: 'Anúncios novos no mês', keys: ['new_ads_month'], source: 'Biblioteca de Anúncios (data de início)', clientAuto: ['new_ads_month'] },
  { n: 5, label: 'Anúncio ativo mais antigo (dias no ar)', keys: ['oldest_ad_days'], source: 'Biblioteca de Anúncios: "veiculação iniciada em"', clientAuto: ['oldest_ad_days'] },
  { n: 6, label: 'Oferta / chamada principal', keys: ['main_offer'], source: 'Anúncio mais antigo no ar', clientAuto: [] },
  { n: 7, label: 'Destino do anúncio', keys: ['ad_destination'], source: 'Clicar no anúncio', clientAuto: [] },
  { n: 8, label: 'Google Maps: nota e nº de avaliações', keys: ['maps_rating', 'maps_reviews'], source: 'Ficha do Google Maps', clientAuto: [] },
  { n: 9, label: 'Responde às avaliações?', keys: ['responds_reviews'], source: 'Ficha do Google Maps', clientAuto: [] },
  { n: 10, label: 'Instagram: seguidores e posts no mês', keys: ['instagram_followers', 'instagram_posts_month'], source: 'Perfil do Instagram', clientAuto: [] },
  { n: 11, label: 'Velocidade da página no celular (0–100)', keys: ['page_speed_mobile'], source: 'PageSpeed Insights', clientAuto: [] },
  { n: 12, label: 'Tempo de resposta no WhatsApp (min)', keys: ['whatsapp_response_minutes'], source: 'Teste opcional como interessado', clientAuto: [] },
  { n: 13, label: 'Google Ads — Leilões: sobreposição e parcela de impressões', keys: ['auction_overlap_rate', 'auction_impression_share'], source: 'Google Ads → Leilões', clientAuto: ['auction_impression_share'] },
]

/** O que não é público e a tela avisa que não dá para ver. */
export const NOT_PUBLIC_NOTE = 'Gasto, CPL, conversões e vendas do concorrente não são públicos — a análise compara só o que dá para ver de fora.'

/** Valores automáticos do cliente, só dos canais em que o app tem o dado
 * (conta conectada). O resto fica manual. */
export function clientAutoValues(
  ads: ClientAdSummary,
  opts: { hasMeta: boolean; hasGoogle: boolean; impressionShare: number | null },
): Partial<EntryValues> {
  const out: Partial<EntryValues> = {}
  if (opts.hasMeta) out.meta_active_ads = ads.metaActive
  if (opts.hasGoogle) {
    out.google_advertises = ads.googleAdvertises
    out.google_ads_count = ads.googleActive
  }
  if (opts.hasMeta || opts.hasGoogle) {
    out.formats = ads.formats
    out.new_ads_month = ads.newInMonth
    out.oldest_ad_days = ads.oldestActiveDays
  }
  if (opts.hasGoogle && opts.impressionShare != null) out.auction_impression_share = Math.round(opts.impressionShare * 10) / 10
  return out
}

/** Linha do cliente: automático por cima do manual (onde há automático). */
export function mergeClientValues(manual: EntryValues, auto: Partial<EntryValues>): EntryValues {
  return { ...manual, ...auto }
}

/** Parcela de impressões de Pesquisa do mês, ponderada pelas impressões. */
export function weightedImpressionShare(rows: Array<{ impressions: number; search_impression_share: number | null }>): number | null {
  let w = 0
  let sum = 0
  for (const r of rows) {
    if (r.search_impression_share == null || !(r.impressions > 0)) continue
    w += r.impressions
    sum += r.impressions * Number(r.search_impression_share)
  }
  return w > 0 ? sum / w : null
}

// ------------------------------------------------ quem está na frente
export type Leader = 'cliente' | 'concorrente' | 'empate' | null

type Rule = 'maior' | 'menor' | 'sim' | 'texto' | 'informativo'

export interface ComparisonRow {
  key: string
  label: string
  rule: Rule
  client: string
  competitor: string
  leader: Leader
  /** Frase extra (ex.: anúncio estável do concorrente). */
  note: string | null
}

const fmtNum = (v: number | null, suffix = '') => (v == null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${suffix}`)
const fmtBool = (v: boolean | null) => (v == null ? '—' : v ? 'Sim' : 'Não')
const fmtFormats = (f: string[]) => (f.length === 0 ? '—' : f.map((x) => AD_FORMAT_LABEL[x as AdFormat] ?? x).join(', '))

function compareNum(a: number | null, b: number | null, rule: 'maior' | 'menor'): Leader {
  if (a == null || b == null) return null
  if (a === b) return 'empate'
  return (rule === 'maior' ? a > b : a < b) ? 'cliente' : 'concorrente'
}

function compareBool(a: boolean | null, b: boolean | null): Leader {
  if (a == null || b == null) return null
  if (a === b) return 'empate'
  return a ? 'cliente' : 'concorrente'
}

/** Tabela cliente × melhor concorrente, com "quem está na frente". */
export function compareEntries(client: EntryValues, competitor: EntryValues): ComparisonRow[] {
  const rows: ComparisonRow[] = []
  const num = (key: keyof EntryValues, label: string, rule: 'maior' | 'menor', suffix = '') => {
    const a = client[key] as number | null
    const b = competitor[key] as number | null
    rows.push({ key, label, rule, client: fmtNum(a, suffix), competitor: fmtNum(b, suffix), leader: compareNum(a, b, rule), note: null })
  }
  const bool = (key: keyof EntryValues, label: string) => {
    const a = client[key] as boolean | null
    const b = competitor[key] as boolean | null
    rows.push({ key, label, rule: 'sim', client: fmtBool(a), competitor: fmtBool(b), leader: compareBool(a, b), note: null })
  }
  const text = (key: string, label: string, a: string, b: string) => rows.push({ key, label, rule: 'texto', client: a, competitor: b, leader: null, note: null })

  num('meta_active_ads', 'Anúncios ativos no Meta', 'maior')
  bool('google_advertises', 'Anuncia no Google')
  num('google_ads_count', 'Anúncios no Google', 'maior')
  rows.push({
    key: 'formats',
    label: 'Formatos ativos',
    rule: 'maior',
    client: fmtFormats(client.formats),
    competitor: fmtFormats(competitor.formats),
    leader: client.formats.length === 0 && competitor.formats.length === 0 ? null : compareNum(client.formats.length, competitor.formats.length, 'maior'),
    note: null,
  })
  num('new_ads_month', 'Anúncios novos no mês', 'maior')
  {
    const a = client.oldest_ad_days
    const b = competitor.oldest_ad_days
    rows.push({
      key: 'oldest_ad_days',
      label: 'Anúncio ativo mais antigo',
      rule: 'maior',
      client: fmtNum(a, ' dias'),
      competitor: fmtNum(b, ' dias'),
      leader: compareNum(a, b, 'maior'),
      note: b != null && (a == null || b > a) && b >= 30 ? `O concorrente tem um anúncio estável há ${b} dias — sinal de anúncio vencedor.` : null,
    })
  }
  text('main_offer', 'Oferta / chamada principal', client.main_offer ?? '—', competitor.main_offer ?? '—')
  text('ad_destination', 'Destino do anúncio', client.ad_destination ? AD_DESTINATION_LABEL[client.ad_destination] : '—', competitor.ad_destination ? AD_DESTINATION_LABEL[competitor.ad_destination] : '—')
  num('maps_rating', 'Nota no Google Maps', 'maior')
  num('maps_reviews', 'Avaliações no Google Maps', 'maior')
  bool('responds_reviews', 'Responde às avaliações')
  num('instagram_followers', 'Seguidores no Instagram', 'maior')
  num('instagram_posts_month', 'Posts no Instagram no mês', 'maior')
  num('page_speed_mobile', 'Velocidade da página no celular', 'maior')
  num('whatsapp_response_minutes', 'Tempo de resposta no WhatsApp', 'menor', ' min')
  num('auction_impression_share', 'Parcela de impressões (Leilões)', 'maior', '%')
  rows.push({
    key: 'auction_overlap_rate',
    label: 'Taxa de sobreposição (Leilões)',
    rule: 'informativo',
    client: '—',
    competitor: fmtNum(competitor.auction_overlap_rate, '%'),
    leader: null,
    note: null,
  })
  return rows
}

export function leaderCount(rows: ComparisonRow[]): { cliente: number; concorrente: number; empate: number } {
  const out = { cliente: 0, concorrente: 0, empate: 0 }
  for (const r of rows) if (r.leader) out[r.leader]++
  return out
}

// ------------------------------------------------ mudanças mês a mês
const signed = (n: number) => (n > 0 ? `+${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}` : n.toLocaleString('pt-BR', { maximumFractionDigits: 1 }))

/** O que mudou num concorrente desde o mês anterior (só o que dá para
 * afirmar: os dois meses com o campo preenchido). */
export function monthChanges(prev: EntryValues | null, cur: EntryValues): string[] {
  if (!prev) return []
  const out: string[] = []
  const delta = (key: keyof EntryValues, text: (d: string) => string) => {
    const a = prev[key] as number | null
    const b = cur[key] as number | null
    if (a == null || b == null || a === b) return
    out.push(text(signed(Math.round((b - a) * 10) / 10)))
  }
  delta('meta_active_ads', (d) => `${d} anúncios ativos no Meta`)
  if (prev.google_advertises === false && cur.google_advertises === true) out.push('começou a anunciar no Google')
  else if (prev.google_advertises === true && cur.google_advertises === false) out.push('parou de anunciar no Google')
  else delta('google_ads_count', (d) => `${d} anúncios no Google`)
  for (const f of cur.formats.filter((x) => !prev.formats.includes(x))) out.push(`novo formato: ${(AD_FORMAT_LABEL[f as AdFormat] ?? f).toLowerCase()}`)
  for (const f of prev.formats.filter((x) => !cur.formats.includes(x))) out.push(`deixou de usar: ${(AD_FORMAT_LABEL[f as AdFormat] ?? f).toLowerCase()}`)
  if (prev.main_offer && cur.main_offer && prev.main_offer.trim() !== cur.main_offer.trim()) out.push('mudou a oferta principal')
  if (prev.ad_destination && cur.ad_destination && prev.ad_destination !== cur.ad_destination) {
    out.push(`destino do anúncio: ${AD_DESTINATION_LABEL[prev.ad_destination]} → ${AD_DESTINATION_LABEL[cur.ad_destination]}`)
  }
  delta('maps_rating', (d) => `nota no Google Maps ${d}`)
  delta('maps_reviews', (d) => `${d} avaliações no Google Maps`)
  if (prev.responds_reviews === false && cur.responds_reviews === true) out.push('passou a responder as avaliações')
  else if (prev.responds_reviews === true && cur.responds_reviews === false) out.push('parou de responder as avaliações')
  delta('instagram_followers', (d) => `${d} seguidores no Instagram`)
  delta('page_speed_mobile', (d) => `velocidade da página ${d}`)
  delta('whatsapp_response_minutes', (d) => `tempo de resposta no WhatsApp ${d} min`)
  delta('auction_impression_share', (d) => `parcela de impressões ${d} p.p.`)
  return out
}

/** "Copiar do mês anterior": todos os campos da linha (prints e conclusão
 * não são copiados). Na linha do cliente, os automáticos continuam vindo da
 * sincronização por cima do que foi copiado. */
export function copyEntryForNewMonth(prev: EntryValues): EntryValues {
  return { ...prev, formats: [...prev.formats] }
}

// ------------------------------------------------ conclusão
export interface ConclusionAction {
  acao: string
  responsavel: string
  como_medir: string
}

export interface Conclusion {
  alerts: string | null
  opportunities: string | null
  actions: ConclusionAction[]
}

/** Nome anônimo dos concorrentes fora da tela do gestor (C.A.S.S.I.E., texto
 * publicado e PDF): o principal e os demais por letra. */
export const anonymousName = (index: number, isBest: boolean) => (isBest ? 'Concorrente principal' : `Concorrente ${String.fromCharCode(66 + index)}`)

/** O que a C.A.S.S.I.E. recebe em "Sugerir conclusão": a tabela de
 * comparação e as mudanças do mês, com concorrentes anônimos. Só valores de
 * campo — nenhum print, link, nome ou observação livre entra aqui. */
export function buildConclusionPayload(input: {
  monthLabel: string
  client: EntryValues
  best: { cur: EntryValues; prev: EntryValues | null } | null
  others: Array<{ cur: EntryValues; prev: EntryValues | null }>
}): string {
  const lines: string[] = [`Mês de referência: ${input.monthLabel}`]
  const all = [
    ...(input.best ? [{ name: anonymousName(0, true), ...input.best }] : []),
    ...input.others.map((o, i) => ({ name: anonymousName(i, false), ...o })),
  ]
  if (all.length === 0) return `${lines[0]}\n\nSem dados de concorrentes neste mês.`
  // Placar de cada concorrente contra o cliente — o "principal" é o escolhido
  // pelo gestor, mas o mais forte pelos dados pode ser outro.
  lines.push('\n## Placar (em quantos campos cada um está à frente)')
  const scored = all.map((c) => ({ ...c, rows: compareEntries(input.client, c.cur) }))
  for (const c of scored) {
    const sc = leaderCount(c.rows)
    lines.push(`- ${c.name}: concorrente à frente em ${sc.concorrente}, cliente à frente em ${sc.cliente}, empate em ${sc.empate}`)
  }
  for (const c of scored) {
    lines.push(`\n## Cliente × ${c.name}`, `campo | cliente | ${c.name.toLowerCase()} | quem está na frente`)
    for (const r of c.rows) {
      if (r.client === '—' && r.competitor === '—') continue
      lines.push([r.label, r.client, r.competitor, r.leader ?? '—'].join(' | '))
      if (r.note) lines.push(`  obs.: ${r.note}`)
    }
  }
  lines.push('\n## Mudanças desde o mês anterior')
  for (const c of all) {
    const changes = monthChanges(c.prev, c.cur)
    lines.push(`- ${c.name}: ${c.prev ? (changes.length ? changes.join('; ') : 'nada mudou nos campos preenchidos') : 'sem dados do mês anterior'}`)
  }
  return lines.join('\n')
}

/** Concorrente mais à frente do cliente pelos dados do mês (maior número de
 * campos em que o concorrente ganha; empate: menos campos do cliente). */
export function strongestCompetitor<T extends { id: string }>(client: EntryValues, list: Array<T & { values: EntryValues }>): (T & { score: number }) | null {
  let best: (T & { score: number; clientWins: number }) | null = null
  for (const c of list) {
    const sc = leaderCount(compareEntries(client, c.values))
    if (sc.concorrente + sc.cliente === 0) continue
    if (!best || sc.concorrente > best.score || (sc.concorrente === best.score && sc.cliente < best.clientWins)) {
      best = { ...c, score: sc.concorrente, clientWins: sc.cliente }
    }
  }
  return best
}

/** Texto publicado na Análise do Gestor (seção de concorrência) e no PDF. */
export function conclusionText(c: Conclusion): string {
  const parts: string[] = []
  if (c.alerts?.trim()) parts.push(`Alertas: ${c.alerts.trim()}`)
  if (c.opportunities?.trim()) parts.push(`Oportunidades: ${c.opportunities.trim()}`)
  const actions = c.actions.filter((a) => a.acao.trim())
  if (actions.length) {
    parts.push(
      `Ações para o próximo mês:\n${actions
        .map((a, i) => `${i + 1}. ${a.acao.trim()}${a.responsavel.trim() ? ` — responsável: ${a.responsavel.trim()}` : ''}${a.como_medir.trim() ? ` — como medir: ${a.como_medir.trim()}` : ''}`)
        .join('\n')}`,
    )
  }
  return parts.join('\n\n')
}

/** Normaliza a resposta da C.A.S.S.I.E. (JSON) num rascunho de conclusão. */
export function parseConclusionDraft(raw: unknown): Conclusion {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const actions = Array.isArray(o.actions) ? o.actions : Array.isArray(o.acoes) ? o.acoes : []
  return {
    alerts: str(o.alerts ?? o.alertas) || null,
    opportunities: str(o.opportunities ?? o.oportunidades) || null,
    actions: actions
      .slice(0, 3)
      .map((a) => {
        const x = (a && typeof a === 'object' ? a : {}) as Record<string, unknown>
        return { acao: str(x.acao ?? x.action), responsavel: str(x.responsavel), como_medir: str(x.como_medir ?? x.medida) }
      })
      .filter((a) => a.acao),
  }
}
