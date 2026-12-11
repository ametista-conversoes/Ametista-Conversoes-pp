// PDF de 1 página da Análise de concorrência, para a reunião com o cliente.
// Só a conclusão (alertas, oportunidades e 3 ações) — sem nomes, dados
// brutos ou prints dos concorrentes (decisão do usuário).
import { jsPDF } from 'jspdf'
import { monthName } from '@/lib/metrics'
import type { Conclusion } from '../../supabase/functions/_shared/competitor-compare.ts'

const MARGIN = 18
const WIDTH = 210 - MARGIN * 2
const PURPLE: [number, number, number] = [124, 58, 237]
const GRAY: [number, number, number] = [90, 98, 112]
// As fontes padrão do PDF não têm "→"; troca por "->" pra não sair lixo.
const pdfText = (t: string) => t.replace(/→/g, '->')

export function buildCompetitorPdf(clientName: string, referenceMonth: string, c: Conclusion): jsPDF {
  const doc = new jsPDF()
  let y = 22
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.setTextColor(...PURPLE)
  doc.text('Análise de concorrência', MARGIN, y)
  y += 7
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(11)
  doc.setTextColor(...GRAY)
  doc.text(`${clientName} · ${monthName(referenceMonth)}`, MARGIN, y)
  y += 10

  const section = (title: string, text: string | null) => {
    if (!text?.trim()) return
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(20, 20, 20)
    doc.text(title, MARGIN, y)
    y += 6
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10.5)
    const lines = doc.splitTextToSize(pdfText(text.trim()), WIDTH) as string[]
    doc.text(lines, MARGIN, y)
    y += lines.length * 5 + 6
  }
  section('Alertas', c.alerts)
  section('Oportunidades', c.opportunities)

  const actions = c.actions.filter((a) => a.acao.trim())
  if (actions.length) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(20, 20, 20)
    doc.text('3 ações para o próximo mês', MARGIN, y)
    y += 7
    actions.forEach((a, i) => {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10.5)
      const title = doc.splitTextToSize(pdfText(`${i + 1}. ${a.acao.trim()}`), WIDTH) as string[]
      doc.text(title, MARGIN, y)
      y += title.length * 5
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(...GRAY)
      const meta = doc.splitTextToSize(
        [a.responsavel.trim() && `Responsável: ${a.responsavel.trim()}`, a.como_medir.trim() && `Como medir: ${a.como_medir.trim()}`].filter(Boolean).join('   ·   '),
        WIDTH - 4,
      ) as string[]
      if (meta.length && meta[0]) {
        doc.text(meta, MARGIN + 4, y)
        y += meta.length * 5
      }
      doc.setTextColor(20, 20, 20)
      y += 4
    })
  }

  doc.setFontSize(8.5)
  doc.setTextColor(...GRAY)
  doc.text(
    doc.splitTextToSize('Baseado em dados públicos de concorrentes seus (anúncios, perfis e fichas). Gasto, custo por lead e vendas de concorrentes não são públicos.', WIDTH) as string[],
    MARGIN,
    285,
  )
  return doc
}

export function downloadCompetitorPdf(clientName: string, referenceMonth: string, c: Conclusion) {
  const slug = clientName.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()
  buildCompetitorPdf(clientName, referenceMonth, c).save(`concorrencia-${slug}-${referenceMonth.slice(0, 7)}.pdf`)
}
