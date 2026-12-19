import { describe, expect, it } from 'vitest'
import {
  agencyFeeFor,
  monthlyFeeFor,
  computeMetrics,
  dailySeries,
  goalAttainment,
  labelWeekMonth,
  labelsForMonth,
  goalCurrentValue,
  monthPeriod,
  goalAutoStatus,
  nextFeeDueDate,
  periodLabel,
  projectMonth,
  projectedMonthSpend,
  revenueFrom,
  sumCampaigns,
  todayIso,
  type CampaignTotals,
  type DailyAdRow,
  type Metrics,
  type MetricInputs,
} from '../../supabase/functions/_shared/metrics.ts'

// ------------------------------------------------------------ conjunto de ouro
// 3 dias · R$ 100/dia · 1.000 impressões · 20 cliques · 1 conversão · 2 leads
// por dia · 1 venda informada · ticket R$ 1.500 · plano Validação (R$ 1.200).
const goldenDays: DailyAdRow[] = ['2026-11-01', '2026-11-02', '2026-11-03'].map((date) => ({
  date,
  channel: 'meta_ads',
  spend: 100,
  impressions: 1000,
  clicks: 20,
  conversions: 1,
}))
const goldenCampaign: CampaignTotals = {
  channel: 'meta_ads',
  campaignId: 'c1',
  spend: 300,
  impressions: 3000,
  clicks: 60,
  conversions: 3,
  conversionValue: 0,
}
const nov = monthPeriod('2026-11-15', '2026-12-04')
const golden = (over: Partial<MetricInputs> = {}): Metrics =>
  computeMetrics({
    ads: sumCampaigns([goldenCampaign]),
    leads: 6,
    saleLeads: 0,
    reportedSales: 1,
    averageTicket: 1500,
    plan: 'validacao',
    contractStart: '2026-10-10',
    period: nov,
    ...over,
  })

describe('conjunto de ouro (conferível na mão)', () => {
  const m = golden()
  it('volumes', () => {
    expect(m.spend).toBe(300)
    expect(m.impressions).toBe(3000)
    expect(m.clicks).toBe(60)
    expect(m.conversions).toBe(3)
    expect(m.leads).toBe(6)
    expect(m.sales).toBe(1)
    expect(m.salesSource).toBe('informadas')
  })
  it('taxas e custos', () => {
    expect(m.ctr).toBe(2) // 60 ÷ 3.000
    expect(m.cpc).toBe(5) // 300 ÷ 60
    expect(m.cpm).toBe(100) // 300 ÷ 3.000 × 1.000
    expect(m.conversionRate).toBe(5) // 3 ÷ 60
    expect(m.costPerLead).toBe(50) // 300 ÷ 6
    expect(m.cpa).toBe(300) // 300 ÷ 1 venda
    expect(m.costPerConversion).toBe(100) // 300 ÷ 3
    expect(m.leadToSale).toBeCloseTo(16.6667, 3) // 1 ÷ 6
  })
  it('financeiro', () => {
    expect(m.revenue).toBe(1500)
    expect(m.revenueEstimated).toBe(true)
    expect(m.roas).toBe(5)
    expect(m.agencyFee).toBe(1200)
    expect(m.totalCost).toBe(1500)
    expect(m.estimatedResult).toBe(0)
  })
  it('série diária soma igual ao total do período', () => {
    const series = dailySeries(goldenDays)
    expect(series).toHaveLength(3)
    expect(series[0].ctr).toBe(2)
    expect(series.reduce((s, d) => s + d.spend, 0)).toBe(m.spend)
    expect(series.reduce((s, d) => s + d.clicks, 0)).toBe(m.clicks)
  })
})

// ------------------------------------------------------------ propriedades
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

