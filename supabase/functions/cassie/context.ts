// Ametista Conversões — Fase 64, Parte 3: o que cada modo da C.A.S.S.I.E.
// recebe. Funções puras (sem Deno/Supabase): a Edge Function busca os dados
// e chama estas; o Vitest testa (src/lib/cassie-context.test.ts).
//
// Regra central: TODO número entregue à IA é calculado aqui, com as fórmulas
// do dashboard (src/lib/metrics.ts) — a IA só interpreta e classifica.

// ---------------------------------------------------------------- números
// Todo número vem do módulo único de métricas (../_shared/metrics.ts) — o
// mesmo código do Dashboard, Relatórios, PDF e Portal do Gestor.
import {
  computeMetrics,
  goalAttainment as moduleGoalAttainment,
  ratio,
  monthPeriod,
  projectMonth,
  projectedMonthSpend,
  sumCampaigns,
  type Metrics,
} from '../_shared/metrics.ts'

/** Somas de um mês (usado pelos testes e por cenários sintéticos). */
export interface MonthTotals {
  month: string // YYYY-MM-01
  spend: number
  impressions: number
  clicks: number
  conversions: number
  leads: number
  sales: number | null
  average_ticket: number | null
}

/** Métricas de um mês, como o módulo único devolve. */
export type MonthKpis = Metrics & { month: string }

export function fromMetrics(m: Metrics): MonthKpis {
  return { ...m, month: m.period.month }
}

/** Monta as métricas de um mês a partir de somas (cenários sintéticos/testes). */
export function monthKpis(t: MonthTotals, today = '2099-12-31'): MonthKpis {
  return fromMetrics(
    computeMetrics({
      ads: sumCampaigns([
        { channel: 'meta_ads', campaignId: 'total', spend: Number(t.spend), impressions: t.impressions, clicks: t.clicks, conversions: t.conversions, conversionValue: 0 },
      ]),
      leads: t.leads,
      saleLeads: 0,
      reportedSales: t.sales,
      averageTicket: t.average_ticket,
      plan: null,
      contractStart: null,
      period: monthPeriod(t.month, today),
    }),
  )
}

const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${MONTH_NAMES[m - 1]} de ${y}`
}

/** AAAA-MM-DD → dd/mm/aaaa (texto que a Cassie repete para o cliente). */
export const brDate = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : (iso ?? '—'))
/** Rótulos em português dos códigos do banco (nunca o código cru no texto). */
export const GOAL_STATUS_TEXT: Record<string, string> = { on_track: 'no caminho certo', at_risk: 'em risco', off_track: 'fora da rota', completed: 'concluída' }
export const TEST_TYPE_TEXT: Record<string, string> = { anuncio: 'teste de anúncio', segmentacao: 'teste de segmentação', campanha: 'teste de campanha' }
const brl = (v: number | null) =>
  v == null ? '—' : `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const num = (v: number | null) => (v == null ? '—' : Math.round(v).toLocaleString('pt-BR'))
const pct = (v: number | null) => (v == null ? '—' : `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`)
// 1 casa decimal, igual ao painel (formatMultiplier) — o mesmo ROAS não pode
// aparecer 6,2x na tela e 6,15x na Cassie.
const mult = (v: number | null) => (v == null ? '—' : `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}x`)

/** Variação % entre dois valores (null sem base). */
export function variation(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null || previous === 0) return null
  return ((current - previous) / Math.abs(previous)) * 100
}

const signed = (v: number | null) => (v == null ? 's/ base' : `${v >= 0 ? '+' : ''}${v.toFixed(1).replace('.', ',')}%`)

interface MetricDef {
  key: keyof MonthKpis
  label: string
  fmt: (v: number | null) => string
  volume: boolean // soma ao longo do mês (vale projetar o mês parcial)
  lowerIsBetter: boolean
  goalMetric?: string // metric_type da meta SMART equivalente
}

