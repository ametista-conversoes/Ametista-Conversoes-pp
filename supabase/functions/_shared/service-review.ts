// Revisão de atendimento — regras puras, iguais no front e no servidor (a
// C.A.S.S.I.E. monta a entrada do modo "Revisão de atendimento" com estas
// mesmas funções). Nada de imagem, nome ou telefone passa por aqui.
import type { Metrics } from './metrics.ts'

export const CYCLE_STATUSES = ['coletando', 'classificando', 'respostas_em_revisao', 'roteiro_publicado', 'medindo_resultado', 'encerrado'] as const
export type CycleStatus = (typeof CYCLE_STATUSES)[number]

export const CYCLE_STATUS_LABEL: Record<CycleStatus, string> = {
  coletando: 'Coletando conversas',
  classificando: 'Classificando',
  respostas_em_revisao: 'Respostas em revisão',
  roteiro_publicado: 'Roteiro publicado',
  medindo_resultado: 'Medindo resultado',
  encerrado: 'Encerrado',
}

/** O que cada estado significa (texto mostrado no ciclo). */
export const CYCLE_STATUS_HELP: Record<CycleStatus, string> = {
  coletando: 'Esperando os prints das conversas que o cliente vai mandar.',
  classificando: 'Cadastrando as conversas e marcando onde cada uma morreu.',
  respostas_em_revisao: 'A C.A.S.S.I.E. sugeriu as respostas; aprove, edite ou descarte e publique o Roteiro v2.',
  roteiro_publicado: 'Roteiro entregue ao cliente (etapa concluída). A medição começa no 1º dia do mês seguinte.',
  medindo_resultado: 'Mês seguinte à publicação: o cliente usa as respostas novas e os números do mês vão se acumulando. Termina no último dia do mês.',
  encerrado: 'O mês de medição fechou: a tabela antes × depois está pronta. Os prints são apagados 90 dias depois.',
}

/** Etapas que contam como concluídas quando são o status atual (marcos). */
export const MILESTONE_STATUSES = new Set<CycleStatus>(['roteiro_publicado', 'encerrado'])

/** Avanço manual permitido (o resto é automático: publicar o roteiro e a
 * medição do mês seguinte). */
export function nextManualStatus(s: CycleStatus): CycleStatus | null {
  if (s === 'coletando') return 'classificando'
  if (s === 'classificando') return 'respostas_em_revisao'
  return null
}

/** Volta manual de etapa (antes de publicar o roteiro; depois de publicado,
 * o cliente já recebeu — não volta). */
export function previousManualStatus(s: CycleStatus): CycleStatus | null {
  if (s === 'classificando') return 'coletando'
  if (s === 'respostas_em_revisao') return 'classificando'
  return null
}

export const LOSS_POINTS = ['sem_resposta', 'so_preco', 'preco_alto', 'horario_distancia', 'nao_qualificado', 'faltou', 'sumiu_meio', 'outro'] as const
export type LossPoint = (typeof LOSS_POINTS)[number]

export const LOSS_POINT_LABEL: Record<LossPoint, string> = {
  sem_resposta: 'Sem resposta da clínica',
  so_preco: 'Só queria preço',
  preco_alto: 'Preço alto / "vou pensar"',
  horario_distancia: 'Horário ou distância',
  nao_qualificado: 'Não qualificado',
  faltou: 'Sumiu depois de agendar (faltou)',
  sumiu_meio: 'Sumiu no meio',
  outro: 'Outro',
}

/** Pontos que costumam pedir mudança de processo, não só de texto. */
export const PROCESS_POINTS = new Set<LossPoint>(['sem_resposta', 'faltou'])

export const FINAL_LABELS = ['novo', 'qualificado', 'agendado', 'venda', 'perdido'] as const
export type FinalLabel = (typeof FINAL_LABELS)[number]
export const FINAL_LABEL_TEXT: Record<FinalLabel, string> = { novo: 'Novo', qualificado: 'Qualificado', agendado: 'Agendado', venda: 'Venda', perdido: 'Perdido' }

export const SEGMENTS = ['odontologia', 'medico', 'estetica', 'fisioterapia', 'nutricao', 'outro'] as const
export type Segment = (typeof SEGMENTS)[number]
export const SEGMENT_LABEL: Record<Segment, string> = {
  odontologia: 'Odontologia',
  medico: 'Médico',
  estetica: 'Estética',
  fisioterapia: 'Fisioterapia',
  nutricao: 'Nutrição',
  outro: 'Outro',
}

export interface ConversationRow {
  loss_point: LossPoint | null
  loss_point_other?: string | null
  lead_question?: string | null
  clinic_answer?: string | null
  first_response_minutes?: number | null
}

export interface LossCount {
  point: LossPoint
  label: string
  count: number
  /** % das conversas com ponto de perda marcado. */
  pct: number
  top: boolean
}

/** Contagem e % por ponto de perda, do maior para o menor (empate: ordem da
 * lista fixa), com os 5 maiores marcados. Só pontos com pelo menos 1. */
