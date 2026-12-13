import { describe, expect, it } from 'vitest'
import {
  avgFirstResponse,
  beforeAfter,
  buildResponsesPayload,
  canGenerateRoteiro,
  lossSummary,
  nextManualStatus,
  previousManualStatus,
  parseGeneratedResponses,
  requestPrintsMessage,
  stripPersonalData,
  suggestedGoal,
  type ConversationRow,
} from '../../supabase/functions/_shared/service-review.ts'

const rows = (spec: Record<string, number>): ConversationRow[] =>
  Object.entries(spec).flatMap(([p, n]) => Array.from({ length: n }, () => ({ loss_point: p as ConversationRow['loss_point'] })))

describe('Revisão de atendimento — resumo do ciclo', () => {
  it('contagem, %, ordem e top 5', () => {
    const s = lossSummary([...rows({ so_preco: 6, sem_resposta: 4, preco_alto: 4, faltou: 2, sumiu_meio: 2, outro: 1, horario_distancia: 1 }), { loss_point: null }])
    expect(s.map((x) => [x.point, x.count])).toEqual([
      ['so_preco', 6],
      ['sem_resposta', 4],
      ['preco_alto', 4],
      ['faltou', 2],
      ['sumiu_meio', 2],
      ['horario_distancia', 1],
      ['outro', 1],
    ])
    expect(s.filter((x) => x.top).map((x) => x.point)).toEqual(['so_preco', 'sem_resposta', 'preco_alto', 'faltou', 'sumiu_meio'])
    expect(s[0].pct).toBe(30)
    expect(s.reduce((a, x) => a + x.pct, 0)).toBeCloseTo(100, 6)
    expect(lossSummary([])).toEqual([])
  })

  it('tempo médio da 1ª resposta só das preenchidas', () => {
    expect(avgFirstResponse([{ loss_point: null, first_response_minutes: 10 }, { loss_point: null, first_response_minutes: 30 }, { loss_point: null }])).toBe(20)
    expect(avgFirstResponse([{ loss_point: null }])).toBeNull()
  })

  it('status: avanço manual só até "respostas em revisão"', () => {
    expect(nextManualStatus('coletando')).toBe('classificando')
    expect(nextManualStatus('classificando')).toBe('respostas_em_revisao')
    expect(nextManualStatus('respostas_em_revisao')).toBeNull()
    expect(nextManualStatus('roteiro_publicado')).toBeNull()
    expect(previousManualStatus('classificando')).toBe('coletando')
    expect(previousManualStatus('respostas_em_revisao')).toBe('classificando')
    expect(previousManualStatus('coletando')).toBeNull()
    expect(previousManualStatus('roteiro_publicado')).toBeNull()
  })

  it('texto pedindo os prints usa o nome do cliente', () => {
    expect(requestPrintsMessage('Clínica X')).toMatch(/^Clínica X, para a revisão do roteiro/)
    expect(requestPrintsMessage('Clínica X')).toContain('Cubra o nome e o número')
  })
})