describe('regras que valem para qualquer dado', () => {
  const rand = rng(42)
  for (let run = 0; run < 200; run++) {
    const campaigns: CampaignTotals[] = Array.from({ length: 1 + Math.floor(rand() * 5) }, (_, i) => ({
      channel: rand() < 0.5 ? 'meta_ads' : 'google_ads',
      campaignId: `c${i}`,
      spend: rand() < 0.1 ? 0 : Math.round(rand() * 500000) / 100,
      impressions: Math.floor(rand() * 50000),
      clicks: Math.floor(rand() * 2000),
      conversions: Math.floor(rand() * 80),
      conversionValue: rand() < 0.5 ? 0 : Math.round(rand() * 900000) / 100,
    }))
    const m = computeMetrics({
      ads: sumCampaigns(campaigns),
      leads: Math.floor(rand() * 100),
      saleLeads: Math.floor(rand() * 10),
      reportedSales: rand() < 0.5 ? null : Math.floor(rand() * 20),
      averageTicket: rand() < 0.2 ? null : Math.round(rand() * 300000) / 100,
      plan: ['validacao', 'escala', 'dominacao', null][Math.floor(rand() * 4)],
      contractStart: '2026-01-01',
      period: nov,
    })
    const total = sumCampaigns(campaigns)
    const meta = sumCampaigns(campaigns, 'meta_ads')
    const google = sumCampaigns(campaigns, 'google_ads')

    it(`rodada ${run}`, () => {
      // nenhum NaN/Infinity
      for (const [key, value] of Object.entries(m)) {
        if (typeof value === 'number') expect(Number.isFinite(value), key).toBe(true)
      }
      // CTR = cliques ÷ impressões
      if (m.impressions > 0) expect(m.ctr).toBeCloseTo((m.clicks / m.impressions) * 100, 10)
      else expect(m.ctr).toBeNull()
      // Meta + Google = total
      expect(meta.spend + google.spend).toBeCloseTo(total.spend, 6)
      expect(meta.clicks + google.clicks).toBe(total.clicks)
      expect(meta.conversions + google.conversions).toBe(total.conversions)
      // CPA × vendas = investimento
      if (m.cpa != null) expect(m.cpa * (m.sales as number)).toBeCloseTo(m.spend, 6)
      // ROAS × investimento = receita
      if (m.roas != null) expect(m.roas * m.spend).toBeCloseTo(m.revenue as number, 6)
      // divisão por zero = null
      if (m.spend === 0) expect(m.roas).toBeNull()
      if (m.leads === 0) expect(m.costPerLead).toBeNull()
    })
  }

  it('soma dos dias = total do mês', () => {
    const rand2 = rng(7)
    const rows: DailyAdRow[] = []
    for (let d = 1; d <= 30; d++) {
      for (const channel of ['meta_ads', 'google_ads']) {
        rows.push({
          date: `2026-11-${String(d).padStart(2, '0')}`,
          channel,
          spend: Math.round(rand2() * 30000) / 100,
          impressions: Math.floor(rand2() * 5000),
          clicks: Math.floor(rand2() * 200),
          conversions: Math.floor(rand2() * 10),
        })
      }
    }
    const series = dailySeries(rows)
    expect(series).toHaveLength(30)
    expect(series.reduce((s, d) => s + d.spend, 0)).toBeCloseTo(rows.reduce((s, r) => s + r.spend, 0), 6)
    expect(series.reduce((s, d) => s + d.conversions, 0)).toBe(rows.reduce((s, r) => s + r.conversions, 0))
  })
})

