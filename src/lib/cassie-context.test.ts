import { describe, expect, it } from 'vitest'
import {
  buildAnalystBlock,
  buildFunnelBlock,
  detectRisks,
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
    expect(k.cpa).toBe(40)
    expect(k.costPerLead).toBe(20)
    expect(k.revenue).toBe(5000)
    expect(k.roas).toBe(5)
  })

  it('sem vendas informadas, receita e ROAS ficam nulos', () => {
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
      monthKpis({ month: '2026-12-01', spend: 300, sales: null, impressions: 6000, clicks: 120, conversions: 6, leads: 15, average_ticket: 500 }),
      monthKpis({ month: '2026-11-01', spend: 3000, sales: 12, ...base }),
    ]
    const block = buildAnalystBlock(months, [{ title: 'CPA abaixo de R$45', metric_type: 'cpa', target_value: 45, current_value: 50, status: 'at_risk', target_date: null }], '2026-12-03')
    expect(block).toContain('parcial: 3 de 31 dias')
    expect(block).toContain('Investimento | R$ 300,00 | R$ 3.100,00 | R$ 3.000,00 | +3,3%')
    expect(block).toContain('CPA | R$ 50,00')
    expect(block).toContain('R$ 45,00 ("CPA abaixo de R$45") | 90%')
    expect(block).toContain('novembro de 2026 | R$ 3.000,00')
    expect(block).toContain('Vendas do mês atual ainda não informadas')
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
  last7: { spend: 0, conversions: 0 },
  cpaGoal: null,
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
    expect(detectRisks({ ...emptyAudit(today), campaignDays: days('Saudável', today, () => ({})), last7: { spend: 700, conversions: 14 }, cpaGoal: 60 })).toEqual([])
  })

  it('encontra os 8 problemas plantados, ordenados por gravidade', () => {
    const risks = detectRisks({
      ...emptyAudit(today),
      plan: 'validacao',
      last7: { spend: 1400, conversions: 20 }, // CPA 70 vs meta 50 = +40%
      cpaGoal: 50,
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
    expect(titles).toContain('CPA acima da meta')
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
