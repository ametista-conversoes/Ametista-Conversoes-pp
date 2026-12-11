import { describe, expect, it } from 'vitest'
import { jsPDF } from 'jspdf'
import { buildServiceScriptPdf } from '@/lib/service-script-pdf'

describe('PDF do Roteiro v2', () => {
  it('nenhuma linha passa da margem direita e "→" vira "->"', () => {
    const texts: Array<{ text: string; x: number; size: number; font: string }> = []
    const target = new jsPDF()
    const orig = target.text.bind(target)
    target.text = ((text: string | string[], x: number, y: number, ...rest: unknown[]) => {
      for (const t of Array.isArray(text) ? text : [text]) texts.push({ text: t, x, size: target.getFontSize(), font: target.getFont().fontStyle })
      return (orig as (...a: unknown[]) => jsPDF)(text, x, y, ...rest)
    }) as typeof target.text
    try {
      const long = 'Oi, [nome]! Desculpe pela demora em responder. Sobre a avaliação de aparelho, posso verificar a disponibilidade para sábado. Você prefere [dia/horário 1] ou [dia/horário 2]?'
      const doc = buildServiceScriptPdf({
        clientName: 'Clínica Sorriso',
        referenceMonth: '2026-12-01',
        top: [{ point: 'so_preco', label: 'Só queria preço', count: 1, pct: 33.3, top: true }],
        totalConversations: 3,
        approved: [{ shortcut: '/sabado', message: long }, { shortcut: '/clareamento', message: long }],
        processChanges: 'Definir um responsável por responder em cada turno e ativar alerta para novos leads. Enviar lembrete na véspera.',
        goal: 'Lead → agendamento de 4% para 14%.',
      }, target)
      const measure = new jsPDF()
      for (const t of texts.filter((t) => t.x > 10 && t.text.length > 0)) {
        measure.setFontSize(t.size)
        measure.setFont('helvetica', t.font)
        expect(t.x + measure.getTextWidth(t.text), t.text).toBeLessThanOrEqual(210 - 16 + 0.5)
      }
      expect(texts.some((t) => t.text.includes('->'))).toBe(true)
      expect(texts.some((t) => t.text.includes('→'))).toBe(false)
      expect(texts.some((t) => t.text.startsWith('Nas 3 conversas analisadas'))).toBe(true)
      expect(doc.getNumberOfPages()).toBe(1)
    } finally {
      target.text = orig
    }
  })
})