// ------------------------------------------------------------ regressões ("O problema", 01/12/2026)
describe('regressões da Clínica Sorriso (demo) em 01/12/2026', () => {
  const dec1 = monthPeriod('2026-12-01', '2026-12-01')
  const dayOne = (over: Partial<MetricInputs> = {}) =>
    computeMetrics({
      ads: sumCampaigns([{ ...goldenCampaign, spend: 137.78, conversions: 6, impressions: 3000, clicks: 60 }]),
      leads: 7,
      saleLeads: 1,
      reportedSales: 1,
      averageTicket: 2000,
      plan: 'dominacao',
      contractStart: '2026-09-01',
      period: dec1,
      ...over,
    })

  it('investimento do card e do resumo financeiro são o mesmo número (mesmo período)', () => {
    // Antes: card = últimos 30 dias (R$ 3.172,29), resumo = mês (R$ 137,78).
    const m = dayOne()
    expect(m.spend).toBe(137.78)
    expect(m.period.start).toBe('2026-12-01')
    expect(m.period.end).toBe('2026-12-01')
  })

  it('ROAS usa receita e investimento do mesmo período', () => {
    const m = dayOne()
    expect(m.roas).toBeCloseTo(2000 / 137.78, 10)
    expect(m.roas! * m.spend).toBeCloseTo(m.revenue!, 6)
  })

  it('CPA é custo por venda; custo por conversão é outra métrica', () => {
    // Antes: 3 telas chamavam de "CPA" o custo por conversão, cada uma com uma fonte.
    const m = dayOne()
    expect(m.cpa).toBe(137.78) // 1 venda
    expect(m.costPerConversion).toBeCloseTo(137.78 / 6, 10)
  })

  it('conversões são as das plataformas, no período do mês', () => {
    expect(dayOne().conversions).toBe(6)
  })

  it('meta de leads usa os leads do app, não as conversões', () => {
    // Antes: meta "leads" = conversões das campanhas vinculadas (5) × leads reais (7).
    const m = dayOne()
    expect(goalCurrentValue('leads', m, { labels: null, markedQualifiedLeads: 0 })).toBe(7)
  })

  it('vendas = "Vendas do mês"; a etiqueta Venda não entra', () => {
    const m = dayOne()
    expect(m.sales).toBe(1)
    expect(m.salesSource).toBe('informadas')
    expect(goalCurrentValue('vendas', m, { labels: { novo: 3, qualificado: 0, agendado: 0, venda: 0, perdido: 0 }, markedQualifiedLeads: 0 })).toBe(1)
  })

  it('mensalidade vem do plano (Dominação = R$ 3.500), não de campo vazio', () => {
    expect(dayOne().agencyFee).toBe(3500)
  })

  it('sem projeção do mês com 1 dia de dados (antes: 31 vendas projetadas = R$ 62.000)', () => {
    const m = dayOne()
    expect(projectMonth(m.revenue, m.period)).toBeNull()
    expect(projectMonth(m.sales, m.period)).toBeNull()
  })
})