const METRICS: MetricDef[] = [
  { key: 'spend', label: 'Investimento', fmt: brl, volume: true, lowerIsBetter: false, goalMetric: 'orcamento' },
  { key: 'impressions', label: 'Impressões', fmt: num, volume: true, lowerIsBetter: false, goalMetric: 'impressoes' },
  { key: 'clicks', label: 'Cliques', fmt: num, volume: true, lowerIsBetter: false, goalMetric: 'cliques' },
  { key: 'ctr', label: 'CTR', fmt: pct, volume: false, lowerIsBetter: false, goalMetric: 'ctr' },
  { key: 'cpc', label: 'CPC', fmt: brl, volume: false, lowerIsBetter: true, goalMetric: 'cpc' },
  { key: 'conversions', label: 'Conversões (plataformas)', fmt: num, volume: true, lowerIsBetter: false, goalMetric: 'conversoes' },
  { key: 'costPerConversion', label: 'Custo por conversão', fmt: brl, volume: false, lowerIsBetter: true },
  { key: 'leads', label: 'Leads', fmt: num, volume: true, lowerIsBetter: false, goalMetric: 'leads' },
  { key: 'costPerLead', label: 'Custo por lead', fmt: brl, volume: false, lowerIsBetter: true, goalMetric: 'cpl' },
  { key: 'sales', label: 'Vendas', fmt: num, volume: true, lowerIsBetter: false, goalMetric: 'vendas' },
  { key: 'cpa', label: 'CPA (custo por venda)', fmt: brl, volume: false, lowerIsBetter: true, goalMetric: 'cpa' },
  { key: 'revenue', label: 'Receita', fmt: brl, volume: true, lowerIsBetter: false, goalMetric: 'faturamento' },
  { key: 'roas', label: 'ROAS', fmt: mult, volume: false, lowerIsBetter: false, goalMetric: 'roas' },
]

/** Cada métrica do mês já formatada como vai no bloco do Analista (a bateria
 * de testes confere se a resposta traz exatamente esse texto). */
export function formatMonthKpis(k: MonthKpis): Record<string, string> {
  return Object.fromEntries(METRICS.map((def) => [def.key, def.fmt(k[def.key] as number | null)]))
}

export interface GoalRow {
  title: string
  metric_type: string | null
  target_value: number | null
  current_value: number | null
  status: string
  target_date: string | null
}

/** Atingimento da meta em % (menor é melhor: meta ÷ atual). */
export const goalAttainment = moduleGoalAttainment

/** Antes disso, projetar o mês (valor ÷ dias × dias do mês) dá número absurdo
 * — 1 dia forte vira o mês inteiro. */
export { MIN_PROJECTION_DAYS } from '../_shared/metrics.ts'
import { MIN_PROJECTION_DAYS } from '../_shared/metrics.ts'

/** Bloco do Analista: mês atual (parcial, com projeção dos volumes) contra o
 * mês anterior, meta de cada número e tabela dos meses anteriores. */
