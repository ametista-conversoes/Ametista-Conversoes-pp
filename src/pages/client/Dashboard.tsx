import { useState } from 'react'
import { CheckCircle2, Coins, FlaskConical, DollarSign, Gauge, ShoppingCart, Target, TrendingUp, Users } from 'lucide-react'
import { AssignedTasksCard } from '@/components/dashboard/AssignedTasksCard'
import { EmergencyPauseButton } from '@/components/dashboard/EmergencyPauseButton'
import { FinancialSummaryCard } from '@/components/dashboard/FinancialSummaryCard'
import { GoalsProgressCard } from '@/components/dashboard/GoalsProgressCard'
import { HealthScoreGauge } from '@/components/dashboard/HealthScoreGauge'
import { KpiCard } from '@/components/dashboard/KpiCard'
import { LatestManagerAnalysisCard } from '@/components/dashboard/LatestManagerAnalysisCard'
import { MetricDetailDialog } from '@/components/dashboard/MetricDetailDialog'
import { MonthlySalesCard } from '@/components/dashboard/MonthlySalesCard'
import { WeeklyLabelsCard } from '@/components/dashboard/WeeklyLabelsCard'
import { NotificationsCard } from '@/components/dashboard/NotificationsCard'
import { UpcomingMeetingsCard } from '@/components/dashboard/UpcomingMeetingsCard'
import { UnlinkedClientNotice } from '@/components/shared/UnlinkedClientNotice'
import { useAuth } from '@/contexts/AuthContext'
import {
  useAlerts,
  useClient,
  useHealthRisks,
  useProjects,
  usePublishedManagerAnalysesForClient,
  useSmartGoals,
  useTasks,
  useUpcomingMeetings,
} from '@/hooks/useClientPortalData'
import { useClientMetrics, withLiveGoalValues } from '@/hooks/useMetrics'
import { formatCurrency, formatMultiplier, formatNumber } from '@/lib/format'
import { kpiDescriptions } from '@/lib/kpi-descriptions'
import { nextFeeDueDate, periodLabel, seriesFor, type MetricKey } from '@/lib/metrics'

interface MetricDetailConfig {
  label: string
  currentValue: number | null
  formatValue: (value: number | null) => string
}

export default function Dashboard() {
  const { clientId } = useAuth()
  const { data: client, isLoading: loadingClient, isError: clientIsError } = useClient()
  const { data: metricsData, isLoading: loadingMetrics, isError: metricsIsError } = useClientMetrics(clientId)
  const { data: tasks } = useTasks()
  const { data: meetings } = useUpcomingMeetings()
  const { data: goals } = useSmartGoals()
  const { data: alerts } = useAlerts()
  const { data: managerAnalyses } = usePublishedManagerAnalysesForClient()
  const { data: projects } = useProjects()
  const { data: healthRisks } = useHealthRisks()
  const [selectedMetric, setSelectedMetric] = useState<MetricKey | null>(null)

  if (!clientId) {
    return <UnlinkedClientNotice page="um Dashboard" />
  }

  if (loadingClient || loadingMetrics) {
    return <p className="text-sm text-muted-foreground">Carregando...</p>
  }

  if (clientIsError || metricsIsError || !metricsData) {
    return <p className="text-sm text-destructive">Erro ao carregar os dados. Tente novamente.</p>
  }

  const { current } = metricsData
  const m = current.metrics
  const liveGoals = withLiveGoalValues(goals ?? [], () => current)
  const contractStart = client?.contract_start_date ?? null
  // Venda direta (e-commerce): todos os projetos convertem em compra, sem etapa
  // de lead nem etiquetas do WhatsApp — mesma regra da Cassie.
  const salesOnly = (projects?.length ?? 0) > 0 && projects!.every((p) => p.conversion_type === 'vendas')

  const metricConfigs: Partial<Record<MetricKey, MetricDetailConfig>> = {
    spend: { label: 'Investimento', currentValue: m.spend, formatValue: formatCurrency },
    conversions: { label: 'Conversões (plataformas)', currentValue: m.conversions, formatValue: formatNumber },
  }
  const selectedMetricConfig = selectedMetric ? metricConfigs[selectedMetric] : undefined

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Portal Cliente</p>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-foreground">Dashboard</h1>
            {client?.is_demo && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-300" data-testid="demo-stamp">
                <FlaskConical className="h-3.5 w-3.5" /> Demonstração · dados fictícios
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground" data-metric="period">
            Período: {periodLabel(current.period)}
          </p>
        </div>
        <EmergencyPauseButton />
      </div>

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
          {!salesOnly && (
            <>
              <div data-metric="leads">
                <KpiCard label="Leads" value={formatNumber(m.leads)} icon={Users} description={kpiDescriptions.leads} />
              </div>
              <div data-metric="costPerLead">
                <KpiCard label="Custo por lead" value={formatCurrency(m.costPerLead)} icon={Coins} description={kpiDescriptions.custoPorLead} />
              </div>
            </>
          )}
          <div data-metric="sales">
            <KpiCard label="Vendas" value={formatNumber(m.sales)} icon={ShoppingCart} description={kpiDescriptions.vendas} />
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
          <div data-metric="roas">
            <KpiCard label="ROAS" value={formatMultiplier(m.roas)} icon={Gauge} description={kpiDescriptions.roas} />
          </div>
          <div data-metric="conversions">
            <KpiCard
              label="Conversões (plataformas)"
              value={formatNumber(m.conversions)}
              icon={CheckCircle2}
              description={kpiDescriptions.conversoes}
              onClick={() => setSelectedMetric('conversions')}
            />
          </div>
        </div>
      </div>

      <div className="content-grid-container">
        <div className="content-grid gap-4">
          <HealthScoreGauge
            score={client?.health_score ?? null}
            subScores={[
              { label: 'Desempenho', value: client?.health_performance ?? null },
              { label: 'Financeiro', value: client?.health_financial ?? null },
              { label: 'Entrega', value: client?.health_delivery ?? null },
              { label: 'Relacionamento', value: client?.health_relationship ?? null },
            ]}
            risks={healthRisks ?? []}
          />
          <UpcomingMeetingsCard meetings={meetings ?? []} />
          <AssignedTasksCard tasks={tasks ?? []} />
          {clientId && !salesOnly && <WeeklyLabelsCard clientId={clientId} />}
          {clientId && <MonthlySalesCard clientId={clientId} />}
          <FinancialSummaryCard metrics={m} nextFeeDue={m.agencyFee != null && contractStart ? nextFeeDueDate(contractStart) : null} />
          <GoalsProgressCard goals={liveGoals} />
          <LatestManagerAnalysisCard analyses={managerAnalyses ?? []} />
          <NotificationsCard alerts={alerts ?? []} />
        </div>
      </div>

      {selectedMetric && selectedMetricConfig && (
        <MetricDetailDialog
          open
          onOpenChange={(open) => !open && setSelectedMetric(null)}
          label={`${selectedMetricConfig.label} — ${periodLabel(current.period)}`}
          currentValue={selectedMetricConfig.currentValue}
          series={seriesFor(current.daily, selectedMetric)}
          formatValue={selectedMetricConfig.formatValue}
        />
      )}
    </div>
  )
}
