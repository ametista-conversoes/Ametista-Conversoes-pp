import { describe, expect, it } from 'vitest'
import { clientAdSummary } from '../../supabase/functions/_shared/client-ads.ts'
import {
  buildConclusionPayload,
  clientAutoValues,
  conclusionText,
  parseConclusionDraft,
  strongestCompetitor,
  compareEntries,
  copyEntryForNewMonth,
  emptyEntry,
  leaderCount,
  mergeClientValues,
  monthChanges,
  pickEntryValues,
  weightedImpressionShare,
  type EntryValues,
} from '../../supabase/functions/_shared/competitor-compare.ts'

const entry = (patch: Partial<EntryValues>): EntryValues => ({ ...emptyEntry(), ...patch })

describe('Análise de concorrentes — dados do mês', () => {
  it('lê só os campos de valor da linha do banco (numeric chega como texto)', () => {
    const v = pickEntryValues({ meta_active_ads: 4, maps_rating: '4.7' as unknown as number, formats: ['video'], id: 'x' } as never)
    expect(v.meta_active_ads).toBe(4)
    expect(v.maps_rating).toBe(4.7)
    expect(v.formats).toEqual(['video'])
    expect('id' in v).toBe(false)
  })

  it('valores automáticos do cliente só dos canais conectados', () => {
    const summary = clientAdSummary(
      [
        { channel: 'meta_ads', format: 'video', active: true, started_at: '2026-11-01', started_is_first_seen: false },
        { channel: 'meta_ads', format: 'imagem', active: true, started_at: '2026-12-03', started_is_first_seen: false },
      ],
      '2026-12-01',
      '2026-12-06',
    )
    const onlyMeta = clientAutoValues(summary, { hasMeta: true, hasGoogle: false, impressionShare: 62.34 })
    expect(onlyMeta).toEqual({ meta_active_ads: 2, formats: ['video', 'imagem'], new_ads_month: 1, oldest_ad_days: 35 })
    const both = clientAutoValues(summary, { hasMeta: true, hasGoogle: true, impressionShare: 62.34 })
    expect(both.google_advertises).toBe(false)
    expect(both.google_ads_count).toBe(0)
    expect(both.auction_impression_share).toBe(62.3)
    expect(clientAutoValues(summary, { hasMeta: false, hasGoogle: false, impressionShare: null })).toEqual({})
  })

  it('automático vale por cima do manual; o resto fica manual', () => {
    const merged = mergeClientValues(entry({ meta_active_ads: 99, maps_rating: 4.8 }), { meta_active_ads: 2 })
    expect(merged.meta_active_ads).toBe(2)
    expect(merged.maps_rating).toBe(4.8)
  })

  it('parcela de impressões ponderada pelas impressões, ignorando vazios', () => {
    expect(
      weightedImpressionShare([
        { impressions: 1000, search_impression_share: 50 },
        { impressions: 3000, search_impression_share: 70 },
        { impressions: 500, search_impression_share: null },
        { impressions: 0, search_impression_share: 10 },
      ]),
    ).toBe(65)
    expect(weightedImpressionShare([])).toBeNull()
  })

  it('"Copiar do mês anterior" copia todos os campos, sem compartilhar a lista de formatos', () => {
    const prev = entry({ meta_active_ads: 7, formats: ['video'], main_offer: 'Avaliação grátis', maps_rating: 4.6 })
    const copy = copyEntryForNewMonth(prev)
    expect(copy).toEqual(prev)
    copy.formats.push('imagem')
    expect(prev.formats).toEqual(['video'])
  })
})

describe('Análise de concorrentes — quem está na frente', () => {
  const client = entry({
    meta_active_ads: 4,
    google_advertises: true,
    google_ads_count: 3,
    formats: ['video', 'imagem'],
    new_ads_month: 1,
    oldest_ad_days: 20,
    maps_rating: 4.8,
    maps_reviews: 120,
    responds_reviews: true,
    page_speed_mobile: 55,
    whatsapp_response_minutes: 12,
    auction_impression_share: 40,
    main_offer: 'Avaliação gratuita',
  })
  const competitor = entry({
    meta_active_ads: 10,
    google_advertises: false,
    formats: ['video', 'carrossel', 'imagem'],
    new_ads_month: 1,
    oldest_ad_days: 95,
    maps_rating: 4.5,
    maps_reviews: 300,
    responds_reviews: false,
    page_speed_mobile: 80,
    whatsapp_response_minutes: 5,
    auction_overlap_rate: 35,
    auction_impression_share: 55,
    main_offer: 'Clareamento em 12x',
  })
  const rows = compareEntries(client, competitor)
  const row = (key: string) => rows.find((r) => r.key === key)!

  it('regras: mais anúncios, formatos, novos, nota, avaliações, velocidade = à frente; menor resposta = à frente', () => {
    expect(row('meta_active_ads').leader).toBe('concorrente')
    expect(row('google_advertises').leader).toBe('cliente')
    expect(row('formats').leader).toBe('concorrente')
    expect(row('new_ads_month').leader).toBe('empate')
    expect(row('maps_rating').leader).toBe('cliente')
    expect(row('maps_reviews').leader).toBe('concorrente')
    expect(row('responds_reviews').leader).toBe('cliente')
    expect(row('page_speed_mobile').leader).toBe('concorrente')
    expect(row('whatsapp_response_minutes').leader).toBe('concorrente')
    expect(row('auction_impression_share').leader).toBe('concorrente')
  })

  it('anúncio mais antigo maior vira o aviso de anúncio estável', () => {
    expect(row('oldest_ad_days').note).toBe('O concorrente tem um anúncio estável há 95 dias — sinal de anúncio vencedor.')
    expect(compareEntries(entry({ oldest_ad_days: 100 }), entry({ oldest_ad_days: 95 })).find((r) => r.key === 'oldest_ad_days')!.note).toBeNull()
  })

  it('texto só lado a lado; sem dado de um dos lados não tem vencedor', () => {
    expect(row('main_offer')).toMatchObject({ client: 'Avaliação gratuita', competitor: 'Clareamento em 12x', leader: null })
    expect(row('google_ads_count').leader).toBeNull()
    expect(row('instagram_followers').leader).toBeNull()
    expect(row('auction_overlap_rate').leader).toBeNull()
  })

  it('placar', () => {
    expect(leaderCount(rows)).toEqual({ cliente: 3, concorrente: 7, empate: 1 })
  })
})