export function buildAnalystBlock(months: MonthKpis[], goals: GoalRow[], today: string): string {
  if (months.length === 0) return 'Sem dados de desempenho.'
  const [current, previous] = months
  void today // período vem de cada mês (`current.period`, fuso de Manaus)
  const { partial, daysElapsed: elapsed, daysInMonth } = current.period
  const canProject = elapsed >= MIN_PROJECTION_DAYS
  const goalByMetric = new Map(goals.filter((g) => g.metric_type).map((g) => [g.metric_type as string, g]))

  const lines: string[] = []
  lines.push(
    `Mês atual: ${monthLabel(current.month)}${partial ? ` (parcial: ${elapsed} de ${daysInMonth} dias)` : ''}. Comparação: ${previous ? monthLabel(previous.month) : 'sem mês anterior'}.`,
  )
  const prevName = previous ? monthLabel(previous.month) : 'mês anterior'
  // Mês parcial: a variação dos volumes compara a PROJEÇÃO com o mês anterior
  // (não o valor até agora) — o nome da coluna precisa dizer isso.
  const varHeader = partial ? `variação (volumes: projeção vs. ${prevName}; taxas: atual vs. ${prevName})` : `variação vs. ${prevName}`
  lines.push(`Formato: métrica | mês atual | projeção do mês | mês anterior | ${varHeader} | meta | atingimento | menor é melhor?`)
  if (partial) lines.push(`Ao mostrar a variação de um volume em tabela, chame a coluna de "Projeção vs. ${prevName}", nunca de "variação" sozinha: ela não é o quanto o valor até agora mudou.`)
  for (const def of METRICS) {
    const value = current[def.key] as number | null
    const prev = previous ? (previous[def.key] as number | null) : null
    const projection = def.volume ? projectMonth(value, current.period) : null
    // Volume parcial compara pela projeção (sem projeção, não compara); taxa compara direto.
    const varBase = def.volume && partial ? projection : value
    const goal = def.goalMetric ? goalByMetric.get(def.goalMetric) : undefined
    const attainment = goal ? goalAttainment(goal.metric_type, goal.current_value, goal.target_value) : null
    lines.push(
      [
        def.label,
        def.fmt(value),
        projection != null ? def.fmt(projection) : '—',
        def.fmt(prev),
        signed(variation(varBase, prev)),
        goal ? `${def.fmt(goal.target_value)} ("${goal.title}")` : 'sem meta',
        attainment != null ? `${attainment.toFixed(0)}%` : '—',
        def.lowerIsBetter ? 'sim' : 'não',
      ].join(' | '),
    )
  }
  if (partial && !canProject) {
    lines.push(
      `O mês começou há ${elapsed} dia(s): projeção e variação dos volumes (investimento, cliques, conversões, leads, vendas, receita) só a partir do ${MIN_PROJECTION_DAYS}º dia — não projete o mês, não diga que um volume subiu ou caiu e não classifique como RUIM um volume só por estar longe da meta do mês inteiro (classifique como NEUTRO: o mês mal começou). Taxas (CTR, CPC, CPA, ROAS) já podem ser comparadas, mas com poucos dias oscilam.`,
    )
  }
  if (current.salesSource === 'leads') lines.push('Vendas do mês atual: o cliente não informou "Vendas do mês"; o número é a contagem de leads marcados como Venda.')
  if (current.sales == null) lines.push('Vendas do mês atual ainda não informadas pelo cliente (e nenhum lead marcado como Venda): CPA, receita e ROAS ficam "—".')
  if (current.revenueEstimated) lines.push('Receita = ESTIMADA (vendas × ticket médio da ficha). Diga "receita estimada" ao citar.')
  if (current.agencyFee != null && current.agencyFeePending) {
    lines.push(`Mensalidade da agência do mês: ${brl(current.agencyFee)}, vence em ${brDate(current.agencyFeeDue)} e ainda NÃO entra no gasto do mês. Gasto total até agora (só investimento): ${brl(current.totalCost)}. Resultado estimado até agora (receita − gasto total): ${brl(current.estimatedResult)}. Ao citar, diga que a mensalidade entra a partir do vencimento.`)
  } else if (current.agencyFee != null) {
    lines.push(`Mensalidade da agência no mês: ${brl(current.agencyFee)}. Gasto total (investimento + mensalidade): ${brl(current.totalCost)}. Resultado estimado (receita − gasto total): ${brl(current.estimatedResult)}.`)
  }

  // Meses antes do início do acompanhamento (tudo zerado) não entram: listar
  // julho/agosto com R$ 0,00 parece queda, não "ainda não éramos a agência".
  const closed = months.slice(1)
  const hasData = (k: MonthKpis) => k.spend > 0 || k.leads > 0 || (k.sales ?? 0) > 0
  let end = closed.length
  while (end > 0 && !hasData(closed[end - 1])) end--
  const trackedMonths = closed.slice(0, end)
  if (trackedMonths.length < closed.length) {
    const start = trackedMonths.length > 0 ? trackedMonths[trackedMonths.length - 1].month : current.month
    lines.push(`\nAcompanhamento iniciado em ${monthLabel(start)}: não liste nem comente meses anteriores a esse (não há dados, não é queda).`)
  }
  if (trackedMonths.length > 0) {
    lines.push('\nMeses anteriores (fechados): mês | investimento | impressões | cliques | CTR | CPC | conversões | CPA | leads | custo por lead | vendas | receita | ROAS | mensalidade | resultado estimado')
    for (const k of trackedMonths) {
      lines.push(
        [monthLabel(k.month), brl(k.spend), num(k.impressions), num(k.clicks), pct(k.ctr), brl(k.cpc), num(k.conversions), brl(k.cpa), num(k.leads), brl(k.costPerLead), num(k.sales), brl(k.revenue), mult(k.roas), brl(k.agencyFee), brl(k.estimatedResult)].join(' | '),
      )
    }
  }

  const otherGoals = goals.filter((g) => !METRICS.some((def) => def.goalMetric === g.metric_type))
  if (otherGoals.length > 0) {
    lines.push('\nOutras metas do mês: meta | atual | alvo | atingimento | status')
    for (const g of otherGoals) {
      const a = goalAttainment(g.metric_type, g.current_value, g.target_value)
      lines.push(`"${g.title}" | ${g.current_value ?? '—'} | ${g.target_value ?? '—'} | ${a != null ? `${a.toFixed(0)}%` : '—'} | ${GOAL_STATUS_TEXT[g.status] ?? g.status}`)
    }
  }
  return lines.join('\n')
}

