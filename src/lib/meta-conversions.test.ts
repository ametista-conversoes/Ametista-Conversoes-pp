import { describe, expect, it } from 'vitest'
import { metaConversionTotal } from '../../supabase/functions/_shared/meta-conversions.ts'

describe('conversões do Meta', () => {
  it('ignora engajamento/vídeo e conta cada família uma vez', () => {
    expect(
      metaConversionTotal([
        { action_type: 'post_engagement', value: '120' },
        { action_type: 'video_view', value: '900' },
        { action_type: 'link_click', value: '40' },
        { action_type: 'lead', value: '5' },
        { action_type: 'onsite_conversion.lead_grouped', value: '5' },
        { action_type: 'purchase', value: '2' },
        { action_type: 'omni_purchase', value: '2' },
        { action_type: 'offsite_conversion.fb_pixel_purchase', value: '2' },
        { action_type: 'onsite_conversion.messaging_conversation_started_7d', value: '3' },
      ]),
    ).toBe(10) // 5 leads + 2 compras + 3 conversas
  })
  it('sem ações = 0', () => {
    expect(metaConversionTotal(undefined)).toBe(0)
    expect(metaConversionTotal([{ action_type: 'like', value: '10' }])).toBe(0)
  })
})