export function lossSummary(rows: ConversationRow[]): LossCount[] {
  const counts = new Map<LossPoint, number>()
  for (const r of rows) if (r.loss_point) counts.set(r.loss_point, (counts.get(r.loss_point) ?? 0) + 1)
  const total = [...counts.values()].reduce((a, b) => a + b, 0)
  return LOSS_POINTS.filter((p) => counts.has(p))
    .map((p) => ({ point: p, label: LOSS_POINT_LABEL[p], count: counts.get(p)!, pct: total ? (counts.get(p)! / total) * 100 : 0, top: false }))
    .sort((a, b) => b.count - a.count || LOSS_POINTS.indexOf(a.point) - LOSS_POINTS.indexOf(b.point))
    .map((c, i) => ({ ...c, top: i < 5 }))
}

/** Média do tempo da 1ª resposta das conversas em que foi preenchido. */
export function avgFirstResponse(rows: ConversationRow[]): number | null {
  const v = rows.map((r) => r.first_response_minutes).filter((x): x is number => x != null && !Number.isNaN(Number(x))).map(Number)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

/** Texto pronto para pedir os prints ao cliente (Parte 1). */
export function requestPrintsMessage(clientName: string): string {
  return `${clientName}, para a revisão do roteiro de atendimento que faz parte do seu plano, preciso ver como as conversas estão acontecendo. Pode me mandar até sexta prints de 20 a 30 conversas de leads deste mês, de preferência as marcadas como Perdido ou que pararam de responder, e algumas que viraram Venda? Cubra o nome e o número antes de mandar.`
}

// ------------------------------------------------ dados pessoais
const EMAIL_RE = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g
// Telefones brasileiros: (11) 91234-5678, 11912345678, +55 11 9 1234 5678…
const PHONE_RE = /(\+?55[\s.-]?)?\(?\d{2}\)?[\s.-]?9?[\s.-]?\d{4}[\s.-]?\d{4}/g

/** Tira e-mails e telefones de um texto digitado (defesa extra: o gestor já
 * não deve digitar dados pessoais). */
export function stripPersonalData(text: string | null | undefined): string {
  return (text ?? '').replace(EMAIL_RE, '[e-mail removido]').replace(PHONE_RE, '[telefone removido]').trim()
}

// ------------------------------------------------ entrada da IA
export interface ResponsesInput {
  clinicName: string
  segment: Segment | null
  allowPriceTalk: boolean
  rows: ConversationRow[]
  metrics: Pick<Metrics, 'leads' | 'scheduled' | 'sales' | 'leadToScheduled' | 'leadToSale'> | null
  currentQuickReplies: string | null
}

/** Texto que a C.A.S.S.I.E. recebe: resumo do ciclo, objeções dos 5 maiores
 * pontos, segmento, nome da clínica e as respostas rápidas atuais. Só
 * texto; e-mails e telefones removidos. */
export function buildResponsesPayload(i: ResponsesInput): string {
  const summary = lossSummary(i.rows)
  const top = summary.filter((s) => s.top)
  const pct = (v: number | null) => (v == null ? '—' : `${v.toFixed(0)}%`)
  const lines = [
    `Clínica: ${stripPersonalData(i.clinicName)}`,
    `Segmento: ${i.segment ? SEGMENT_LABEL[i.segment] : 'não informado'}`,
    `Pode citar preço, desconto ou "grátis": ${i.allowPriceTalk ? 'sim' : 'não'}`,
    `Conversas analisadas: ${i.rows.length}`,
  ]
  if (i.metrics) {
    lines.push(`Funil do mês: ${i.metrics.leads} leads, ${i.metrics.scheduled} agendados, ${i.metrics.sales ?? '—'} vendas; lead → agendamento ${pct(i.metrics.leadToScheduled)}; lead → venda ${pct(i.metrics.leadToSale)}`)
  }
  const avg = avgFirstResponse(i.rows)
  if (avg != null) lines.push(`Tempo médio da 1ª resposta: ${Math.round(avg)} min`)
  lines.push('\n## Pontos de perda (todos)')
  for (const s of summary) lines.push(`- ${s.label} (${s.point}): ${s.count} (${s.pct.toFixed(0)}%)${s.top ? ' — TOP 5' : ''}`)
  lines.push('\n## Perguntas e objeções dos 5 maiores pontos')
  for (const s of top) {
    lines.push(`### ${s.label} (${s.point})`)
    const examples = i.rows.filter((r) => r.loss_point === s.point)
    for (const r of examples.slice(0, 8)) {
      const q = stripPersonalData(r.lead_question)
      const a = stripPersonalData(r.clinic_answer)
      const other = r.loss_point === 'outro' ? stripPersonalData(r.loss_point_other) : ''
      if (q || a || other) lines.push(`- ${other ? `[${other}] ` : ''}lead: "${q || '—'}" · clínica respondeu: "${a || '—'}"`)
    }
  }
  const replies = stripPersonalData(i.currentQuickReplies)
  lines.push('\n## Respostas rápidas atuais do cliente', replies || 'não informadas')
  return lines.join('\n')
}

export interface GeneratedResponse {
  loss_point: LossPoint
  shortcut: string
  message: string
  why: string
  process_recommendation: string | null
}

/** Normaliza a resposta da IA (JSON) — só pontos válidos, atalho com "/". */
export function parseGeneratedResponses(raw: unknown): GeneratedResponse[] {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const list = Array.isArray(o.responses) ? o.responses : Array.isArray(o.respostas) ? o.respostas : []
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  return list
    .map((x) => {
      const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
      const point = str(r.loss_point ?? r.ponto) as LossPoint
      const shortcut = str(r.shortcut ?? r.atalho).replace(/\s+/g, '').toLowerCase()
      return {
        loss_point: point,
        shortcut: shortcut ? (shortcut.startsWith('/') ? shortcut : `/${shortcut}`) : '',
        message: str(r.message ?? r.texto),
        why: str(r.why ?? r.porque),
        process_recommendation: str(r.process_recommendation ?? r.processo) || null,
      }
    })
    .filter((r) => (LOSS_POINTS as readonly string[]).includes(r.loss_point) && r.message && r.shortcut)
}

// ------------------------------------------------ Roteiro v2 e resultado
/** Meta sugerida: lead → agendamento atual + 10 p.p. */
export function suggestedGoal(leadToScheduled: number | null): string {
  if (leadToScheduled == null) return 'Aumentar a taxa lead → agendamento no próximo mês.'
  const cur = Math.round(leadToScheduled)
  return `Lead → agendamento de ${cur}% para ${Math.min(100, cur + 10)}%.`
}

/** "O que vimos" do Roteiro v2: frase de abertura + 1 item por motivo. */
export function whatWeSaw(top: LossCount[], totalConversations: number): { intro: string; items: string[] } {
  const conv = (n: number) => `${n} conversa${n === 1 ? '' : 's'}`
  return {
    intro: `Nas ${conv(totalConversations)} analisadas, estes foram os motivos mais comuns para o lead não avançar:`,
    items: top.map((t) => `${t.label} — ${conv(t.count)} (${t.pct.toFixed(0)}%)`),
  }
}

/** Roteiro v2 só com pelo menos 1 resposta aprovada. */
export const canGenerateRoteiro = (responses: Array<{ status: string }>) => responses.some((r) => r.status === 'aprovada')

/** Mensagem curta para o gestor mandar ao cliente junto do Roteiro v2. */
export function clientScriptMessage(clientName: string, approved: Array<{ shortcut: string }>): string {
  const list = approved.map((r) => r.shortcut).join(', ')
  return `${clientName}, o seu Roteiro de atendimento v2 está pronto e já está na aba Arquivos do app. Ele mostra onde as conversas estavam parando e as respostas novas para cada caso. Cadastre estas respostas rápidas no WhatsApp Business (Ferramentas → Respostas rápidas): ${list}. No mês que vem eu comparo a taxa de lead → agendamento para ver o resultado.`
}

/** Texto da seção na Análise do Gestor. */
export function scriptAnalysisText(top: LossCount[], approved: Array<{ shortcut: string }>, goal: string | null): string {
  return [
    `Roteiro de atendimento v2 publicado (em Arquivos).`,
    `Onde as conversas paravam: ${top.map((t) => `${t.label} (${t.count})`).join(', ')}.`,
    `Respostas novas: ${approved.map((r) => r.shortcut).join(', ')}.`,
    goal ? `Meta para o próximo mês: ${goal}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export interface BeforeAfterRow {
  label: string
  before: number | null
  after: number | null
  unit: '%' | 'min'
  /** true quando subir é bom. */
  higherIsBetter: boolean
}

export function beforeAfter(
  before: Pick<Metrics, 'leadToScheduled' | 'scheduledToSale' | 'leadToSale'>,
  after: Pick<Metrics, 'leadToScheduled' | 'scheduledToSale' | 'leadToSale'> | null,
  firstResponse: { before: number | null; after: number | null },
): BeforeAfterRow[] {
  const rows: BeforeAfterRow[] = [
    { label: 'Lead → agendamento', before: before.leadToScheduled, after: after?.leadToScheduled ?? null, unit: '%', higherIsBetter: true },
    { label: 'Agendamento → venda', before: before.scheduledToSale, after: after?.scheduledToSale ?? null, unit: '%', higherIsBetter: true },
    { label: 'Lead → venda', before: before.leadToSale, after: after?.leadToSale ?? null, unit: '%', higherIsBetter: true },
  ]
  if (firstResponse.before != null || firstResponse.after != null) {
    rows.push({ label: 'Tempo médio da 1ª resposta', before: firstResponse.before, after: firstResponse.after, unit: 'min', higherIsBetter: false })
  }
  return rows
}
