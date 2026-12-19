import { describe, expect, it } from 'vitest'
import {
  buildAnalystBlock,
  buildFunnelBlock,
  detectRisks,
  healthRisks,
  goalAttainment,
  monthKpis,
  type AuditInput,
  type CampaignDay,
} from '../../supabase/functions/cassie/context.ts'

const base = { impressions: 20000, clicks: 400, conversions: 25, leads: 50, average_ticket: 500 }

describe('monthKpis (mesmas fórmulas do dashboard)', () => {
  it('calcula taxas, receita pelas vendas informadas e ROAS', () => {
    const k = monthKpis({ month: '2026-10-01', spend: 1000, sales: 10, ...base })
    expect(k.ctr).toBe(2)
    expect(k.cpc).toBe(2.5)
    expect(k.cpa).toBe(100) // custo por venda: 1000 ÷ 10 vendas
    expect(k.costPerConversion).toBe(40) // 1000 ÷ 25 conversões
    expect(k.costPerLead).toBe(20)
    expect(k.revenue).toBe(5000)
    expect(k.roas).toBe(5)
  })

  it('sem vendas, CPA, receita e ROAS ficam nulos', () => {
    const k = monthKpis({ month: '2026-10-01', spend: 1000, sales: null, ...base })
    expect(k.revenue).toBeNull()
    expect(k.roas).toBeNull()
  })
})

describe('goalAttainment', () => {
  it('menor é melhor em CPA/CPC/CPM', () => {
    expect(goalAttainment('cpa', 50, 40)).toBe(80)
    expect(goalAttainment('leads', 30, 40)).toBe(75)
  })
})

describe('buildAnalystBlock', () => {
  it('traz projeção do mês parcial, mês anterior e meta, já calculados', () => {
    const months = [
      monthKpis({ month: '2026-12-01', spend: 1000, sales: 20, impressions: 6000, clicks: 120, conversions: 20, leads: 15, average_ticket: 500 }, '2026-12-10'),
      monthKpis({ month: '2026-11-01', spend: 3000, sales: 12, ...base }, '2026-12-10'),
    ]
    const block = buildAnalystBlock(months, [{ title: 'CPA abaixo de R$45', metric_type: 'cpa', target_value: 45, current_value: 50, status: 'at_risk', target_date: null }], '2026-12-10')
    expect(block).toContain('parcial: 10 de 31 dias')
    expect(block).toContain('Investimento | R$ 1.000,00 | R$ 3.100,00 | R$ 3.000,00 | +3,3%')
    expect(block).toContain('CPA (custo por venda) | R$ 50,00')
    expect(block).toContain('R$ 45,00 ("CPA abaixo de R$45") | 90%')
    expect(block).toContain('novembro de 2026 | R$ 3.000,00')
    expect(block).toContain('Receita = ESTIMADA')
  })

  it('nos primeiros dias do mês não projeta nem compara volumes', () => {
    const months = [
      monthKpis({ month: '2026-12-01', spend: 7000, sales: null, impressions: 6000, clicks: 120, conversions: 20, leads: 15, average_ticket: 500 }, '2026-12-01'),
      monthKpis({ month: '2026-11-01', spend: 18000, sales: 12, ...base }, '2026-12-01'),
    ]
    const block = buildAnalystBlock(months, [], '2026-12-01')
    expect(block).toContain('Investimento | R$ 7.000,00 | — | R$ 18.000,00 | s/ base')
    expect(block).toContain('só a partir do 7º dia')
  })

  it('coluna de variação diz "projeção vs." e meses sem dado não entram; ROAS com 1 casa', () => {
    const zero = { impressions: 0, clicks: 0, conversions: 0, leads: 0, average_ticket: 500 }
    const months = [
      monthKpis({ month: '2026-12-01', spend: 1000, sales: 20, impressions: 6000, clicks: 120, conversions: 20, leads: 15, average_ticket: 500 }, '2026-12-10'),
      monthKpis({ month: '2026-11-01', spend: 3000, sales: 12, ...base }, '2026-12-10'),
      monthKpis({ month: '2026-10-01', spend: 0, sales: null, ...zero }, '2026-12-10'),
      monthKpis({ month: '2026-09-01', spend: 0, sales: null, ...zero }, '2026-12-10'),
    ]
    const block = buildAnalystBlock(months, [], '2026-12-10')
    expect(block).toContain('projeção vs. novembro de 2026')
    expect(block).toContain('Acompanhamento iniciado em novembro de 2026')
    expect(block).not.toContain('outubro de 2026 |')
    expect(block).not.toContain('setembro de 2026')
    expect(block).toMatch(/\| 2,0x \|/) // 6000 ÷ 3000: 1 casa, igual ao painel
  })
})

describe('buildFunnelBlock', () => {
  it('etapas acumuladas das etiquetas e taxas de cada etapa', () => {
    const k = monthKpis({ month: '2026-11-01', spend: 1000, sales: 5, ...base })
    const block = buildFunnelBlock(k, { novo: 20, qualificado: 10, agendado: 5, venda: 5, perdido: 10 })
    expect(block).toContain('Qualificados | 20 | lead → qualificado: 40,00%')
    expect(block).toContain('Agendados | 10 | qualificado → agendado: 50,00%')
    expect(block).toContain('Vendas | 5 | lead → venda: 10,00%')
    expect(block).toContain('Agendado → venda: 50,00%')
  })

  it('e-commerce: funil impressão → clique → compra, sem etapa de lead', () => {
    const k = monthKpis({ month: '2026-11-01', spend: 1000, sales: 20, ...base, leads: 0 })
    const block = buildFunnelBlock(k, null, 'vendas')
    expect(block).toContain('Compras (conversões das campanhas) | 25 | clique → compra: 6,25%')
    expect(block).not.toContain('Leads |')
    expect(block).not.toContain('etiquetas semanais registradas')
  })
})