// ------------------------------------------------------------ casos de borda
describe('casos de borda', () => {
  it('1 dia de dados no mês: período parcial e rotulado', () => {
    const p = monthPeriod('2026-12-01', '2026-12-01')
    expect(p.partial).toBe(true)
    expect(p.daysElapsed).toBe(1)
    expect(periodLabel(p)).toBe('dezembro de 2026, parcial: 1 a 1/12')
    expect(periodLabel(monthPeriod('2026-11-20', '2026-12-04'))).toBe('novembro de 2026')
  })

  it('cliente sem vendas: CPA, receita e ROAS ficam "sem dado"', () => {
    const m = golden({ reportedSales: null, saleLeads: 0 })
    expect(m.sales).toBeNull()
    expect(m.cpa).toBeNull()
    expect(m.revenue).toBeNull()
    expect(m.roas).toBeNull()
    expect(m.estimatedResult).toBeNull()
  })

  it('sem "Vendas do mês", conta os leads marcados como Venda', () => {
    const m = golden({ reportedSales: null, saleLeads: 2 })
    expect(m.sales).toBe(2)
    expect(m.salesSource).toBe('leads')
  })

  it('só Google', () => {
    const rows: CampaignTotals[] = [{ ...goldenCampaign, channel: 'google_ads' }]
    expect(sumCampaigns(rows, 'meta_ads').spend).toBe(0)
    expect(sumCampaigns(rows, 'google_ads').spend).toBe(sumCampaigns(rows).spend)
  })

  it('investimento zero: nada dividido por zero', () => {
    const m = golden({ ads: sumCampaigns([{ ...goldenCampaign, spend: 0, impressions: 0, clicks: 0, conversions: 0 }]) })
    expect(m.ctr).toBeNull()
    expect(m.cpc).toBeNull()
    expect(m.cpm).toBeNull()
    expect(m.roas).toBeNull()
    expect(m.costPerLead).toBe(0) // R$ 0 ÷ 6 leads é zero de verdade, não divisão por zero
    expect(m.cpa).toBe(0)
  })

  it('virada de mês: dezembro e janeiro são períodos separados', () => {
    const dec = monthPeriod('2026-12-31', '2027-01-02')
    const jan = monthPeriod('2027-01-01', '2027-01-02')
    expect(dec).toMatchObject({ start: '2026-12-01', end: '2026-12-31', partial: false, daysElapsed: 31 })
    expect(jan).toMatchObject({ start: '2027-01-01', end: '2027-01-02', partial: true, daysElapsed: 2 })
  })

  it('receita das plataformas só quando todas as campanhas com gasto têm valor', () => {
    const withValue = { ...goldenCampaign, conversionValue: 900 }
    expect(revenueFrom(sumCampaigns([withValue]), 1, 1500)).toEqual({ revenue: 900, estimated: false })
    expect(revenueFrom(sumCampaigns([withValue, { ...goldenCampaign, campaignId: 'c2' }]), 1, 1500)).toEqual({ revenue: 1500, estimated: true })
  })

  it('projeção só a partir do 7º dia', () => {
    expect(projectMonth(600, monthPeriod('2026-12-06', '2026-12-06'))).toBeNull()
    expect(projectMonth(700, monthPeriod('2026-12-07', '2026-12-07'))).toBe(3100)
    expect(projectedMonthSpend(700, 700, monthPeriod('2026-12-07', '2026-12-07'))).toBe(700 + 100 * 24)
    expect(projectedMonthSpend(100, 700, monthPeriod('2026-12-01', '2026-12-01'))).toBeNull()
  })

  it('mensalidade: sem proporcional; nada antes do mês da contratação', () => {
    const dec = monthPeriod('2026-12-01', '2026-12-04')
    expect(agencyFeeFor('escala', '2026-12-04', dec)).toBe(2200)
    expect(agencyFeeFor('escala', '2027-01-10', dec)).toBeNull()
    expect(agencyFeeFor(null, '2026-01-01', dec)).toBeNull()
  })

  it('mensalidade negociada (condição de lançamento) vale no lugar do plano', () => {
    const dec = monthPeriod('2026-12-01', '2026-12-04')
    expect(agencyFeeFor('dominacao', '2026-08-04', dec, 1800)).toBe(1800)
    expect(agencyFeeFor('dominacao', '2026-08-04', dec, null)).toBe(3500)
    expect(agencyFeeFor('dominacao', '2027-01-10', dec, 1800)).toBeNull()
    expect(monthlyFeeFor('escala', 0)).toBe(2200)
    expect(monthlyFeeFor(null, 900)).toBe(900)
  })

  it('mês em andamento: mensalidade só entra no gasto a partir do vencimento (dia 20)', () => {
    const base = { ads: sumCampaigns([{ channel: 'meta_ads', campaignId: 'c', spend: 500, impressions: 1000, clicks: 20, conversions: 5, conversionValue: 0 }]), leads: 20, saleLeads: 1, reportedSales: null, averageTicket: 2000, plan: 'dominacao', contractStart: '2026-08-04' }
    const day6 = computeMetrics({ ...base, period: monthPeriod('2026-12-01', '2026-12-06') })
    expect(day6.agencyFee).toBe(3500)
    expect(day6.agencyFeePending).toBe(true)
    expect(day6.agencyFeeDue).toBe('2026-12-20')
    expect(day6.totalCost).toBe(500)
    expect(day6.estimatedResult).toBe(1500)
    const day20 = computeMetrics({ ...base, period: monthPeriod('2026-12-01', '2026-12-20') })
    expect(day20.agencyFeePending).toBe(false)
    expect(day20.totalCost).toBe(4000)
    const closed = computeMetrics({ ...base, period: monthPeriod('2026-11-01', '2026-12-06') })
    expect(closed.agencyFeePending).toBe(false)
    expect(closed.totalCost).toBe(4000)
    // Mês da contratação: vence no próprio dia da contratação.
    const firstMonth = computeMetrics({ ...base, contractStart: '2026-12-03', period: monthPeriod('2026-12-01', '2026-12-06') })
    expect(firstMonth.agencyFeeDue).toBe('2026-12-03')
    expect(firstMonth.agencyFeePending).toBe(false)
  })

  it('vencimentos: na contratação e depois todo dia 20', () => {
    expect(nextFeeDueDate('2026-12-04', '2026-12-04')).toBe('2026-12-04')
    expect(nextFeeDueDate('2026-12-04', '2026-12-05')).toBe('2027-01-20')
    expect(nextFeeDueDate('2026-12-04', '2027-01-21')).toBe('2027-02-20')
    expect(nextFeeDueDate('2026-11-25', '2026-12-04')).toBe('2026-12-20')
  })

  it('metas: custo menor é melhor', () => {
    expect(goalAttainment('cpa', 200, 160)).toBe(80)
    expect(goalAttainment('leads', 60, 120)).toBe(50)
  })

  it('hoje no fuso de Manaus', () => {
    // 03:30 UTC de 02/12 = 23:30 de 01/12 em Manaus (UTC−4).
    expect(todayIso(new Date('2026-12-02T03:30:00Z'))).toBe('2026-12-01')
  })
})

