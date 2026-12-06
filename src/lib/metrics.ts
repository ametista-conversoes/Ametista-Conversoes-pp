// Ponto de entrada do front para o módulo único de métricas
// (`supabase/functions/_shared/metrics.ts`, o mesmo arquivo que as Edge
// Functions usam). Aqui ficam só ajudantes de EXIBIÇÃO (séries dos gráficos,
// divisão por canal); nenhuma fórmula de métrica nova.
import type { ChannelBreakdown } from '@/components/charts/SpendRevenueBarChart'
import type { TrendPoint } from '@/components/charts/PerformanceTrendChart'
import { ratio, type CampaignTotals, type DailyPoint, type Metrics } from '../../supabase/functions/_shared/metrics.ts'

export * from '../../supabase/functions/_shared/metrics.ts'

/** Métricas com série diária (cards clicáveis → gráfico). Receita, ROAS, CPA
 * por venda e leads não têm série diária: vendas são informadas por mês. */
export type MetricKey = 'spend' | 'costPerConversion' | 'ctr' | 'cpc' | 'conversionRate' | 'conversions' | 'impressions' | 'clicks'

export interface MetricSeriesPoint {
  date: string
  value: number | null
}

export function seriesFor(daily: DailyPoint[], key: MetricKey): MetricSeriesPoint[] {
  return daily.map((d) => ({ date: d.date, value: d[key] }))
}

export function trendSeries(daily: DailyPoint[]): TrendPoint[] {
  return daily.map((d) => ({ date: d.date, investimento: d.spend }))
}

/** Investimento e receita por canal no período. Com receita das plataformas,
 * cada canal leva o valor de conversão dele; com receita estimada (vendas ×
 * ticket, informada para o cliente inteiro), ela é dividida pela fatia de
 * conversões de cada canal. */
export function channelBreakdown(campaigns: CampaignTotals[], m: Metrics): ChannelBreakdown[] {
  const byChannel = new Map<string, { spend: number; conversions: number; value: number }>()
  for (const c of campaigns) {
    const acc = byChannel.get(c.channel) ?? { spend: 0, conversions: 0, value: 0 }
    acc.spend += c.spend
    acc.conversions += c.conversions
    acc.value += c.conversionValue
    byChannel.set(c.channel, acc)
  }
  return [...byChannel.entries()].map(([channel, t]) => ({
    channel,
    investimento: t.spend,
    receita: m.revenue == null ? 0 : m.revenueEstimated ? (ratio(t.conversions, m.conversions) ?? 0) * m.revenue : t.value,
    conversoes: t.conversions,
    custoPorConversao: ratio(t.spend, t.conversions),
  }))
}

/** CTR, CPC, taxa de conversão e custo por conversão a partir de totais
 * brutos — usado por campanha e por grupo de anúncios (mesmas fórmulas de
 * `computeMetrics`). */
export function rateMetrics(spend: number, clicks: number, impressions: number, conversions: number) {
  return {
    ctr: impressions > 0 ? (clicks / impressions) * 100 : null,
    cpc: ratio(spend, clicks),
    conversionRate: clicks > 0 ? (conversions / clicks) * 100 : null,
    costPerConversion: ratio(spend, conversions),
  }
}

/** PLANEJAMENTO ("Montar funil"): receita que um volume de leads geraria
 * (leads ÷ leads por venda × ticket). Não é métrica exibida como resultado. */
export function planRevenueFromLeads(leads: number, leadsToClose: number | null, averageTicket: number | null): number | null {
  if (!leadsToClose || leadsToClose <= 0 || averageTicket == null) return null
  return (leads / leadsToClose) * averageTicket
}
