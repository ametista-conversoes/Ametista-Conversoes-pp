import { useState } from 'react'
import {
  Activity,
  CheckCircle2,
  Coins,
  DollarSign,
  Eye,
  Gauge,
  MousePointerClick,
  Percent,
  Receipt,
  ShoppingBag,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import { KpiCard } from '@/components/dashboard/KpiCard'
import { MetricDetailDialog } from '@/components/dashboard/MetricDetailDialog'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { ManagerClientRecord } from '@/hooks/useManagerPortalData'
import { useClientHealthScoreHistory } from '@/hooks/useManagerPortalData'
import { useClientMetrics } from '@/hooks/useMetrics'
import { formatCurrency, formatMultiplier, formatNumber, formatPercent } from '@/lib/format'
import { kpiDescriptions } from '@/lib/kpi-descriptions'
import { buildHealthScoreSeries } from '@/lib/manager-metrics'
import { periodLabel, seriesFor, type MetricKey } from '@/lib/metrics'

interface MetricDetailConfig {
  label: string
  currentValue: number | null
  formatValue: (value: number | null) => string
}

interface ClientPerformanceMetricsCardProps {
  client: ManagerClientRecord
}

/** Métricas do cliente no Portal do Gestor — mesmo hook (`useClientMetrics`)
 * e mesmo período (mês atual) do Dashboard do próprio cliente, então o gestor
 * nunca vê um número diferente do que o cliente vê. */
type SelectedMetric = MetricKey | 'healthScore'

export function ClientPerformanceMetricsCard({ client }: ClientPerformanceMetricsCardProps) {
  const { data, isLoading } = useClientMetrics(client.id)
  const { data: healthHistory } = useClientHealthScoreHistory(client.id)
  const [selectedMetric, setSelectedMetric] = useState<SelectedMetric | null>(null)

  const current = data?.current
  const m = current?.metrics

  const metricConfigs: Partial<Record<MetricKey, MetricDetailConfig>> = m
    ? {
        spend: { label: 'Investimento', currentValue: m.spend, formatValue: formatCurrency },
        costPerConversion: { label: 'Custo por conversão', currentValue: m.costPerConversion, formatValue: formatCurrency },
        conversions: { label: 'Conversões (plataformas)', currentValue: m.conversions, formatValue: formatNumber },
        ctr: { label: 'CTR médio', currentValue: m.ctr, formatValue: formatPercent },
        cpc: { label: 'CPC', currentValue: m.cpc, formatValue: formatCurrency },
        conversionRate: { label: 'Taxa de Conversão', currentValue: m.conversionRate, formatValue: formatPercent },
        impressions: { label: 'Impressões', currentValue: m.impressions, formatValue: formatNumber },
        clicks: { label: 'Cliques', currentValue: m.clicks, formatValue: formatNumber },
      }
    : {}
  const healthScoreConfig: MetricDetailConfig = {
    label: 'Health Score',
    currentValue: client.health_score,
    formatValue: formatNumber,
  }
  const selectedMetricConfig =
    selectedMetric === 'healthScore' ? healthScoreConfig : selectedMetric ? metricConfigs[selectedMetric] : undefined
  const selectedSeries =
    selectedMetric === 'healthScore'
      ? buildHealthScoreSeries(healthHistory ?? [])
      : selectedMetric && current
        ? seriesFor(current.daily, selectedMetric)
        : []

  return (
    <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
      <CardHeader className="p-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Gauge className="h-4 w-4 text-purple-400" />
          Métricas de Performance
        </CardTitle>
        {current && (
          <p className="text-xs text-muted-foreground" data-metric="period">
            Período: {periodLabel(current.period)}
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-4 p-0 pt-4">
        {isLoading || !m ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : (
          <div className="content-grid-container">
            <div className="content-grid gap-4">
              <div data-metric="spend">
                <KpiCard
                  label="Investimento"
                  value={formatCurrency(m.spend)}
                  icon={DollarSign}
                  description={kpiDescriptions.investimento}
                  onClick={() => setSelectedMetric('spend')}
                />
              </div>
              <KpiCard label="Gasto Total" value={formatCurrency(m.totalCost)} icon={Receipt} description={kpiDescriptions.gastoTotal} />
              <div data-metric="leads">
                <KpiCard label="Leads" value={formatNumber(m.leads)} icon={Users} description={kpiDescriptions.leads} />
              </div>
              <div data-metric="costPerLead">
                <KpiCard label="Custo por lead" value={formatCurrency(m.costPerLead)} icon={Coins} description={kpiDescriptions.custoPorLead} />
              </div>
              <div data-metric="sales">
                <KpiCard label="Vendas" value={formatNumber(m.sales)} icon={ShoppingBag} description={kpiDescriptions.vendas} />
              </div>
              <div data-metric="cpa">
                <KpiCard label="CPA (custo por venda)" value={formatCurrency(m.cpa)} icon={Target} description={kpiDescriptions.cpa} />
              </div>
              <div data-metric="revenue">
                <KpiCard
                  label={m.revenueEstimated ? 'Receita estimada' : 'Receita'}
                  value={formatCurrency(m.revenue)}
                  icon={TrendingUp}
                  description={kpiDescriptions.receita}
                />
              </div>
              <KpiCard label="Resultado estimado" value={formatCurrency(m.estimatedResult)} icon={Wallet} description={kpiDescriptions.lucro} />
              <div data-metric="roas">
                <KpiCard label="ROAS" value={formatMultiplier(m.roas)} icon={Gauge} description={kpiDescriptions.roas} />
              </div>
              <KpiCard
                label="Custo por conversão"
                value={formatCurrency(m.costPerConversion)}
                icon={Target}
                description={kpiDescriptions.custoPorConversao}
                onClick={() => setSelectedMetric('costPerConversion')}
              />
              <KpiCard
                label="CTR médio"
                value={formatPercent(m.ctr)}
                icon={MousePointerClick}
                description={kpiDescriptions.ctrMedio}
                onClick={() => setSelectedMetric('ctr')}
              />
              <KpiCard
                label="CPC"
                value={formatCurrency(m.cpc)}
                icon={Target}
                description={kpiDescriptions.cpc}
                onClick={() => setSelectedMetric('cpc')}
              />
              <KpiCard
                label="Taxa de Conversão"
                value={formatPercent(m.conversionRate)}
                icon={Percent}
                description={kpiDescriptions.taxaConversao}
                onClick={() => setSelectedMetric('conversionRate')}
              />
              <KpiCard
                label="Cliques"
                value={formatNumber(m.clicks)}
                icon={MousePointerClick}
                description={kpiDescriptions.cliques}
                onClick={() => setSelectedMetric('clicks')}
              />
              <KpiCard
                label="Impressões"
                value={formatNumber(m.impressions)}
                icon={Eye}
                description={kpiDescriptions.impressoes}
                onClick={() => setSelectedMetric('impressions')}
              />
              <div data-metric="conversions">
                <KpiCard
                  label="Conversões (plataformas)"
                  value={formatNumber(m.conversions)}
                  icon={CheckCircle2}
                  description={kpiDescriptions.conversoes}
                  onClick={() => setSelectedMetric('conversions')}
                />
              </div>
              <KpiCard
                label="Health Score"
                value={formatNumber(client.health_score)}
                icon={Activity}
                description={kpiDescriptions.healthScoreMedio}
                onClick={() => setSelectedMetric('healthScore')}
              />
            </div>
          </div>
        )}
      </CardContent>

      {selectedMetric && selectedMetricConfig && (
        <MetricDetailDialog
          open
          onOpenChange={(open) => !open && setSelectedMetric(null)}
          label={selectedMetricConfig.label}
          currentValue={selectedMetricConfig.currentValue}
          series={selectedSeries}
          formatValue={selectedMetricConfig.formatValue}
        />
      )}
    </Card>
  )
}
