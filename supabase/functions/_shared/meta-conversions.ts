// Conversões do Meta Ads (decisão do usuário, 05/12/2026): conta SÓ ações de
// conversão (lead, compra, contato/WhatsApp, agendamento, cadastro), não
// engajamento, curtida ou visualização de vídeo, que inflavam o número.
//
// O Meta devolve a mesma conversão em vários tipos ao mesmo tempo (ex.:
// "purchase", "omni_purchase" e "offsite_conversion.fb_pixel_purchase" são a
// MESMA compra vista por fontes diferentes). Por isso cada família conta uma
// vez só: o maior valor entre os tipos da família.

export const META_CONVERSION_FAMILIES: Record<string, string[]> = {
  lead: ['lead', 'onsite_conversion.lead_grouped', 'offsite_conversion.fb_pixel_lead', 'onsite_web_lead'],
  compra: ['omni_purchase', 'purchase', 'offsite_conversion.fb_pixel_purchase', 'onsite_web_purchase'],
  conversa: ['onsite_conversion.messaging_conversation_started_7d'],
  contato: ['contact', 'omni_contact', 'offsite_conversion.fb_pixel_contact'],
  agendamento: ['schedule', 'omni_schedule', 'offsite_conversion.fb_pixel_schedule'],
  cadastro: ['complete_registration', 'omni_complete_registration', 'offsite_conversion.fb_pixel_complete_registration'],
  inscricao: ['submit_application', 'offsite_conversion.fb_pixel_submit_application'],
}

export interface MetaAction {
  action_type?: string
  value?: string | number
}

/** Soma das conversões (ou valores de conversão) de uma linha de insights. */
export function metaConversionTotal(actions: MetaAction[] | null | undefined): number {
  if (!actions || actions.length === 0) return 0
  const byType = new Map<string, number>()
  for (const a of actions) {
    if (!a.action_type) continue
    byType.set(a.action_type, (byType.get(a.action_type) ?? 0) + Number(a.value ?? 0))
  }
  let total = 0
  for (const types of Object.values(META_CONVERSION_FAMILIES)) {
    total += Math.max(0, ...types.map((t) => byType.get(t) ?? 0))
  }
  return total
}