// ---------------------------------------------------------------- funil

export interface LabelTotals {
  novo: number
  qualificado: number
  agendado: number
  venda: number
  perdido: number
}

export type ConversionKind = 'leads' | 'vendas'

/** Funil do mês: impressão → clique → lead → qualificado → agendado → venda.
 * Qualificados/agendados vêm das etiquetas semanais (etapas acumuladas, mesma
 * regra do card "Etiquetas do WhatsApp"); sem etiquetas, ficam "—". Vendas =
 * informadas pelo cliente. Em e-commerce (conversão = compra) não há etapa de
 * lead: o funil é impressão → clique → compra. */
export function buildFunnelBlock(k: MonthKpis, labels: LabelTotals | null, kind: ConversionKind = 'leads'): string {
  const ctr: [string, number | null, string, number | null] = ['Cliques', k.clicks, 'CTR (clique ÷ impressão)', k.impressions > 0 ? (k.clicks / k.impressions) * 100 : null]
  if (kind === 'vendas') {
    const lines = [`Funil de ${monthLabel(k.month)} (e-commerce: a conversão é a compra; não há etapa de lead nem etiquetas): etapa | quantidade | taxa da etapa`]
    lines.push(`Impressões | ${num(k.impressions)} | —`)
    lines.push(`${ctr[0]} | ${num(ctr[1])} | ${ctr[2]}: ${pct(ctr[3])}`)
    lines.push(`Compras (conversões das campanhas) | ${num(k.conversions)} | clique → compra: ${pct(k.clicks > 0 ? (k.conversions / k.clicks) * 100 : null)}`)
    lines.push(`Vendas informadas pelo cliente | ${num(k.sales)} | —`)
    return lines.join('\n')
  }
  const qualificados = labels ? labels.qualificado + labels.agendado + labels.venda : null
  const agendados = labels ? labels.agendado + labels.venda : null
  const stages: Array<[string, number | null, string, number | null]> = [
    ['Impressões', k.impressions, '', null],
    ctr,
    ['Leads', k.leads, 'clique → lead', k.clicks > 0 ? (k.leads / k.clicks) * 100 : null],
    ['Qualificados', qualificados, 'lead → qualificado', qualificados != null && k.leads > 0 ? (qualificados / k.leads) * 100 : null],
    ['Agendados', agendados, 'qualificado → agendado', agendados != null && qualificados ? (agendados / qualificados) * 100 : null],
    ['Vendas', k.sales, 'lead → venda', k.sales != null && k.leads > 0 ? (k.sales / k.leads) * 100 : null],
  ]
  const lines = [`Funil de ${monthLabel(k.month)}: etapa | quantidade | taxa da etapa`]
  for (const [label, value, rateLabel, rate] of stages) {
    lines.push(`${label} | ${num(value)} | ${rateLabel ? `${rateLabel}: ${pct(rate)}` : '—'}`)
  }
  lines.push(`Agendado → venda: ${pct(k.sales != null && agendados ? (k.sales / agendados) * 100 : null)}`)
  if (!labels) lines.push('Sem etiquetas semanais registradas no mês: qualificados e agendados indisponíveis.')
  return lines.join('\n')
}

// ---------------------------------------------------------------- testes A/B

export interface AbVariant {
  name: string
  spend: number
  impressions: number
  clicks: number
  conversions: number
}

export interface AbTest {
  title: string
  testType: string
  startedOn: string
  minSpend: number | null
  variants: AbVariant[]
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000)
}

