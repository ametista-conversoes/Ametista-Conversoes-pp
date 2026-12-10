import { useState } from 'react'
import {
  Activity,
  CheckCircle2,
  Coins,
  DollarSign,
  Download,
  Eye,
  Gauge,
  MousePointerClick,
  Percent,
  Receipt,
  ShoppingCart,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import { PerformanceTrendChart } from '@/components/charts/PerformanceTrendChart'
import { SpendRevenueBarChart } from '@/components/charts/SpendRevenueBarChart'
import { FinancialSummaryCard } from '@/components/dashboard/FinancialSummaryCard'
import { GoalsProgressCard } from '@/components/dashboard/GoalsProgressCard'
import { KpiCard } from '@/components/dashboard/KpiCard'
import { MetricDetailDialog } from '@/components/dashboard/MetricDetailDialog'
import { MonthYearPicker } from '@/components/reports/MonthYearPicker'
import { Plano90DaysTimeline } from '@/components/reports/Plano90DaysTimeline'
import { UnlinkedClientNotice } from '@/components/shared/UnlinkedClientNotice'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/contexts/AuthContext'
import {
  useClient,
  useClient90DayMilestonesForClient,
  useProjects,
  usePublishedManagerAnalysesForClient,
  useSmartGoals,
} from '@/hooks/useClientPortalData'
import { useClientMetrics, withLiveGoalValues } from '@/hooks/useMetrics'
import { formatCurrency, formatDate, formatMultiplier, formatNumber, formatPercent } from '@/lib/format'
import { kpiDescriptions } from '@/lib/kpi-descriptions'
import { channelBreakdown, nextFeeDueDate, periodLabel, seriesFor, todayIso, trendSeries, type MetricKey } from '@/lib/metrics'
import { generateMonthlyReportPdf } from '@/lib/pdf-report'

const [todayYear, todayMonth] = todayIso().split('-').map(Number)

interface MetricDetailConfig {
  label: string
  currentValue: number | null
  formatValue: (value: number | null) => string
}

export default function Reports() {
  const { clientId } = useAuth()
  const { data: client, isLoading: loadingClient, isError: clientIsError } = useClient()
  const { data: projects, isLoading: loadingProjects, isError: projectsIsError } = useProjects()
  const { data: goals, isLoading: loadingGoals, isError: goalsIsError } = useSmartGoals()
  const { data: milestones90d } = useClient90DayMilestonesForClient()
  const { data: managerAnalyses } = usePublishedManagerAnalysesForClient()
  const [selectedYear, setSelectedYear] = useState(todayYear)
  const [selectedMonth, setSelectedMonth] = useState(todayMonth)
  // "current" = mês atual (abas Tráfego/Financeiro/Canais), "month" = mês
  // escolhido no seletor (aba Histórico Mensal).
  const [selectedMetric, setSelectedMetric] = useState<{ key: MetricKey; scope: 'current' | 'month' } | null>(null)
  const monthPrefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`
  const currentMetrics = useClientMetrics(clientId)
  const monthMetrics = useClientMetrics(clientId, `${monthPrefix}-01`)

  if (!clientId) {
    return <UnlinkedClientNotice page="Relatórios" />
  }

  if (loadingClient || loadingProjects || currentMetrics.isLoading || loadingGoals) {
    return <p className="text-sm text-muted-foreground">Carregando...</p>
  }

  if (clientIsError || projectsIsError || currentMetrics.isError || goalsIsError || !currentMetrics.data) {
    return <p className="text-sm text-destructive">Erro ao carregar os dados. Tente novamente.</p>
  }

  const projectList = projects ?? []
  const cur = currentMetrics.data.current
  const m = cur.metrics
  const liveGoals = withLiveGoalValues(goals ?? [], () => cur)
  const channelData = channelBreakdown(cur.campaigns, m)
  const trendData = trendSeries(cur.daily)
  const contractStart = client?.contract_start_date ?? null
  const nextFeeDue = m.agencyFee != null && contractStart ? nextFeeDueDate(contractStart) : null

  const metricConfigs: Partial<Record<MetricKey, MetricDetailConfig>> = {
    spend: { label: 'Investimento', currentValue: m.spend, formatValue: formatCurrency },
    costPerConversion: { label: 'Custo por conversão', currentValue: m.costPerConversion, formatValue: formatCurrency },
    conversions: { label: 'Conversões (plataformas)', currentValue: m.conversions, formatValue: formatNumber },
    ctr: { label: 'CTR médio', currentValue: m.ctr, formatValue: formatPercent },
    cpc: { label: 'CPC', currentValue: m.cpc, formatValue: formatCurrency },
    conversionRate: { label: 'Taxa de Conversão', currentValue: m.conversionRate, formatValue: formatPercent },
    impressions: { label: 'Impressões', currentValue: m.impressions, formatValue: formatNumber },
    clicks: { label: 'Cliques', currentValue: m.clicks, formatValue: formatNumber },
  }

  const sel = monthMetrics.data?.current
  const prevOfSel = monthMetrics.data?.previous
  const mm = sel?.metrics
  const hasMonthData = !!mm && (mm.spend > 0 || mm.leads > 0 || mm.sales != null)
  const isPartialMonth = sel?.period.partial ?? false
  // Cliente sem nenhum projeto 100% "Vendas" (ou sem projeto nenhum) —
  // mostra as métricas de funil de lead; projetos todos "Vendas" escondem
  // Leads/Custo por lead/Vendas/Taxa lead→venda, na tela e no PDF.
  const hasLeadMetrics = projectList.some((p) => p.status !== 'cancelled' && (p.conversion_type ?? 'leads') === 'leads')
  const monthChannelData = sel && mm ? channelBreakdown(sel.campaigns, mm) : []
  const monthTrendData = sel ? trendSeries(sel.daily) : []

  const monthlyMetricConfigs: Partial<Record<MetricKey, MetricDetailConfig>> = mm
    ? {
        spend: { label: 'Investimento', currentValue: mm.spend, formatValue: formatCurrency },
        costPerConversion: { label: 'Custo por conversão', currentValue: mm.costPerConversion, formatValue: formatCurrency },
        cpc: { label: 'CPC', currentValue: mm.cpc, formatValue: formatCurrency },
        ctr: { label: 'CTR médio', currentValue: mm.ctr, formatValue: formatPercent },
        conversions: { label: 'Conversões (plataformas)', currentValue: mm.conversions, formatValue: formatNumber },
      }
    : {}

  const selectedMetricConfig = selectedMetric
    ? selectedMetric.scope === 'month'
      ? monthlyMetricConfigs[selectedMetric.key]
      : metricConfigs[selectedMetric.key]
    : undefined
  const selectedMetricSeries = selectedMetric
    ? seriesFor(selectedMetric.scope === 'month' ? (sel?.daily ?? []) : cur.daily, selectedMetric.key)
    : []

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">Portal Cliente</p>
        <h1 className="text-2xl font-semibold text-foreground">Relatórios</h1>
        <p className="text-sm text-muted-foreground">Período (abas Tráfego, Financeiro e Canais): {periodLabel(cur.period)}</p>
      </div>

      <Tabs defaultValue="traffic">
        <TabsList>
          <TabsTrigger value="traffic">Performance de Tráfego</TabsTrigger>
          <TabsTrigger value="financial">Financeiro</TabsTrigger>
          <TabsTrigger value="channels">Distribuição &amp; Canais</TabsTrigger>
          <TabsTrigger value="monthly">Histórico Mensal</TabsTrigger>
          <TabsTrigger value="analises">Análises</TabsTrigger>
          <TabsTrigger value="plano90">Plano de 90 dias</TabsTrigger>
        </TabsList>

        <TabsContent value="traffic" className="space-y-4">
          <div className="content-grid-container">
            <div className="content-grid gap-4">
              <KpiCard
                label="CTR médio"
                value={formatPercent(m.ctr)}
                icon={MousePointerClick}
                description={kpiDescriptions.ctrMedio}
                onClick={() => setSelectedMetric({ key: 'ctr', scope: 'current' })}
              />
              <KpiCard
                label="ROAS"
                value={formatMultiplier(m.roas)}
                icon={Gauge}
                description={kpiDescriptions.roas}
              />
              <KpiCard
                label="Impressões"
                value={formatNumber(m.impressions)}
                icon={Eye}
                description={kpiDescriptions.impressoes}
                onClick={() => setSelectedMetric({ key: 'impressions', scope: 'current' })}
              />
              <KpiCard
                label="Cliques"
                value={formatNumber(m.clicks)}
                icon={MousePointerClick}
                description={kpiDescriptions.cliques}
                onClick={() => setSelectedMetric({ key: 'clicks', scope: 'current' })}
              />
              <KpiCard
                label="CPC"
                value={formatCurrency(m.cpc)}
                icon={Target}
                description={kpiDescriptions.cpc}
                onClick={() => setSelectedMetric({ key: 'cpc', scope: 'current' })}
              />
              <KpiCard
                label="Taxa de Conversão"
                value={formatPercent(m.conversionRate)}
                icon={Percent}
                description={kpiDescriptions.taxaConversao}
                onClick={() => setSelectedMetric({ key: 'conversionRate', scope: 'current' })}
              />
            </div>
          </div>
          <Card className="min-w-0 overflow-hidden rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
            <CardHeader className="p-0">
              <CardTitle className="text-base">Tendência de tráfego</CardTitle>
            </CardHeader>
            <CardContent className="p-0 pt-4">
              {trendData.length === 0 ? (
                <p className="text-sm text-muted-foreground">Ainda não há histórico diário registrado.</p>
              ) : (
                <PerformanceTrendChart data={trendData} />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="financial" className="space-y-4">
          <div className="content-grid-container">
            <div className="content-grid gap-4">
              <KpiCard
                label="Investimento"
                value={formatCurrency(m.spend)}
                icon={DollarSign}
                description={kpiDescriptions.investimento}
                onClick={() => setSelectedMetric({ key: 'spend', scope: 'current' })}
              />
              <KpiCard
                label={m.revenueEstimated ? 'Receita estimada' : 'Receita'}
                value={formatCurrency(m.revenue)}
                icon={TrendingUp}
                description={kpiDescriptions.receita}
              />
              <KpiCard label="CPA (custo por venda)" value={formatCurrency(m.cpa)} icon={Target} description={kpiDescriptions.cpa} />
              <KpiCard
                label="Conversões (plataformas)"
                value={formatNumber(m.conversions)}
                icon={CheckCircle2}
                description={kpiDescriptions.conversoes}
                onClick={() => setSelectedMetric({ key: 'conversions', scope: 'current' })}
              />
              <KpiCard
                label="Health Score"
                value={formatNumber(client?.health_score ?? null)}
                icon={Activity}
                description={kpiDescriptions.healthScoreMedio}
              />
            </div>
          </div>
          <FinancialSummaryCard metrics={m} nextFeeDue={nextFeeDue} />
        </TabsContent>

        <TabsContent value="channels" className="space-y-4">
          <Card className="min-w-0 overflow-hidden rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
            <CardHeader className="p-0">
              <CardTitle className="text-base">Investimento vs. Receita por canal — {periodLabel(cur.period)}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 p-0 pt-4">
              <p className="text-xs text-muted-foreground">
                Investimento real do Meta Ads e do Google Ads no período.{' '}
                {m.revenueEstimated
                  ? 'A receita é estimada (vendas × ticket médio) e dividida entre os canais pela fatia de conversões de cada um.'
                  : 'A receita é o valor de conversão informado por cada plataforma.'}
              </p>
              {channelData.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum investimento registrado neste período.</p>
              ) : (
                <SpendRevenueBarChart data={channelData} />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="monthly" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <MonthYearPicker
              year={selectedYear}
              month={selectedMonth}
              onChange={(year, month) => {
                setSelectedYear(year)
                setSelectedMonth(month)
              }}
            />
            {client && sel && mm && hasMonthData && (
              <Button
                onClick={() => {
                  const monthAnalysis = (managerAnalyses ?? []).find((a) => a.period_start.startsWith(monthPrefix)) ?? null
                  generateMonthlyReportPdf(
                    client,
                    { metrics: mm, healthScore: client.health_score },
                    selectedYear,
                    selectedMonth,
                    monthChannelData,
                    monthTrendData,
                    liveGoals,
                    {
                      periodStart: sel.period.start,
                      periodEnd: sel.period.end,
                      isPartial: isPartialMonth,
                      showLeadMetrics: hasLeadMetrics,
                      previousPeriod: prevOfSel?.metrics ?? null,
                      managerAnalysis: monthAnalysis,
                    },
                  )
                }}
              >
                <Download className="h-4 w-4" />
                Baixar PDF
              </Button>
            )}
          </div>

          {monthMetrics.isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando...</p>
          ) : !sel || !mm || !hasMonthData ? (
            <p className="text-sm text-muted-foreground">Sem dados para este mês.</p>
          ) : (
            <>
              <p className="text-xs text-muted-foreground" data-metric="month-period">
                Período: {periodLabel(sel.period)}
                {isPartialMonth ? ' — mês em andamento, os números ainda mudam.' : ''}
              </p>
              <div className="content-grid-container">
                <div className="content-grid gap-4">
                  <KpiCard
                    label="Investimento"
                    value={formatCurrency(mm.spend)}
                    icon={DollarSign}
                    description={kpiDescriptions.investimento}
                    onClick={() => setSelectedMetric({ key: 'spend', scope: 'month' })}
                  />
                  <KpiCard
                    label="Gasto Total"
                    value={formatCurrency(mm.totalCost)}
                    icon={Receipt}
                    description={kpiDescriptions.gastoTotal}
                  />
                  <KpiCard
                    label={mm.revenueEstimated ? 'Receita estimada' : 'Receita'}
                    value={formatCurrency(mm.revenue)}
                    icon={TrendingUp}
                    description={kpiDescriptions.receita}
                  />
                  <KpiCard
                    label="Resultado estimado"
                    value={formatCurrency(mm.estimatedResult)}
                    icon={Wallet}
                    description={kpiDescriptions.lucro}
                  />
                  <KpiCard
                    label="ROAS"
                    value={formatMultiplier(mm.roas)}
                    icon={Gauge}
                    description={kpiDescriptions.roas}
                  />
                  <KpiCard label="CPA (custo por venda)" value={formatCurrency(mm.cpa)} icon={Target} description={kpiDescriptions.cpa} />
                  <KpiCard
                    label="Custo por conversão"
                    value={formatCurrency(mm.costPerConversion)}
                    icon={Target}
                    description={kpiDescriptions.custoPorConversao}
                    onClick={() => setSelectedMetric({ key: 'costPerConversion', scope: 'month' })}
                  />
                  <KpiCard
                    label="CPC"
                    value={formatCurrency(mm.cpc)}
                    icon={Target}
                    description={kpiDescriptions.cpc}
                    onClick={() => setSelectedMetric({ key: 'cpc', scope: 'month' })}
                  />
                  <KpiCard
                    label="CTR médio"
                    value={formatPercent(mm.ctr)}
                    icon={MousePointerClick}
                    description={kpiDescriptions.ctrMedio}
                    onClick={() => setSelectedMetric({ key: 'ctr', scope: 'month' })}
                  />
                  <KpiCard
                    label="Conversões (plataformas)"
                    value={formatNumber(mm.conversions)}
                    icon={CheckCircle2}
                    description={kpiDescriptions.conversoes}
                    onClick={() => setSelectedMetric({ key: 'conversions', scope: 'month' })}
                  />
                  {hasLeadMetrics && (
                    <>
                      <KpiCard label="Leads" value={formatNumber(mm.leads)} icon={Users} description={kpiDescriptions.leads} />
                      <KpiCard
                        label="Custo por lead"
                        value={formatCurrency(mm.costPerLead)}
                        icon={Coins}
                        description={kpiDescriptions.custoPorLead}
                      />
                      <KpiCard
                        label="Vendas"
                        value={formatNumber(mm.sales)}
                        icon={ShoppingCart}
                        description={kpiDescriptions.vendas}
                      />
                      <KpiCard
                        label="Taxa lead → venda"
                        value={formatPercent(mm.leadToSale)}
                        icon={Percent}
                        description={kpiDescriptions.taxaLeadVenda}
                      />
                    </>
                  )}
                </div>
              </div>
              <p className="text-xs text-muted-foreground/70">
                {mm.revenueEstimated
                  ? 'Receita estimada = vendas do mês (card "Vendas do mês" no Dashboard; sem isso, leads marcados como Venda) × Ticket Médio.'
                  : 'Receita = valor de conversão informado pelas plataformas de anúncio.'}{' '}
                Sem vendas, Receita, Resultado estimado e ROAS ficam em branco. Resultado estimado não considera impostos nem
                outros custos do negócio.
              </p>

              <Card className="min-w-0 overflow-hidden rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
                <CardHeader className="p-0">
                  <CardTitle className="text-base">Investimento vs. Receita por canal (mês selecionado)</CardTitle>
                </CardHeader>
                <CardContent className="p-0 pt-4">
                  {monthChannelData.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhum dado de canal para este mês.</p>
                  ) : (
                    <SpendRevenueBarChart data={monthChannelData} />
                  )}
                </CardContent>
              </Card>

              <Card className="min-w-0 overflow-hidden rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
                <CardHeader className="p-0">
                  <CardTitle className="text-base">Tendência do mês</CardTitle>
                </CardHeader>
                <CardContent className="p-0 pt-4">
                  {monthTrendData.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Sem histórico diário para este mês.</p>
                  ) : (
                    <PerformanceTrendChart data={monthTrendData} />
                  )}
                </CardContent>
              </Card>

              <div>
                <GoalsProgressCard goals={liveGoals} />
                <p className="mt-2 text-xs text-muted-foreground/70">
                  Metas atuais — mostram a situação de hoje, não um histórico do mês selecionado (as metas SMART não têm
                  fechamento por mês).
                </p>
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="analises" className="space-y-4">
          {!managerAnalyses || managerAnalyses.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma análise publicada ainda.</p>
          ) : (
            managerAnalyses.map((a) => (
              <Card key={a.id} className="min-w-0 overflow-hidden rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
                <CardHeader className="p-0">
                  <CardTitle className="text-base">
                    {formatDate(a.period_start)} a {formatDate(a.period_end)}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 p-0 pt-4 text-sm">
                  {a.resumo && <p className="text-foreground">{a.resumo}</p>}
                  {a.diagnostico && (
                    <p className="text-muted-foreground">
                      <span className="text-foreground">Diagnóstico: </span>
                      {a.diagnostico}
                    </p>
                  )}
                  {a.otimizacoes_realizadas && (
                    <p className="text-muted-foreground">
                      <span className="text-foreground">Otimizações realizadas: </span>
                      {a.otimizacoes_realizadas}
                    </p>
                  )}
                  {typeof a.extra_fields?.concorrencia === 'string' && a.extra_fields.concorrencia.trim() && (
                    <div className="text-muted-foreground" data-testid="analysis-concorrencia">
                      <span className="text-foreground">Análise de concorrência: </span>
                      <p className="whitespace-pre-line">{a.extra_fields.concorrencia}</p>
                    </div>
                  )}
                  {typeof a.extra_fields?.roteiro_atendimento === 'string' && a.extra_fields.roteiro_atendimento.trim() && (
                    <div className="text-muted-foreground" data-testid="analysis-roteiro">
                      <span className="text-foreground">Roteiro de atendimento: </span>
                      <p className="whitespace-pre-line">{a.extra_fields.roteiro_atendimento}</p>
                    </div>
                  )}
                  {a.proximos_passos.length > 0 && (
                    <div className="text-muted-foreground">
                      <span className="text-foreground">Próximos passos:</span>
                      <ul className="ml-4 list-disc">
                        {a.proximos_passos.map((p, i) => (
                          <li key={i}>
                            {p.titulo}
                            {p.data ? ` (${formatDate(p.data)})` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="plano90" className="space-y-4">
          <Card className="min-w-0 overflow-hidden rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
            <CardHeader className="p-0">
              <CardTitle className="text-base">Plano de 90 dias</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 p-0 pt-4">
              <p className="text-xs text-muted-foreground">
                Progresso registrado pelo seu gestor — não é o documento completo do Plano de 90 dias (esse fica na aba
                Arquivos, quando enviado).
              </p>
              <Plano90DaysTimeline milestones={milestones90d ?? []} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {selectedMetric && selectedMetricConfig && (
        <MetricDetailDialog
          open
          onOpenChange={(open) => !open && setSelectedMetric(null)}
          label={`${selectedMetricConfig.label} — ${periodLabel(selectedMetric.scope === 'month' && sel ? sel.period : cur.period)}`}
          currentValue={selectedMetricConfig.currentValue}
          series={selectedMetricSeries}
          formatValue={selectedMetricConfig.formatValue}
        />
      )}
    </div>
  )
}