describe('Revisão de atendimento — dados pessoais fora da IA', () => {
  it('remove telefones e e-mails', () => {
    expect(stripPersonalData('me liga (11) 91234-5678 ou 11912345678, +55 21 9 8765 4321, ana@x.com.br')).toBe(
      'me liga [telefone removido] ou [telefone removido], [telefone removido], [e-mail removido]',
    )
  })

  it('payload: só texto (sem imagem), sem e-mail nem telefone; não existe campo de nome', () => {
    const payload = buildResponsesPayload({
      clinicName: 'Clínica Sorriso',
      segment: 'odontologia',
      allowPriceTalk: false,
      rows: [
        { loss_point: 'so_preco', lead_question: 'Quanto custa? meu zap é 11 98888-7777', clinic_answer: 'Depende da avaliação' },
        { loss_point: 'sem_resposta', lead_question: 'Oi, tem horário? maria@gmail.com', clinic_answer: '' },
      ],
      metrics: { leads: 30, scheduled: 9, sales: 3, leadToScheduled: 30, leadToSale: 10 },
      currentQuickReplies: '/oi Olá! Tel 1133334444',
    })
    expect(payload).toContain('Clínica: Clínica Sorriso')
    expect(payload).toContain('Nicho: Odontologia')
    expect(payload).toContain('lead → agendamento 30%')
    expect(payload).toContain('Só queria preço (so_preco): 1 (50%) — TOP 5')
    expect(payload).not.toMatch(/98888|7777|maria@|1133334444|storage|\.png|\.jpe?g|data:image|https?:/i)
  })

  it('lê a resposta da IA e descarta itens inválidos', () => {
    const r = parseGeneratedResponses({
      responses: [
        { loss_point: 'so_preco', shortcut: 'preco', message: 'Oi!', why: 'acolhe', process_recommendation: '' },
        { loss_point: 'inventado', shortcut: '/x', message: 'x' },
        { loss_point: 'sem_resposta', shortcut: '/turno', message: '' },
      ],
    })
    expect(r).toEqual([{ loss_point: 'so_preco', shortcut: '/preco', message: 'Oi!', why: 'acolhe', process_recommendation: null }])
  })
})

describe('Revisão de atendimento — Roteiro v2 e resultado', () => {
  it('Roteiro v2 só com resposta aprovada', () => {
    expect(canGenerateRoteiro([{ status: 'rascunho' }, { status: 'descartada' }])).toBe(false)
    expect(canGenerateRoteiro([{ status: 'rascunho' }, { status: 'aprovada' }])).toBe(true)
  })

  it('meta sugerida = taxa atual + 10 p.p.', () => {
    expect(suggestedGoal(29.6)).toBe('Lead → agendamento de 30% para 40%.')
    expect(suggestedGoal(95)).toBe('Lead → agendamento de 95% para 100%.')
  })

  it('antes × depois', () => {
    const t = beforeAfter(
      { leadToScheduled: 30, scheduledToSale: 33, leadToSale: 10 },
      { leadToScheduled: 40, scheduledToSale: 35, leadToSale: 14 },
      { before: 25, after: null },
    )
    expect(t.map((r) => [r.label, r.before, r.after])).toEqual([
      ['Lead → agendamento', 30, 40],
      ['Agendamento → venda', 33, 35],
      ['Lead → venda', 10, 14],
      ['Tempo médio da 1ª resposta', 25, null],
    ])
    expect(beforeAfter({ leadToScheduled: 1, scheduledToSale: 1, leadToSale: 1 }, null, { before: null, after: null })).toHaveLength(3)
  })
})

describe('Revisão de atendimento — tarefas diárias', () => {
  it('medição: publicado → medindo no mês seguinte → encerrado quando ele fecha', async () => {
    const { automaticStatus, printsExpired } = await import('../../supabase/functions/_shared/service-review-jobs.ts')
    const c = { status: 'roteiro_publicado', measure_month: '2027-01-01' }
    expect(automaticStatus(c, '2026-12-28')).toBeNull()
    expect(automaticStatus(c, '2027-01-01')).toBe('medindo_resultado')
    expect(automaticStatus({ ...c, status: 'medindo_resultado' }, '2027-01-31')).toBeNull()
    expect(automaticStatus({ ...c, status: 'medindo_resultado' }, '2027-02-01')).toBe('encerrado')
    expect(automaticStatus(c, '2027-02-03')).toBe('encerrado')
    // prints: 90 dias depois de encerrar
    expect(printsExpired('2027-02-01T10:00:00Z', '2027-05-01')).toBe(false)
    expect(printsExpired('2027-02-01T10:00:00Z', '2027-05-02')).toBe(true)
    expect(printsExpired(null, '2030-01-01')).toBe(false)
  })
})