export function buildAbBlock(tests: AbTest[], today: string): string {
  if (tests.length === 0) return 'Nenhum teste A/B ativo.'
  const lines = ['Testes A/B ativos (últimos 30 dias por variante):']
  for (const t of tests) {
    lines.push(
      `- "${t.title}" (${TEST_TYPE_TEXT[t.testType] ?? t.testType}, rodando há ${daysBetween(t.startedOn, today)} dias${t.minSpend ? `, gasto mínimo por variante: ${brl(t.minSpend)}` : ''})`,
    )
    for (const v of t.variants) {
      lines.push(
        `  • ${v.name}: investimento ${brl(v.spend)}, CTR ${pct(v.impressions > 0 ? (v.clicks / v.impressions) * 100 : null)}, conversões ${num(v.conversions)}, custo por conversão ${brl(ratio(v.spend, v.conversions))}${t.minSpend && v.spend < t.minSpend ? ' (ainda abaixo do gasto mínimo)' : ''}`,
      )
    }
  }
  return lines.join('\n')
}

// ---------------------------------------------------------------- riscos (Auditora)

export type RiskSeverity = 'alta' | 'média' | 'baixa'

/** Pilar do Health Score que um risco ALTO derruba (−15). Sem pilar = o
 * risco não entra na nota (incidentes graves já contam no Relacionamento). */
export type HealthPillar = 'desempenho' | 'financeiro' | 'entrega'

export interface Risk {
  severity: RiskSeverity
  title: string
  evidence: string
  action: string
  pillar?: HealthPillar
}

/** Riscos altos que entram no Health Score (gravados em
 * `client_metric_cache.high_risks` pela rotina de métricas). */
export function healthRisks(risks: Risk[]): Array<{ title: string; pillar: HealthPillar }> {
  return risks.filter((r) => r.severity === 'alta' && r.pillar).map((r) => ({ title: r.title, pillar: r.pillar as HealthPillar }))
}

export interface CampaignDay {
  campaign: string
  date: string
  spend: number
  impressions: number
  clicks: number
  conversions: number
}

export interface AuditInput {
  today: string
  plan: string | null
  /** Últimos 7 dias, nível cliente. */
  last7: { spend: number; conversions: number; leads: number }
  /** Meta de custo por lead (metric_type 'cpl'). */
  cplGoal: number | null
  monthSpendToDate: number
  campaignDays: CampaignDay[] // últimos 21 dias
  overdueClientTasks: Array<{ title: string; due_date: string }>
  overdueManagerTasks: Array<{ title: string; due_date: string }>
  staleNewLeads: number // leads "Novo" com mais de 3 dias
  lastPublishedAnalysisAt: string | null
  abTests: AbTest[]
  openAlerts: Array<{ title: string; severity: string }>
  openIncidents: Array<{ title: string; severity: string }>
}

/** Verba de mídia incluída em cada plano (Anexo I do contrato). */
export const PLAN_MEDIA_LIMIT: Record<string, number> = { validacao: 15000, escala: 30000, dominacao: 90000 }
/** Frequência da Análise do Gestor por plano, em dias (contrato). */
export const PLAN_ANALYSIS_DAYS: Record<string, number> = { validacao: 30, escala: 15, dominacao: 7 }

const SEVERITY_ORDER: Record<RiskSeverity, number> = { alta: 0, média: 1, baixa: 2 }

function sumWindow(days: CampaignDay[], from: number, to: number, today: string) {
  const rows = days.filter((d) => {
    const age = daysBetween(d.date, today)
    return age >= from && age <= to
  })
  return rows.reduce(
    (acc, d) => ({ spend: acc.spend + d.spend, impressions: acc.impressions + d.impressions, clicks: acc.clicks + d.clicks, conversions: acc.conversions + d.conversions, days: acc.days + 1 }),
    { spend: 0, impressions: 0, clicks: 0, conversions: 0, days: 0 },
  )
}

