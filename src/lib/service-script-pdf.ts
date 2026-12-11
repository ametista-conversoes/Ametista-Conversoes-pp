// PDF de 1 página do "Roteiro de atendimento v2" (identidade do app: roxo
// #7C3AED). Sem dados pessoais: só os pontos de perda, as respostas
// aprovadas, as mudanças de processo e a meta.
import { jsPDF } from 'jspdf'
import { monthName } from '@/lib/metrics'
import { whatWeSaw, type LossCount } from '../../supabase/functions/_shared/service-review.ts'

const M = 16
const W = 210 - M * 2
const PURPLE: [number, number, number] = [124, 58, 237]
const DARK: [number, number, number] = [19, 28, 49]
const GRAY: [number, number, number] = [90, 98, 112]

export interface ScriptPdfInput {
  clientName: string
  referenceMonth: string
  top: LossCount[]
  totalConversations: number
  approved: Array<{ shortcut: string; message: string }>
  processChanges: string | null
  goal: string | null
}

export function buildServiceScriptPdf(i: ScriptPdfInput, doc: jsPDF = new jsPDF()): jsPDF {
  doc.setFillColor(...DARK)
  doc.rect(0, 0, 210, 26, 'F')
  doc.setFillColor(...PURPLE)
  doc.rect(0, 26, 210, 1.2, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text('Roteiro de atendimento v2', M, 12)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.text(`${i.clientName} · revisão de ${monthName(i.referenceMonth)} · Ametista Conversões`, M, 19)

  let y = 36
  // Tamanho da fonte das respostas encolhe se o conteúdo for longo (1 página).
  const totalChars = i.approved.reduce((a, r) => a + r.message.length, 0) + (i.processChanges?.length ?? 0)
  const body = totalChars > 2200 ? 8.3 : totalChars > 1500 ? 9 : 9.8
  const lh = body * 0.47

  const title = (t: string) => {
    doc.setTextColor(...PURPLE)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11.5)
    doc.text(t, M, y)
    y += 6
    doc.setTextColor(20, 20, 20)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(body)
  }
  // As fontes padrão do PDF não têm "→"; troca por "->" pra não sair lixo.
  const pdfText = (t: string) => t.replace(/→/g, '->').replace(/[‘’]/g, "'")
  const para = (text: string, indent = 0) => {
    const lines = doc.splitTextToSize(pdfText(text), W - indent) as string[]
    doc.text(lines, M + indent, y)
    y += lines.length * lh + 1.5
  }

  title('1. O que vimos')
  const saw = whatWeSaw(i.top, i.totalConversations)
  para(saw.intro)
  for (const item of saw.items) para(`•  ${item}`, 3)
  y += 2

  title('2. O que muda')
  for (const r of i.approved) {
    doc.setFont('helvetica', 'bold')
    para(r.shortcut)
    y -= 1
    doc.setFont('helvetica', 'normal')
    para(r.message, 3)
  }
  if (i.processChanges?.trim()) {
    doc.setFont('helvetica', 'bold')
    para('Mudanças no processo')
    y -= 1
    doc.setFont('helvetica', 'normal')
    para(i.processChanges.trim(), 3)
  }
  y += 2

  title('3. Meta para o próximo mês')
  para(i.goal?.trim() || '—')

  doc.setFontSize(7.5)
  doc.setTextColor(...GRAY)
  doc.text('Baseado em conversas reais de leads, sem nomes nem números. Cadastre as respostas em WhatsApp Business > Ferramentas > Respostas rápidas.', M, 290)
  return doc
}

export const serviceScriptFileName = (clientName: string, month: string) =>
  `roteiro-atendimento-v2-${clientName.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}-${month.slice(0, 7)}.pdf`