describe('etiquetas da semana', () => {
  it('semana que cruza dois meses conta no mês da sexta', () => {
    // seg 30/11 → sex 04/12: dezembro. seg 26/10 → sex 30/10: outubro.
    expect(labelWeekMonth('2026-11-30')).toBe('2026-12-01')
    expect(labelWeekMonth('2026-10-26')).toBe('2026-10-01')
    const weeks = [
      { week_start: '2026-11-23', novo: 5, qualificado: 2, agendado: 1, venda: 1, perdido: 0 },
      { week_start: '2026-11-30', novo: 4, qualificado: 1, agendado: 1, venda: 0, perdido: 1 },
    ]
    expect(labelsForMonth(weeks, '2026-11-01')).toEqual({ novo: 5, qualificado: 2, agendado: 1, venda: 1, perdido: 0 })
    expect(labelsForMonth(weeks, '2026-12-01')?.novo).toBe(4)
    expect(labelsForMonth(weeks, '2027-01-01')).toBeNull()
  })
})

describe('status automático das metas', () => {
  const dec18 = monthPeriod('2026-12-18', '2026-12-18') // 18 de 31 dias
  const nov = monthPeriod('2026-11-01', '2026-12-18') // fechado

  it('volume: pela projeção do fim do mês', () => {
    expect(goalAutoStatus('leads', 31, 120, dec18)).toBe('off_track') // projeta 53
    expect(goalAutoStatus('leads', 60, 120, dec18)).toBe('at_risk') // projeta 103
    expect(goalAutoStatus('leads', 70, 120, dec18)).toBe('on_track') // projeta 121
    expect(goalAutoStatus('vendas', 14, 14, nov)).toBe('on_track')
    expect(goalAutoStatus('vendas', 11, 14, nov)).toBe('off_track')
    expect(goalAutoStatus('faturamento', 46000, 95000, dec18)).toBe('at_risk')
  })

  it('custo: menor é melhor, tolerância de 15%', () => {
    expect(goalAutoStatus('cpa', 266.46, 230, dec18)).toBe('off_track')
    expect(goalAutoStatus('cpa', 250, 230, dec18)).toBe('at_risk')
    expect(goalAutoStatus('cpl', 25.79, 28, dec18)).toBe('on_track')
    expect(goalAutoStatus('cpl', 0, 28, dec18)).toBeNull()
  })

  it('taxa: maior é melhor, tolerância de 15%', () => {
    expect(goalAutoStatus('roas', 7.5, 7, dec18)).toBe('on_track')
    expect(goalAutoStatus('roas', 6.2, 7, dec18)).toBe('at_risk')
    expect(goalAutoStatus('ctr', 1.5, 2, dec18)).toBe('off_track')
  })

  it('orçamento: perto da verba combinada', () => {
    expect(goalAutoStatus('orcamento', 1800, 3000, dec18)).toBe('on_track') // projeta 3.100
    expect(goalAutoStatus('orcamento', 1000, 3000, dec18)).toBe('off_track')
  })

  it('sem decisão: meta manual, sem dado ou começo do mês', () => {
    expect(goalAutoStatus('Taxa de qualificação em 48h', 65, 70, dec18)).toBeNull()
    expect(goalAutoStatus('leads', null, 120, dec18)).toBeNull()
    expect(goalAutoStatus('leads', 5, 120, monthPeriod('2026-12-03', '2026-12-03'))).toBeNull()
  })
})