describe('Análise de concorrentes — mudanças mês a mês', () => {
  it('descreve o que mudou', () => {
    const prev = entry({ meta_active_ads: 4, google_advertises: false, formats: ['imagem', 'carrossel'], maps_reviews: 100, main_offer: 'A', responds_reviews: false })
    const cur = entry({ meta_active_ads: 10, google_advertises: true, google_ads_count: 2, formats: ['imagem', 'video'], maps_reviews: 112, main_offer: 'B', responds_reviews: true })
    expect(monthChanges(prev, cur)).toEqual([
      '+6 anúncios ativos no Meta',
      'começou a anunciar no Google',
      'novo formato: vídeo',
      'deixou de usar: carrossel',
      'mudou a oferta principal',
      '+12 avaliações no Google Maps',
      'passou a responder as avaliações',
    ])
  })

  it('sem mês anterior ou sem os dois valores, não afirma mudança', () => {
    expect(monthChanges(null, entry({ meta_active_ads: 3 }))).toEqual([])
    expect(monthChanges(entry({ meta_active_ads: null }), entry({ meta_active_ads: 3 }))).toEqual([])
    expect(monthChanges(entry({ meta_active_ads: 5 }), entry({ meta_active_ads: 2 }))).toEqual(['-3 anúncios ativos no Meta'])
  })
})

describe('Análise de concorrentes — conclusão', () => {
  it('o que vai para a C.A.S.S.I.E.: tabela e mudanças, concorrentes anônimos, só valores de campo', () => {
    const payload = buildConclusionPayload({
      monthLabel: 'dezembro de 2026',
      client: entry({ meta_active_ads: 2 }),
      best: { cur: entry({ meta_active_ads: 8, main_offer: 'Clareamento' }), prev: entry({ meta_active_ads: 5 }) },
      others: [{ cur: entry({ maps_rating: 4.2 }), prev: null }],
    })
    expect(payload).toContain('Anúncios ativos no Meta | 2 | 8 | concorrente')
    expect(payload).toContain('- Concorrente principal: +3 anúncios ativos no Meta')
    expect(payload).toContain('- Concorrente B: sem dados do mês anterior')
    expect(payload).not.toMatch(/https?:|competitor-prints|\.png|\.jpe?g|print/i)
  })

  it('texto publicado e leitura da resposta da IA', () => {
    const draft = parseConclusionDraft({
      alerts: ' A ',
      oportunidades: 'B',
      actions: [{ acao: 'Testar vídeo', responsavel: 'Gestor', como_medir: 'CTR > 1,5% em 30 dias' }, { acao: '' }, { acao: 'X' }, { acao: 'Y' }],
    })
    expect(draft).toEqual({
      alerts: 'A',
      opportunities: 'B',
      actions: [
        { acao: 'Testar vídeo', responsavel: 'Gestor', como_medir: 'CTR > 1,5% em 30 dias' },
        { acao: 'X', responsavel: '', como_medir: '' },
      ],
    })
    expect(conclusionText(draft)).toBe('Alertas: A\n\nOportunidades: B\n\nAções para o próximo mês:\n1. Testar vídeo — responsável: Gestor — como medir: CTR > 1,5% em 30 dias\n2. X')
  })
})

describe('Análise de concorrentes — vários concorrentes', () => {
  const client = entry({ meta_active_ads: 0, maps_rating: 4.8, maps_reviews: 87, page_speed_mobile: 90 })
  const dent = entry({ meta_active_ads: 15, maps_rating: 5, maps_reviews: 120, page_speed_mobile: 85 })
  const core = entry({ meta_active_ads: 20, maps_rating: 5, maps_reviews: 200, page_speed_mobile: 95, new_ads_month: 10 })
  const marta = entry({ maps_rating: 4.2, maps_reviews: 50 })

  it('a C.A.S.S.I.E. recebe a tabela de TODOS os concorrentes e o placar de cada um', () => {
    const payload = buildConclusionPayload({ monthLabel: 'dezembro de 2026', client, best: { cur: dent, prev: null }, others: [{ cur: marta, prev: null }, { cur: core, prev: null }] })
    expect(payload).toContain('## Cliente × Concorrente principal')
    expect(payload).toContain('## Cliente × Concorrente B')
    expect(payload).toContain('## Cliente × Concorrente C')
    expect(payload).toContain('- Concorrente C: concorrente à frente em 4, cliente à frente em 0')
  })

  it('mais forte pelos dados (não o primeiro cadastrado)', () => {
    const s = strongestCompetitor(client, [
      { id: 'dent', values: dent },
      { id: 'marta', values: marta },
      { id: 'core', values: core },
    ])
    expect(s?.id).toBe('core')
    expect(strongestCompetitor(client, [{ id: 'vazio', values: entry({}) }])).toBeNull()
  })
})