/** Riscos detectados pelo código (a IA só ordena e explica). */
export function detectRisks(input: AuditInput): Risk[] {
  const risks: Risk[] = []
  const { today } = input

  // 1. Custo por lead dos últimos 7 dias acima da meta de custo por lead.
  const cpl7 = ratio(input.last7.spend, input.last7.leads)
  if (input.cplGoal && cpl7 != null && cpl7 > input.cplGoal * 1.2) {
    const over = ((cpl7 - input.cplGoal) / input.cplGoal) * 100
    risks.push({
      severity: over >= 40 ? 'alta' : 'média',
      title: 'Custo por lead acima da meta nos últimos 7 dias',
      pillar: 'desempenho',
      evidence: `Custo por lead de 7 dias ${brl(cpl7)} (${brl(input.last7.spend)} ÷ ${num(input.last7.leads)} leads) contra meta de ${brl(input.cplGoal)} (${over.toFixed(0)}% acima).`,
      action: 'Revisar as campanhas de maior gasto: pausar públicos e termos com custo alto e reforçar os que trazem leads abaixo da meta.',
    })
  }

  const byCampaign = new Map<string, CampaignDay[]>()
  for (const d of input.campaignDays) byCampaign.set(d.campaign, [...(byCampaign.get(d.campaign) ?? []), d])

  for (const [campaign, days] of byCampaign) {
    // Janelas contadas a partir do último dia com dado da campanha (a
    // sincronização real costuma terminar ontem, não hoje).
    const ref = days.reduce((max, d) => (d.date > max ? d.date : max), days[0].date)
    // 2. Conversões zeradas há 3 dias com gasto (sinal de pixel/conversão quebrada).
    const last3 = sumWindow(days, 0, 2, ref)
    const before = sumWindow(days, 3, 16, ref)
    if (last3.days >= 3 && last3.spend > 0 && last3.conversions === 0 && before.conversions > 0) {
      risks.push({
        severity: 'alta',
        title: `Conversões zeradas há 3 dias em "${campaign}"`,
        pillar: 'desempenho',
        evidence: `${brl(last3.spend)} investidos nos últimos 3 dias com 0 conversões; nos 14 dias anteriores foram ${num(before.conversions)}.`,
        action: 'Conferir o pixel/tag de conversão (modo Visualizar do Tag Manager e diagnóstico do Gerenciador) antes de mexer na campanha.',
      })
    }

    // 3. Fadiga (por campanha): CTR caindo 2 semanas seguidas com investimento estável.
    const w1 = sumWindow(days, 0, 6, ref)
    const w2 = sumWindow(days, 7, 13, ref)
    const w3 = sumWindow(days, 14, 20, ref)
    const ctr = (w: typeof w1) => (w.impressions > 0 ? (w.clicks / w.impressions) * 100 : null)
    const [c1, c2, c3] = [ctr(w1), ctr(w2), ctr(w3)]
    if (
      c1 != null && c2 != null && c3 != null &&
      w1.impressions >= 1000 && w3.impressions >= 1000 &&
      c1 < c2 && c2 < c3 && c1 <= c3 * 0.8 &&
      w3.spend > 0 && w1.spend >= w3.spend * 0.7 && w1.spend <= w3.spend * 1.3
    ) {
      risks.push({
        severity: 'média',
        title: `Sinal de fadiga em "${campaign}"`,
        evidence: `CTR caiu 2 semanas seguidas com investimento estável: ${pct(c3)} → ${pct(c2)} → ${pct(c1)} (${(((c1 - c3) / c3) * 100).toFixed(0)}%).`,
        action: 'Renovar os criativos dessa campanha (novo gancho ou formato) e acompanhar o CTR na semana seguinte.',
      })
    }
  }

  // 4. Tarefas atrasadas.
  if (input.overdueClientTasks.length > 0) {
    const oldest = [...input.overdueClientTasks].sort((a, b) => a.due_date.localeCompare(b.due_date))[0]
    risks.push({
      severity: input.overdueClientTasks.length >= 3 || daysBetween(oldest.due_date, today) > 7 ? 'alta' : 'média',
      title: 'Tarefas do cliente atrasadas',
      pillar: 'entrega',
      evidence: `${input.overdueClientTasks.length} tarefa(s) atrasada(s); a mais antiga: "${oldest.title}" (prazo ${brDate(oldest.due_date)}, ${daysBetween(oldest.due_date, today)} dias).`,
      action: 'Cobrar o cliente com o prazo novo e registrar nos Comentários o que está travado por isso.',
    })
  }
  if (input.overdueManagerTasks.length > 0) {
    risks.push({
      severity: 'média',
      title: 'Tarefas da operação atrasadas',
      evidence: `${input.overdueManagerTasks.length} tarefa(s) do Kanban atrasada(s): ${input.overdueManagerTasks.slice(0, 3).map((t) => `"${t.title}"`).join(', ')}.`,
      action: 'Repriorizar no Kanban e atualizar os prazos.',
    })
  }

  // 5. Ritmo de verba x limite do plano.
  const limit = PLAN_MEDIA_LIMIT[input.plan ?? '']
  // Projeção do módulo único: gasto até hoje + ritmo dos últimos 7 dias, e só
  // a partir do 7º dia do mês (antes disso não se projeta).
  const monthNow = monthPeriod(today, today)
  const dailyPace = input.last7.spend / 7
  const projection = projectedMonthSpend(input.monthSpendToDate, input.last7.spend, monthNow)
  const d = monthNow.daysElapsed
  if (limit && projection != null && input.monthSpendToDate > 0 && projection > limit) {
    risks.push({
      severity: 'alta',
      title: 'Verba do mês projeta passar do limite do plano',
      pillar: 'financeiro',
      evidence: `${brl(input.monthSpendToDate)} investidos até o dia ${d}; no ritmo dos últimos 7 dias (${brl(dailyPace)}/dia) o mês fecha em ${brl(projection)}, acima da verba incluída de ${brl(limit)}.`,
      action: 'Pedir a aprovação prévia do cliente para o aumento de verba (modificador do contrato) ou reduzir o orçamento diário.',
    })
  }

  // 6. Leads parados em "Novo".
  if (input.staleNewLeads > 0) {
    risks.push({
      severity: input.staleNewLeads >= 10 ? 'alta' : input.staleNewLeads >= 3 ? 'média' : 'baixa',
      title: 'Leads parados em "Novo"',
      pillar: 'desempenho',
      evidence: `${input.staleNewLeads} lead(s) com status Novo há mais de 3 dias.`,
      action: 'Confirmar com o cliente se esses leads foram atendidos e se as Etiquetas da semana estão em dia.',
    })
  }

  // 7. Análise do Gestor fora do prazo do plano.
  const cadence = PLAN_ANALYSIS_DAYS[input.plan ?? '']
  if (cadence) {
    const since = input.lastPublishedAnalysisAt ? daysBetween(input.lastPublishedAnalysisAt.slice(0, 10), today) : null
    if (since == null || since > cadence + 3) {
      risks.push({
        severity: 'média',
        title: 'Análise do Gestor do período não publicada',
        evidence:
          since == null
            ? 'Nenhuma Análise do Gestor publicada para este cliente.'
            : `Última Análise do Gestor publicada há ${since} dias; o plano pede uma a cada ${cadence} dias.`,
        action: 'Publicar a Análise do Gestor do período (relatório do contrato, item 4.2-VI).',
      })
    }
  }

  // 8. Teste A/B rodando há mais de 30 dias sem decisão.
  for (const t of input.abTests) {
    const running = daysBetween(t.startedOn, today)
    if (running > 30) {
      risks.push({
        severity: 'média',
        title: `Teste A/B sem decisão: "${t.title}"`,
        evidence: `Rodando há ${running} dias (${TEST_TYPE_TEXT[t.testType] ?? t.testType}) sem vencedor definido.`,
        action: 'Comparar as variantes, escolher a vencedora e encerrar o teste (ou registrar por que continua).',
      })
    }
  }

  // Alertas e incidentes em aberto.
  const serious = (s: string) => s === 'high' || s === 'critical'
  if (input.openIncidents.length > 0) {
    risks.push({
      severity: input.openIncidents.some((i) => serious(i.severity)) ? 'alta' : 'média',
      title: 'Incidentes em aberto',
      evidence: input.openIncidents.slice(0, 3).map((i) => `"${i.title}" (${i.severity})`).join(', '),
      action: 'Resolver ou atualizar o andamento em Incidentes e Alertas.',
    })
  }
  const seriousAlerts = input.openAlerts.filter((a) => serious(a.severity))
  if (seriousAlerts.length > 0) {
    risks.push({
      severity: 'média',
      title: 'Alertas graves sem tratar',
      evidence: seriousAlerts.slice(0, 3).map((a) => `"${a.title}" (${a.severity})`).join(', '),
      action: 'Tratar e marcar como resolvidos em Incidentes e Alertas.',
    })
  }

  return risks.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
}

export function buildRiskBlock(risks: Risk[]): string {
  if (risks.length === 0) return 'Nenhum risco detectado pelas verificações automáticas.'
  return [
    `Riscos detectados pelas verificações automáticas (${risks.length}), já ordenados por gravidade:`,
    ...risks.map((r, i) => `${i + 1}. [${r.severity}] ${r.title}\n   Evidência: ${r.evidence}\n   Ação sugerida: ${r.action}`),
  ].join('\n')
}