function days(campaign: string, today: string, perDay: (age: number) => Partial<CampaignDay>): CampaignDay[] {
  return Array.from({ length: 21 }, (_, age) => {
    const d = new Date(Date.parse(`${today}T12:00:00Z`) - age * 86_400_000).toISOString().slice(0, 10)
    return { campaign, date: d, spend: 100, impressions: 1000, clicks: 20, conversions: 2, ...perDay(age) }
  })
}

const emptyAudit = (today: string): AuditInput => ({
  today,
  plan: 'escala',
  last7: { spend: 0, conversions: 0, leads: 0 },
  cplGoal: null,
  monthSpendToDate: 0,
  campaignDays: [],
  overdueClientTasks: [],
  overdueManagerTasks: [],
  staleNewLeads: 0,
  lastPublishedAnalysisAt: `${today}T10:00:00Z`,
  abTests: [],
  openAlerts: [],
  openIncidents: [],
})

describe('detectRisks', () => {
  const today = '2026-12-15'

  it('conta saudável: nenhum risco (sem falso alarme)', () => {
    expect(detectRisks({ ...emptyAudit(today), campaignDays: days('Saudável', today, () => ({})), last7: { spend: 700, conversions: 14, leads: 14 }, cplGoal: 60 })).toEqual([])
  })

  it('encontra os 8 problemas plantados, ordenados por gravidade', () => {
    const risks = detectRisks({
      ...emptyAudit(today),
      plan: 'validacao',
      last7: { spend: 1400, conversions: 20, leads: 20 }, // custo por lead 70 vs meta 50 = +40%
      cplGoal: 50,
      monthSpendToDate: 12000, // 15 dias → projeta 24.800 > 15.000
      campaignDays: [
        ...days('Pixel quebrado', today, (age) => ({ conversions: age <= 2 ? 0 : 3 })),
        ...days('Cansada', today, (age) => ({ clicks: age <= 6 ? 10 : age <= 13 ? 15 : 22 })),
      ],
      overdueClientTasks: [{ title: 'Enviar logo', due_date: '2026-12-01' }],
      staleNewLeads: 15,
      lastPublishedAnalysisAt: '2026-10-20T10:00:00Z',
      abTests: [{ title: 'Teste criativo', testType: 'anuncio', startedOn: '2026-10-20', minSpend: null, variants: [] }],
    })
    const titles = risks.map((r) => r.title).join(' | ')
    expect(titles).toContain('Custo por lead acima da meta')
    expect(titles).toContain('Conversões zeradas há 3 dias em "Pixel quebrado"')
    expect(titles).toContain('Sinal de fadiga em "Cansada"')
    expect(titles).toContain('Tarefas do cliente atrasadas')
    expect(titles).toContain('Verba do mês projeta passar do limite')
    expect(titles).toContain('Leads parados em "Novo"')
    expect(titles).toContain('Análise do Gestor do período não publicada')
    expect(titles).toContain('Teste A/B sem decisão')
    expect(risks).toHaveLength(8)
    expect(risks[0].severity).toBe('alta')
    expect(risks.at(-1)!.severity).not.toBe('alta')
  })

  it('verba: 1 dia forte no começo do mês não vira alarme (ritmo dos últimos 7 dias)', () => {
    const risks = detectRisks({ ...emptyAudit('2026-12-01'), plan: 'dominacao', monthSpendToDate: 7000, last7: { spend: 14000, conversions: 300, leads: 300 } })
    expect(risks.map((r) => r.title)).not.toContain('Verba do mês projeta passar do limite do plano')
  })

  it('dado da campanha terminando ontem (sync real) ainda detecta pixel e fadiga', () => {
    const yesterday = '2026-12-14'
    const risks = detectRisks({
      ...emptyAudit(today),
      campaignDays: [
        ...days('Pixel quebrado', yesterday, (age) => ({ conversions: age <= 2 ? 0 : 3 })),
        ...days('Cansada', yesterday, (age) => ({ clicks: age <= 6 ? 10 : age <= 13 ? 15 : 22 })),
      ],
    })
    expect(risks.map((r) => r.title)).toEqual(
      expect.arrayContaining([expect.stringContaining('Pixel quebrado'), expect.stringContaining('Cansada')]),
    )
  })
})

describe('healthRisks (riscos altos que entram no Health Score)', () => {
  it('só os de gravidade alta com pilar: verba → financeiro', () => {
    const risks = [
      { severity: 'alta' as const, title: 'Verba do mês projeta passar do limite do plano', evidence: '', action: '', pillar: 'financeiro' as const },
      { severity: 'média' as const, title: 'Tarefas do cliente atrasadas', evidence: '', action: '', pillar: 'entrega' as const },
      { severity: 'alta' as const, title: 'Incidentes em aberto', evidence: '', action: '' },
    ]
    expect(healthRisks(risks)).toEqual([{ title: 'Verba do mês projeta passar do limite do plano', pillar: 'financeiro' }])
  })
})
