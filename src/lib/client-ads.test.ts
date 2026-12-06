import { describe, expect, it } from 'vitest'
import { clientAdSummary, googleAdFormat, metaAdFormat, type ClientAdRow } from '../../supabase/functions/_shared/client-ads.ts'

describe('anúncios do cliente (Análise de concorrentes)', () => {
  it('formato do Meta pelo criativo', () => {
    expect(metaAdFormat({ object_type: 'VIDEO' })).toBe('video')
    expect(metaAdFormat({ object_type: 'SHARE', object_story_spec: { link_data: { child_attachments: [{}, {}, {}] } } })).toBe('carrossel')
    expect(metaAdFormat({ object_type: 'SHARE', object_story_spec: { link_data: { child_attachments: [] } } })).toBe('imagem')
    expect(metaAdFormat({ object_type: 'PHOTO' })).toBe('imagem')
    expect(metaAdFormat({ asset_feed_spec: { videos: [{}] } })).toBe('video')
    expect(metaAdFormat(null)).toBe('outro')
  })

  it('formato do Google pelo tipo do anúncio', () => {
    expect(googleAdFormat('RESPONSIVE_SEARCH_AD')).toBe('pesquisa')
    expect(googleAdFormat('VIDEO_RESPONSIVE_AD')).toBe('video')
    expect(googleAdFormat('RESPONSIVE_DISPLAY_AD')).toBe('imagem')
    expect(googleAdFormat('SMART_CAMPAIGN_AD')).toBe('outro')
  })

  it('resumo: ativos por canal, formatos, novos no mês e o mais antigo', () => {
    const ads: ClientAdRow[] = [
      { channel: 'meta_ads', format: 'video', active: true, started_at: '2026-12-02', started_is_first_seen: false },
      { channel: 'meta_ads', format: 'imagem', active: true, started_at: '2026-09-10', started_is_first_seen: false },
      { channel: 'meta_ads', format: 'carrossel', active: false, started_at: '2026-08-01', started_is_first_seen: false },
      { channel: 'google_ads', format: 'pesquisa', active: true, started_at: '2026-12-01', started_is_first_seen: true },
      { channel: 'google_ads', format: 'pesquisa', active: true, started_at: '2026-12-04', started_is_first_seen: false },
    ]
    const s = clientAdSummary(ads, '2026-12-01', '2026-12-06')
    expect(s.metaActive).toBe(2)
    expect(s.googleAdvertises).toBe(true)
    expect(s.googleActive).toBe(2)
    expect(s.formats).toEqual(['video', 'imagem', 'pesquisa'])
    // Inativo não conta; "visto desde" (1ª sincronização) não conta como novo.
    expect(s.newInMonth).toBe(2)
    expect(s.oldestActiveDays).toBe(87)
    expect(s.oldestIsFirstSeen).toBe(false)
  })

  it('sem anúncio ativo', () => {
    const s = clientAdSummary([], '2026-12-01', '2026-12-06')
    expect(s).toEqual({ metaActive: 0, googleAdvertises: false, googleActive: 0, formats: [], newInMonth: 0, oldestActiveDays: null, oldestIsFirstSeen: false })
  })
})
