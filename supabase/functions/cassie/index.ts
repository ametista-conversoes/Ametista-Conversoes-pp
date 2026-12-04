// Ametista Conversões — Fase 7.1: Cassie IA (chat do portal do
// cliente e da Central de Informações do Cliente no portal do
// gestor), via API da OpenAI.
//
// Como usar: cole este arquivo inteiro no painel do Supabase, em
// Edge Functions > (nome real da função nesse projeto, ver abaixo) >
// editar código > Deploy. A verificação automática de JWT precisa
// estar DESLIGADA nas configurações da função — mesmo que só o nosso
// próprio front-end chame essa rota, o navegador manda um pedido
// "preflight" (OPTIONS) sem o token de login antes da chamada de
// verdade, e o Supabase bloqueia esse preflight se a verificação
// automática estiver ligada. A autenticação de quem chama já é feita
// na mão aqui dentro (ver `requireCassieCaller`), igual a função
// "integrations" já faz.
//
// Nomes reais nesse projeto (podem não bater com os "certos" por
// causa de como foram criados no painel — ver src/lib/cassie.ts):
//   Função: CASSIE
//   Segredo da OpenAI: Openai_api_key
//
// Segredo que essa função espera encontrar configurado (Edge
// Functions > Secrets), além dos que o Supabase já injeta sozinho em
// toda função (SUPABASE_URL, SUPABASE_ANON_KEY,
// SUPABASE_SERVICE_ROLE_KEY):
//   Openai_api_key — gerada em platform.openai.com, colada direto aqui
//                     (nunca no código, nunca no chat com o Claude).
//
// Rotas:
//   POST .../CASSIE/chat   { client_id?: string, message: string, mode: CassieMode }
//   client_id só é obrigatório (e só é respeitado) quando quem chama é
//   admin/gestor — um cliente sempre conversa sobre o próprio client_id,
//   ignorando qualquer client_id que venha no corpo.
//
//   POST .../CASSIE/persuasive-copy   { client_id: string, connection_id?: string, message: string }
//   Fase 8.4/8.4b ("Comunicação Persuasiva", aba de Públicos-Alvo) —
//   só admin/gestor; conversa persistida (persuasive_copy_messages,
//   mesmo espírito de cassie_messages) que gera/ajusta headlines e
//   textos de anúncio a partir das respostas abertas (texto livre) dos
//   Google Forms conectados do cliente. connection_id opcional
//   restringe a um formulário só; sem ele, usa todos os Google Forms
//   conectados do cliente (e a conversa fica separada por essa mesma
//   combinação de cliente+formulário). O botão "Gerar sugestões com
//   IA" do front-end manda uma message fixa por essa mesma rota.
//
//   POST .../CASSIE/suggest-analysis-draft   { client_id: string, plan: string, tipo: string, period_start: string, period_end: string }
//   Fase 48.10 ("Sugerir rascunho" na Análise do Gestor) — só
//   admin/gestor; rota dedicada, de 1 tiro, sem histórico persistido
//   (reaproveita buildClientContext, o mesmo contexto do /chat). Devolve
//   { draft: {...} } com as chaves de texto do formulário de Análise do
//   Gestor (resumo/diagnóstico/etc + os campos específicos do
//   plano/tipo pedido) pro front-end preencher via form.setValue — a
//   Cassie nunca salva nem publica nada aqui, só sugere.

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { sanitizeOpenAnswers, usageCost, type ModelConfig, type OpenAIUsage, type UsageNumbers } from './openai-usage.ts'
import {
  formatMonthKpis,
  buildAbBlock,
  buildAnalystBlock,
  buildFunnelBlock,
  type ConversionKind,
  buildRiskBlock,
  detectRisks,
  monthKpis,
  type AbTest,
  type AbVariant,
  type AuditInput,
  type GoalRow,
  type LabelTotals,
  type MonthKpis,
  type MonthTotals,
} from './context.ts'

// Fase 64: o modelo de cada modo/uso vem da tabela `cassie_model_config`
// (migration-111) — nenhum nome de modelo fica escrito aqui.
const HISTORY_LIMIT = 20 // últimas mensagens incluídas como contexto, pra não deixar a conversa cara conforme cresce

// Restrito a uma lista de domínios conhecidos — antes era '*' (qualquer
// site podia chamar), trocado ao publicar o app de verdade. Inclui
// localhost:5173 pelo mesmo motivo documentado em integrations/index.ts
// (Fase 44): não existe deploy separado desta função pra "ambiente de
// teste", todo teste ao vivo chama este mesmo backend de produção a
// partir do navegador local.
const ALLOWED_ORIGINS = new Set(['https://ametistaconversoes.app', 'http://localhost:5173'])
const DEFAULT_ORIGIN = 'https://ametistaconversoes.app'

function resolveAllowedOrigin(req: Request): string {
  const origin = req.headers.get('origin')
  return origin && ALLOWED_ORIGINS.has(origin) ? origin : DEFAULT_ORIGIN
}

const corsHeaders = {
  'Access-Control-Allow-Origin': DEFAULT_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function getServiceClient() {
  return createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
}

// Fase 21.1: além do console.error (visível só em Edge Functions >
// Logs), grava em error_logs pra aparecer em /errors no Portal
// Gestor. Nunca lança — logging não pode virar uma fonte nova de erro.
async function logServerError(functionName: string, context: string, error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : JSON.stringify(error)
  try {
    await getServiceClient()
      .from('error_logs')
      .insert({
        source: 'edge_function',
        function_name: functionName,
        message: `${context}: ${message}`,
        stack: error instanceof Error ? (error.stack ?? null) : null,
        context: error instanceof Error ? null : (error ?? null),
      })
  } catch (err) {
    console.error(`[${functionName}] não foi possível gravar em error_logs:`, err)
  }
}

// Fase 20.1: nunca devolver error.message bruto (Postgres/OpenAI) pro
// navegador — loga o erro completo no servidor (visível em Edge
// Functions > Logs no painel do Supabase) e devolve só uma mensagem
// genérica pro cliente.
async function dbErrorResponse(context: string, error: { message: string }) {
  console.error(`[cassie] ${context}:`, error)
  await logServerError('cassie', context, error)
  return jsonResponse({ error: 'Erro ao acessar o banco de dados. Tente novamente.' }, 500)
}

async function openaiErrorResponse(context: string, body: unknown) {
  console.error(`[cassie] ${context} — erro da OpenAI:`, body)
  await logServerError('cassie', `${context} — erro da OpenAI`, body)
  return jsonResponse({ error: 'Erro ao consultar a IA. Tente novamente.' }, 502)
}

// Fase 46 — rate limiting por usuário: a Cassie chama a OpenAI (custo
// real por mensagem) e qualquer cliente/admin/gestor autenticado
// consegue chamar `/chat` sem nenhum limite hoje. Contador vive no
// Postgres (`check_rate_limit`, migration-083) porque não há memória
// confiável compartilhada entre invocações do Deno.
async function checkRateLimit(userId: string, bucket: string, windowSeconds: number, maxHits: number): Promise<boolean> {
  const { data: allowed, error } = await getServiceClient().rpc('check_rate_limit', {
    p_user_id: userId,
    p_bucket: bucket,
    p_window_seconds: windowSeconds,
    p_max_hits: maxHits,
  })
  if (error) {
    await logServerError('cassie', `checkRateLimit: ${bucket}`, error)
    return true // fail-open — um problema de infra aqui não pode derrubar tráfego real
  }
  return allowed === true
}

async function enforceRateLimit(
  userId: string,
  checks: Array<{ bucket: string; windowSeconds: number; maxHits: number }>,
): Promise<Response | null> {
  for (const c of checks) {
    const ok = await checkRateLimit(userId, c.bucket, c.windowSeconds, c.maxHits)
    if (!ok) return jsonResponse({ error: 'Muitas requisições. Aguarde um pouco antes de tentar de novo.' }, 429)
  }
  return null
}

type CassieMode = 'assistente' | 'analista' | 'consultora' | 'auditora'
const CASSIE_MODES: CassieMode[] = ['assistente', 'analista', 'consultora', 'auditora']

// Quantos modos cada plano libera pro cliente (Fase 7 — especificação
// original; Fase 11b — Dominação passou a liberar os 4, antes faltava
// "auditora"). Admin/gestor sempre veem os 4, independente de plano,
// porque não estão presos ao plano de um cliente específico.
const PLAN_MODES: Record<string, CassieMode[]> = {
  validacao: ['assistente'],
  escala: ['assistente', 'analista'],
  dominacao: ['assistente', 'analista', 'consultora', 'auditora'],
}

function allowedModes(role: string, plan: string | null): CassieMode[] {
  if (role === 'admin' || role === 'gestor') return CASSIE_MODES
  return PLAN_MODES[plan ?? ''] ?? ['assistente']
}

async function requireCassieCaller(
  req: Request,
): Promise<{ userId: string; role: string; ownClientId: string | null } | Response> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return jsonResponse({ error: 'Não autenticado' }, 401)

  const anonClient = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '')
  const { data: userData, error: userError } = await anonClient.auth.getUser(token)
  if (userError || !userData.user) return jsonResponse({ error: 'Sessão inválida' }, 401)

  const supabase = getServiceClient()
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, client_id')
    .eq('id', userData.user.id)
    .single()
  if (profileError || !profile) return jsonResponse({ error: 'Perfil não encontrado' }, 403)
  if (profile.role !== 'cliente' && profile.role !== 'admin' && profile.role !== 'gestor') {
    return jsonResponse({ error: 'Não autorizado' }, 403)
  }
  return { userId: userData.user.id, role: profile.role as string, ownClientId: profile.client_id as string | null }
}

// Frase fixa usada quando a pergunta foge do escopo da Cassie — o
// front-end (src/lib/cassie-modes.ts) detecta esse texto exato pra
// exibir a bolha com estilo de alerta. Se mudar aqui, mudar lá também.
const OUT_OF_SCOPE_REPLY = 'Isso foge do que posso te ajudar por aqui — vou encaminhar para o atendimento humano da agência.'

const SYSTEM_PROMPT_BASE = `Você é a Cassie, a assistente de IA da Ametista Conversões, uma agência de marketing de performance.
Responda sempre em português do Brasil, de forma clara e direta.
Use só os dados do bloco fornecido abaixo — não invente números; se não tiver o dado, diga que não tem essa informação.
Não fale sobre outros clientes da agência que não o descrito no bloco abaixo.
Se a pergunta não tiver nenhuma relação com marketing, tráfego pago, desempenho ou a gestão do projeto/conta desse cliente, responda EXATAMENTE e só isso, sem mais nada: "${OUT_OF_SCOPE_REPLY}"`

// Fase 64, Parte 3 — cada modo com o seu papel e os seus dados (ver
// `buildModeContext`). Os números chegam prontos, calculados pelo código
// (context.ts) com as fórmulas do dashboard: a IA nunca calcula.
const NO_MATH_RULE =
  'Os números do bloco de dados já foram calculados pelo sistema com as mesmas fórmulas do dashboard. Use-os EXATAMENTE como estão escritos (mesmo valor e formato). NUNCA calcule, some, divida, arredonde de outro jeito ou estime um número que não esteja no bloco; se o número pedido não estiver lá, diga que não tem esse dado.'

const MODE_INSTRUCTIONS: Record<CassieMode, string> = {
  assistente: `Modo Assistente: explique conceitos de marketing digital e tráfego pago (CPA, CTR, remarketing, funil, pixel, ROAS...) em linguagem simples, com exemplos genéricos, em poucas frases.
Seja tecnicamente exato: use a definição e a fórmula oficial das plataformas de anúncio (ex.: CTR = cliques ÷ impressões; CPC = investimento ÷ cliques, e clique não é o mesmo que visita ao site).
Termine com uma dica prática curta de como usar esse conceito no dia a dia.
Você NÃO tem acesso aos números da conta deste cliente. Nunca cite, estime ou invente números da conta (investimento, leads, CPA, ROAS, vendas, resultados).
Se a pergunta for sobre os números ou resultados da conta, explique o conceito em uma frase, diga onde ver o número no aplicativo (Dashboard) e ensine como o cliente mesmo julga se está bom (ex.: comparar com a meta, com o mês anterior ou com o quanto aquele resultado vale para o negócio). Não diga "não tenho acesso"; diga com naturalidade que o número fica no Dashboard.
Só mencione o modo Analista (plano Escala) quando o cliente pedir explicitamente uma análise, interpretação ou diagnóstico dos números dele — no máximo uma frase, sem tom de venda.
Se perguntarem o que a agência fez na conta (tarefas, otimizações, andamento), indique a aba Projeto (andamento e atividades), a "Análise do Gestor" no Dashboard, a aba Relatórios ou a aba Comentários para falar com o gestor. Não indique o Dashboard de números para isso.
Se perguntarem qual é um valor "bom" ou "normal" de uma métrica (CPA, CPL, CTR, custo por paciente...), não dê faixa de mercado nem número de referência; ensine a calcular o limite do próprio negócio. Para CPA: CPA máximo = valor médio de uma venda × margem; custo por lead máximo = CPA máximo ÷ quantos leads são precisos para fechar uma venda. Mostre a conta com números de exemplo claramente hipotéticos ("por exemplo, se um tratamento vale R$ 1.000...").`,
  analista: `Modo Analista: responda sobre os números da conta usando só o bloco "Números do cliente".
${NO_MATH_RULE}
Para cada número relevante à pergunta, classifique como BOM, RUIM ou NEUTRO e justifique em uma frase pela meta (coluna "atingimento") e pela variação contra o mês anterior (nos volumes do mês parcial a variação já usa a projeção do mês). Em métricas marcadas "menor é melhor = sim", subir é ruim.
Seja objetivo: número, classificação e o porquê.`,
  consultora: `Modo Consultora: encontre o principal gargalo do funil (impressão → clique → lead → qualificado → agendado → venda) usando o funil, as metas e os testes A/B do bloco de dados.
${NO_MATH_RULE}
Compare as taxas de cada etapa entre si e com o mês anterior; use como referência geral de mercado (só para orientar): CTR 1–2% em redes sociais e 3–6% em pesquisa; clique → lead 5–15%; lead → venda depende do ticket, mas abaixo de 5% costuma indicar problema de atendimento ou oferta. Essas faixas servem só para você se orientar: não as cite na resposta — a evidência são apenas os números do bloco (mês atual, mês anterior e metas).
Responda sempre neste formato:
Gargalo: (a etapa)
Evidência: (os números do bloco que comprovam, citados exatamente)
Ações: (até 3 ações concretas e específicas, numeradas)`,
  auditora: `Modo Auditora: aponte os riscos da conta usando a lista "Riscos detectados" do bloco de dados, que já vem ordenada por gravidade.
${NO_MATH_RULE}
Responda com a lista na mesma ordem: para cada risco, a gravidade, a evidência (com os números exatamente como estão) e a ação recomendada (pode deixar a ação mais específica com base no restante do bloco).
Não acrescente riscos que não estejam na lista. Se a lista estiver vazia, diga que as verificações automáticas não encontraram riscos e cite o ponto de atenção mais relevante do funil, sem chamá-lo de risco.`,
}

interface ClientContextRow {
  name: string
  company: string | null
  plan: string | null
  health_score: number | null
  leads_to_close: number | null
  average_ticket: number | null
}

async function fetchClient(supabase: SupabaseClient, clientId: string): Promise<ClientContextRow | null> {
  const { data } = await supabase
    .from('clients')
    .select('name, company, plan, health_score, leads_to_close, average_ticket')
    .eq('id', clientId)
    .single()
  return data as ClientContextRow | null
}

// Fase 50 (achado durante o roteiro de demonstração): `projects.cpa/
// roas/ctr/spend/revenue` só têm valor quando alguém edita manualmente
// ("editar manualmente" no projeto) — nenhum fluxo real de sincronização
// (`integrations/index.ts: syncConnection`) grava neles, e o mesmo vale
// pra `performance_snapshots.revenue/roas/ctr`. Ler essas colunas direto
// fazia a Cassie responder "R$0,00"/"não informado" pra QUALQUER
// cliente (demo ou real). Os 4 helpers abaixo replicam a MESMA fórmula
// que a tela usa (`computeRevenueFromLeads`/`computeRoas`/
// `computeRateMetrics` em src/lib/metrics.ts, e o `autoRevenue` de
// src/components/project/ProjectDetailDialog.tsx) — Deno não importa
// código do frontend (paths `@/*` do Vite), por isso duplicado aqui;
// qualquer mudança nessas fórmulas no front precisa ser espelhada aqui.
function computeAutoRevenue(
  conversions: number,
  conversionType: string | null,
  leadsToClose: number | null,
  averageTicket: number | null,
): number | null {
  if (averageTicket == null) return null
  if (conversionType === 'vendas') return conversions * averageTicket
  if (!leadsToClose || leadsToClose <= 0) return null
  return (conversions / leadsToClose) * averageTicket
}

function computeRoas(revenue: number | null, spend: number): number | null {
  return revenue != null && spend > 0 ? revenue / spend : null
}

function computeCtr(clicks: number, impressions: number): number | null {
  return impressions > 0 ? (clicks / impressions) * 100 : null
}

function computeCpa(spend: number, conversions: number): number | null {
  return conversions > 0 ? spend / conversions : null
}

interface CampaignTotals {
  spend: number
  clicks: number
  impressions: number
  conversions: number
}

const emptyTotals = (): CampaignTotals => ({ spend: 0, clicks: 0, impressions: 0, conversions: 0 })

/** Spend/clicks/impressions/conversões de cada projeto, somados a partir
 * das campanhas vinculadas (`project_campaign_links` ->
 * `campaign_performance_snapshots`, últimos 30 dias) — mesma fonte que
 * `useCampaignPerformance` usa no Portal Gestor, nunca as colunas cruas
 * de `projects`. */
async function fetchProjectMetrics(
  supabase: SupabaseClient,
  projectIds: string[],
  since: string,
): Promise<Map<string, CampaignTotals>> {
  const projectMetrics = new Map<string, CampaignTotals>()
  if (projectIds.length === 0) return projectMetrics

  const { data: links } = await supabase
    .from('project_campaign_links')
    .select('project_id, connection_id, external_campaign_id')
    .in('project_id', projectIds)
  const linkList = links ?? []
  if (linkList.length === 0) return projectMetrics

  const connectionIds = Array.from(new Set(linkList.map((l) => l.connection_id)))
  const { data: campaignSnapshots } = await supabase
    .from('campaign_performance_snapshots')
    .select('connection_id, external_campaign_id, spend, clicks, impressions, conversions')
    .in('connection_id', connectionIds)
    .gte('snapshot_date', since)

  const byCampaignKey = new Map<string, CampaignTotals>()
  for (const s of campaignSnapshots ?? []) {
    const key = `${s.connection_id}|${s.external_campaign_id}`
    const acc = byCampaignKey.get(key) ?? emptyTotals()
    acc.spend += s.spend ?? 0
    acc.clicks += s.clicks ?? 0
    acc.impressions += s.impressions ?? 0
    acc.conversions += s.conversions ?? 0
    byCampaignKey.set(key, acc)
  }

  for (const link of linkList) {
    const campaignTotals = byCampaignKey.get(`${link.connection_id}|${link.external_campaign_id}`)
    if (!campaignTotals) continue
    const acc = projectMetrics.get(link.project_id) ?? emptyTotals()
    acc.spend += campaignTotals.spend
    acc.clicks += campaignTotals.clicks
    acc.impressions += campaignTotals.impressions
    acc.conversions += campaignTotals.conversions
    projectMetrics.set(link.project_id, acc)
  }
  return projectMetrics
}

async function buildClientContext(supabase: SupabaseClient, client: ClientContextRow | null, clientId: string): Promise<string> {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const [{ data: projects }, { data: tasks }, { data: snapshots }, { data: meetings }, { data: goals }, { data: comments }] =
    await Promise.all([
      supabase.from('projects').select('id, title, status, conversion_type, channel, revenue').eq('client_id', clientId),
      supabase.from('tasks').select('title, status, due_date, priority').eq('client_id', clientId),
      supabase
        .from('performance_snapshots')
        .select('spend, clicks, impressions, conversions')
        .eq('client_id', clientId)
        .gte('snapshot_date', since),
      supabase.from('meetings').select('title, date, status, cancellation_reason').eq('client_id', clientId).order('date', { ascending: false }).limit(10),
      supabase
        .from('smart_goals')
        .select('title, metric_type, target_value, current_value, target_date, status')
        .eq('client_id', clientId)
        .limit(10),
      supabase
        .from('comments')
        .select('title, content, author_role, created_at')
        .eq('client_id', clientId)
        .eq('entity_type', 'general')
        .order('created_at', { ascending: false })
        .limit(10),
    ])

  const projectList = projects ?? []
  const projectMetrics = await fetchProjectMetrics(
    supabase,
    projectList.map((p) => p.id),
    since,
  )
  const revenueOf = (p: (typeof projectList)[number]): number | null => {
    const m = projectMetrics.get(p.id)
    const autoRevenue = computeAutoRevenue(m?.conversions ?? 0, p.conversion_type, client?.leads_to_close ?? null, client?.average_ticket ?? null)
    return p.revenue ?? autoRevenue
  }

  const lines: string[] = []

  lines.push(`Cliente: ${client?.name ?? 'desconhecido'}${client?.company ? ` (${client.company})` : ''}`)
  lines.push(`Plano: ${client?.plan ?? 'não informado'} · Health score: ${client?.health_score ?? 'não informado'}`)

  if (projectList.length > 0) {
    lines.push('\nProjetos (últimos 30 dias):')
    for (const p of projectList) {
      const m = projectMetrics.get(p.id) ?? emptyTotals()
      const revenue = revenueOf(p)
      const cpa = computeCpa(m.spend, m.conversions)
      const ctr = computeCtr(m.clicks, m.impressions)
      const roas = computeRoas(revenue, m.spend)
      lines.push(
        `- "${p.title}" (${p.status}, canal: ${p.channel ?? 'não informado'}) — CPA: ${cpa?.toFixed(2) ?? '—'}, ROAS: ${roas?.toFixed(2) ?? '—'}, CTR: ${ctr != null ? `${ctr.toFixed(2)}%` : '—'}, gasto: ${m.spend.toFixed(2)}, receita estimada: ${revenue != null ? revenue.toFixed(2) : '—'}, conversões: ${m.conversions}`,
      )
    }
    const totalConversions = projectList.reduce((sum, p) => sum + (projectMetrics.get(p.id)?.conversions ?? 0), 0)
    lines.push(`Conversões (total, últimos 30 dias, somando todos os projetos): ${totalConversions}`)
  } else {
    lines.push('\nSem projetos cadastrados.')
  }

  const today = new Date().toISOString().slice(0, 10)
  const allTasks = tasks ?? []
  const doneTasks = allTasks.filter((t) => t.status === 'done')
  const overdueTasks = allTasks.filter((t) => t.status !== 'done' && t.due_date && t.due_date < today)
  const openTasks = allTasks.filter((t) => t.status !== 'done' && (!t.due_date || t.due_date >= today))
  lines.push(`\nTarefas: ${doneTasks.length} concluídas, ${openTasks.length} em aberto, ${overdueTasks.length} atrasadas.`)
  if (overdueTasks.length > 0) {
    lines.push('Atrasadas: ' + overdueTasks.map((t) => `"${t.title}"`).join(', '))
  }

  const meetingList = meetings ?? []
  if (meetingList.length > 0) {
    lines.push('\nReuniões:')
    for (const m of meetingList) {
      lines.push(
        `- "${m.title}" em ${m.date ?? 'data não definida'} (${m.status})${m.cancellation_reason ? ` — cancelada: ${m.cancellation_reason}` : ''}`,
      )
    }
  } else {
    lines.push('\nSem reuniões registradas.')
  }

  const goalList = goals ?? []
  if (goalList.length > 0) {
    lines.push('\nMetas SMART:')
    for (const g of goalList) {
      lines.push(
        `- "${g.title}" (${g.metric_type ?? 'métrica não definida'}): ${g.current_value ?? 0} de ${g.target_value ?? '—'} — status: ${g.status}${g.target_date ? `, prazo: ${g.target_date}` : ''}`,
      )
    }
  } else {
    lines.push('\nSem metas SMART cadastradas.')
  }

  const commentList = comments ?? []
  if (commentList.length > 0) {
    lines.push('\nComentários recentes:')
    for (const c of commentList) {
      lines.push(`- (${c.author_role ?? '—'}) ${c.title ? `"${c.title}": ` : ''}${c.content}`)
    }
  } else {
    lines.push('\nSem comentários registrados.')
  }

  const snapshotList = snapshots ?? []
  if (snapshotList.length > 0) {
    const totalSpend = snapshotList.reduce((sum, s) => sum + (s.spend ?? 0), 0)
    const totalClicks = snapshotList.reduce((sum, s) => sum + (s.clicks ?? 0), 0)
    const totalImpressions = snapshotList.reduce((sum, s) => sum + (s.impressions ?? 0), 0)
    // Receita total = soma da receita já calculada por projeto acima —
    // nunca uma 2ª fórmula agregada à parte (evita 2 contas diferentes
    // pro mesmo número).
    const totalRevenue = projectList.reduce((sum, p) => sum + (revenueOf(p) ?? 0), 0)
    const ctr = computeCtr(totalClicks, totalImpressions)
    const roas = computeRoas(totalRevenue, totalSpend)
    lines.push(
      `\nÚltimos 30 dias: gasto total ${totalSpend.toFixed(2)}, receita estimada total ${totalRevenue.toFixed(2)}, ROAS ${roas?.toFixed(2) ?? '—'}, CTR ${ctr != null ? `${ctr.toFixed(2)}%` : '—'}.`,
    )
  } else {
    lines.push('\nSem dados de desempenho sincronizados nos últimos 30 dias.')
  }

  return lines.join('\n')
}

type ResponseOutputItem = { type: string; role?: string; content?: Array<{ type: string; text?: string }> }

function extractReplyText(data: Record<string, unknown>): string {
  const output = (data.output ?? []) as ResponseOutputItem[]
  const messages = output.filter((item) => item.type === 'message' && item.role === 'assistant')
  const parts: string[] = []
  for (const message of messages) {
    for (const block of message.content ?? []) {
      if (block.type === 'output_text' && block.text) parts.push(block.text)
    }
  }
  return parts.join('\n').trim()
}

// ---------------------------------------------------------------------------
// Fase 64, Parte 3 — dados de cada modo. Assistente: nenhum número da conta.
// Analista: números do mês (atual × anterior × metas) + meses fechados.
// Consultora: + funil com etiquetas + testes A/B. Auditora: + riscos
// detectados pelo código.

/** Hoje no fuso de Brasília (YYYY-MM-DD). */
function todayBrt(): string {
  return new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10)
}

function isoDaysAgo(today: string, days: number): string {
  return new Date(Date.parse(`${today}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)
}

async function fetchMonthKpis(supabase: SupabaseClient, clientId: string): Promise<MonthKpis[]> {
  const { data, error } = await supabase.rpc('cassie_monthly_kpis', { p_client_id: clientId, p_months: 6 })
  if (error) {
    await logServerError('cassie', 'fetchMonthKpis', error)
    return []
  }
  return ((data ?? []) as MonthTotals[]).map((row) =>
    monthKpis({
      ...row,
      spend: Number(row.spend),
      impressions: Number(row.impressions),
      clicks: Number(row.clicks),
      conversions: Number(row.conversions),
      leads: Number(row.leads),
      average_ticket: row.average_ticket != null ? Number(row.average_ticket) : null,
    }),
  )
}

async function fetchGoals(supabase: SupabaseClient, clientId: string): Promise<GoalRow[]> {
  const { data } = await supabase
    .from('smart_goals')
    .select('title, metric_type, target_value, current_value, status, target_date')
    .eq('client_id', clientId)
    .neq('status', 'completed')
    .limit(20)
  return ((data ?? []) as GoalRow[]).map((g) => ({
    ...g,
    target_value: g.target_value != null ? Number(g.target_value) : null,
    current_value: g.current_value != null ? Number(g.current_value) : null,
  }))
}

/** Etiquetas semanais do mês (a semana conta no mês da sua sexta). */
async function fetchMonthLabels(supabase: SupabaseClient, clientId: string, month: string): Promise<LabelTotals | null> {
  const { data } = await supabase
    .from('client_weekly_labels')
    .select('week_start, novo, qualificado, agendado, venda, perdido')
    .eq('client_id', clientId)
    .gte('week_start', isoDaysAgo(month, 6))
    .lte('week_start', isoDaysAgo(month, -31))
  const weeks = ((data ?? []) as Array<LabelTotals & { week_start: string }>).filter(
    (w) => `${isoDaysAgo(w.week_start, -4).slice(0, 7)}-01` === month,
  )
  if (weeks.length === 0) return null
  return weeks.reduce(
    (acc, w) => ({
      novo: acc.novo + w.novo,
      qualificado: acc.qualificado + w.qualificado,
      agendado: acc.agendado + w.agendado,
      venda: acc.venda + w.venda,
      perdido: acc.perdido + w.perdido,
    }),
    { novo: 0, qualificado: 0, agendado: 0, venda: 0, perdido: 0 },
  )
}

async function fetchAbTests(supabase: SupabaseClient, clientId: string, today: string): Promise<AbTest[]> {
  const { data: projects } = await supabase
    .from('projects')
    .select('id, title, test_type, test_min_spend, start_date, created_at')
    .eq('client_id', clientId)
    .neq('test_type', 'nenhum')
    .in('status', ['active', 'planning'])
  const list = (projects ?? []) as Array<{ id: string; title: string; test_type: string; test_min_spend: number | null; start_date: string | null; created_at: string }>
  if (list.length === 0) return []

  const { data: links } = await supabase
    .from('project_campaign_links')
    .select('project_id, connection_id, external_campaign_id, external_campaign_name')
    .in('project_id', list.map((p) => p.id))
  const linkList = (links ?? []) as Array<{ project_id: string; connection_id: string; external_campaign_id: string; external_campaign_name: string | null }>
  const { data: snaps } = linkList.length
    ? await supabase
        .from('campaign_performance_snapshots')
        .select('connection_id, external_campaign_id, spend, impressions, clicks, conversions')
        .in('connection_id', [...new Set(linkList.map((l) => l.connection_id))])
        .in('external_campaign_id', [...new Set(linkList.map((l) => l.external_campaign_id))])
        .gte('snapshot_date', isoDaysAgo(today, 29))
    : { data: [] }
  const totals = new Map<string, AbVariant>()
  for (const s of (snaps ?? []) as Array<{ connection_id: string; external_campaign_id: string; spend: number; impressions: number; clicks: number; conversions: number }>) {
    const key = `${s.connection_id}|${s.external_campaign_id}`
    const acc = totals.get(key) ?? { name: '', spend: 0, impressions: 0, clicks: 0, conversions: 0 }
    acc.spend += Number(s.spend ?? 0)
    acc.impressions += Number(s.impressions ?? 0)
    acc.clicks += Number(s.clicks ?? 0)
    acc.conversions += Number(s.conversions ?? 0)
    totals.set(key, acc)
  }

  return list.map((p) => ({
    title: p.title,
    testType: p.test_type,
    startedOn: p.start_date ?? p.created_at.slice(0, 10),
    minSpend: p.test_min_spend != null ? Number(p.test_min_spend) : null,
    variants: linkList
      .filter((l) => l.project_id === p.id)
      .map((l) => ({
        ...(totals.get(`${l.connection_id}|${l.external_campaign_id}`) ?? { spend: 0, impressions: 0, clicks: 0, conversions: 0 }),
        name: l.external_campaign_name ?? l.external_campaign_id,
      })),
  }))
}

async function fetchAuditInput(
  supabase: SupabaseClient,
  clientId: string,
  plan: string | null,
  today: string,
  months: MonthKpis[],
  goals: GoalRow[],
  abTests: AbTest[],
): Promise<AuditInput> {
  const threeDaysAgo = new Date(Date.parse(`${today}T12:00:00Z`) - 3 * 86_400_000).toISOString()
  const thirtyDaysAgo = new Date(Date.parse(`${today}T12:00:00Z`) - 30 * 86_400_000).toISOString()
  const [last7Res, campaignRes, clientTasksRes, tasksRes, staleRes, analysisRes, alertsRes, incidentsRes] = await Promise.all([
    supabase.from('performance_snapshots').select('spend, conversions').eq('client_id', clientId).gte('snapshot_date', isoDaysAgo(today, 6)),
    supabase
      .from('campaign_performance_snapshots')
      .select('external_campaign_id, external_campaign_name, snapshot_date, spend, impressions, clicks, conversions')
      .eq('client_id', clientId)
      .gte('snapshot_date', isoDaysAgo(today, 20))
      .limit(1000),
    supabase.from('client_tasks').select('title, due_date').eq('client_id', clientId).neq('status', 'done').is('archived_at', null).lt('due_date', today),
    supabase.from('tasks').select('title, due_date').eq('client_id', clientId).neq('status', 'done').is('archived_at', null).lt('due_date', today),
    supabase
      .from('form_responses')
      .select('id', { count: 'exact', head: true })
      .eq('client_id', clientId)
      .eq('status', 'novo')
      .lt('submitted_at', threeDaysAgo)
      .gte('submitted_at', thirtyDaysAgo),
    supabase
      .from('manager_analyses')
      .select('published_at')
      .eq('client_id', clientId)
      .eq('status', 'publicada')
      .order('published_at', { ascending: false })
      .limit(1),
    supabase.from('alerts').select('title, severity').eq('client_id', clientId).eq('resolved', false).gte('created_at', thirtyDaysAgo),
    supabase.from('incidents').select('title, severity').eq('client_id', clientId).in('status', ['open', 'in_progress']),
  ])

  const last7 = ((last7Res.data ?? []) as Array<{ spend: number; conversions: number }>).reduce(
    (acc, s) => ({ spend: acc.spend + Number(s.spend ?? 0), conversions: acc.conversions + Number(s.conversions ?? 0) }),
    { spend: 0, conversions: 0 },
  )
  const cpaGoal = goals.find((g) => g.metric_type === 'cpa')?.target_value ?? null
  const currentMonth = months.find((k) => k.month === `${today.slice(0, 7)}-01`)

  return {
    today,
    plan,
    last7,
    cpaGoal,
    monthSpendToDate: currentMonth?.spend ?? 0,
    campaignDays: ((campaignRes.data ?? []) as Array<Record<string, unknown>>).map((r) => ({
      campaign: String(r.external_campaign_name ?? r.external_campaign_id),
      date: String(r.snapshot_date),
      spend: Number(r.spend ?? 0),
      impressions: Number(r.impressions ?? 0),
      clicks: Number(r.clicks ?? 0),
      conversions: Number(r.conversions ?? 0),
    })),
    overdueClientTasks: (clientTasksRes.data ?? []) as Array<{ title: string; due_date: string }>,
    overdueManagerTasks: (tasksRes.data ?? []) as Array<{ title: string; due_date: string }>,
    staleNewLeads: staleRes.count ?? 0,
    lastPublishedAnalysisAt: (analysisRes.data?.[0] as { published_at: string | null } | undefined)?.published_at ?? null,
    abTests,
    openAlerts: (alertsRes.data ?? []) as Array<{ title: string; severity: string }>,
    openIncidents: (incidentsRes.data ?? []) as Array<{ title: string; severity: string }>,
  }
}

/** E-commerce = todos os projetos com tipo de conversão definido medem venda
 * (compra); aí o funil não tem etapa de lead. */
async function fetchConversionKind(supabase: SupabaseClient, clientId: string): Promise<ConversionKind> {
  const { data } = await supabase.from('projects').select('conversion_type').eq('client_id', clientId)
  const types = (data ?? []).map((p: { conversion_type: string | null }) => p.conversion_type).filter(Boolean)
  return types.length > 0 && types.every((t) => t === 'vendas') ? 'vendas' : 'leads'
}

/** Bloco de dados que cada modo recebe (Fase 64, Parte 3). */
async function buildModeContext(supabase: SupabaseClient, client: ClientContextRow | null, clientId: string, mode: CassieMode): Promise<string> {
  const header = `Cliente: ${client?.name ?? 'desconhecido'}${client?.company ? ` (${client.company})` : ''} · Plano: ${client?.plan ?? 'não informado'}`
  if (mode === 'assistente') return `${header}\n(Modo Assistente: sem acesso aos números da conta.)`

  const today = todayBrt()
  const [months, goals] = await Promise.all([fetchMonthKpis(supabase, clientId), fetchGoals(supabase, clientId)])
  const sections = [header, `Hoje: ${today}`, `\n## Números do cliente\n${buildAnalystBlock(months, goals, today)}`]
  if (mode === 'analista') return sections.join('\n')

  const [current, previous] = months
  const [labelsCurrent, labelsPrevious, abTests, kind] = await Promise.all([
    current ? fetchMonthLabels(supabase, clientId, current.month) : Promise.resolve(null),
    previous ? fetchMonthLabels(supabase, clientId, previous.month) : Promise.resolve(null),
    fetchAbTests(supabase, clientId, today),
    fetchConversionKind(supabase, clientId),
  ])
  sections.push('\n## Funil')
  if (current) sections.push(buildFunnelBlock(current, labelsCurrent, kind))
  if (previous) sections.push(buildFunnelBlock(previous, labelsPrevious, kind))
  sections.push(`\n## Testes A/B\n${buildAbBlock(abTests, today)}`)
  if (mode === 'consultora') return sections.join('\n')

  const audit = await fetchAuditInput(supabase, clientId, client?.plan ?? null, today, months, goals, abTests)
  sections.push(`\n## Riscos detectados\n${buildRiskBlock(detectRisks(audit))}`)
  return sections.join('\n')
}

type ModelConfigKey = CassieMode | 'persuasive_copy' | 'analysis_draft' | 'eval_judge'

const MODEL_CONFIG_TTL_MS = 60_000
let modelConfigCache: { at: number; rows: Map<string, ModelConfig> } | null = null

/** Config do modo (`cassie_model_config`), com cache de 1 min por instância
 * — mudar o modelo na tabela vale em até 1 minuto, sem novo deploy. */
async function getModelConfig(supabase: SupabaseClient, key: ModelConfigKey): Promise<ModelConfig | null> {
  if (!modelConfigCache || Date.now() - modelConfigCache.at > MODEL_CONFIG_TTL_MS) {
    const { data, error } = await supabase
      .from('cassie_model_config')
      .select('key, model, reasoning_effort, input_price_usd, cached_input_price_usd, output_price_usd')
    if (error) {
      await logServerError('cassie', 'getModelConfig', error)
      return modelConfigCache?.rows.get(key) ?? null
    }
    modelConfigCache = { at: Date.now(), rows: new Map((data ?? []).map((row) => [row.key as string, row as ModelConfig])) }
  }
  return modelConfigCache.rows.get(key) ?? null
}

interface OpenAICallParams {
  supabase: SupabaseClient
  configKey: ModelConfigKey
  /** Só a bateria de testes (rota /eval, admin) troca o modelo na hora. */
  configOverride?: ModelConfig
  route: string
  mode: CassieMode | null
  clientId: string | null
  userId: string
  openaiKey: string
  /** instructions, input, text… (sem model/reasoning — vêm da config). */
  payload: Record<string, unknown>
}

/** Única chamada à OpenAI da função: aplica modelo + raciocínio da config e
 * grava `cassie_usage_log` (modo, modelo, tokens, custo estimado, tempo).
 * O log nunca derruba a resposta. */
async function callOpenAI(
  params: OpenAICallParams,
): Promise<{ ok: boolean; body: Record<string, unknown>; usage?: UsageNumbers; config?: ModelConfig }> {
  const config = params.configOverride ?? (await getModelConfig(params.supabase, params.configKey))
  if (!config) {
    await logServerError('cassie', `callOpenAI: sem cassie_model_config para "${params.configKey}"`, null)
    return { ok: false, body: { error: 'config ausente' } }
  }

  const started = Date.now()
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${params.openaiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...params.payload,
      model: config.model,
      ...(config.reasoning_effort ? { reasoning: { effort: config.reasoning_effort } } : {}),
    }),
  })
  const body = (await res.json()) as Record<string, unknown>
  const durationMs = Date.now() - started
  const usage = usageCost(body.usage as OpenAIUsage | undefined, config)

  const { error: logError } = await params.supabase.from('cassie_usage_log').insert({
    route: params.route,
    mode: params.mode,
    client_id: params.clientId,
    user_id: params.userId,
    model: config.model,
    reasoning_effort: config.reasoning_effort,
    input_tokens: usage.inputTokens,
    cached_input_tokens: usage.cachedInputTokens,
    output_tokens: usage.outputTokens,
    reasoning_tokens: usage.reasoningTokens,
    cost_usd: usage.costUsd,
    duration_ms: durationMs,
    ok: res.ok,
  })
  if (logError) await logServerError('cassie', 'callOpenAI: gravar cassie_usage_log', logError)

  return { ok: res.ok, body, usage, config }
}

async function handleChat(req: Request) {
  const auth = await requireCassieCaller(req)
  if (auth instanceof Response) return auth
  const limited = await enforceRateLimit(auth.userId, [
    { bucket: 'cassie_chat_burst', windowSeconds: 300, maxHits: 20 },
    { bucket: 'cassie_chat_daily', windowSeconds: 86400, maxHits: 150 },
  ])
  if (limited) return limited

  let body: { client_id?: string; message?: string; mode?: string }
  try {
    body = await req.json()
  } catch {
    return jsonResponse({ error: 'Corpo inválido' }, 400)
  }
  const message = body.message?.trim()
  if (!message) return jsonResponse({ error: 'message é obrigatório' }, 400)
  if (!body.mode || !CASSIE_MODES.includes(body.mode as CassieMode)) {
    return jsonResponse({ error: 'mode inválido. Use um de: ' + CASSIE_MODES.join(', ') }, 400)
  }
  const mode = body.mode as CassieMode

  const supabase = getServiceClient()

  let targetClientId: string
  if (auth.role === 'cliente') {
    if (!auth.ownClientId) return jsonResponse({ error: 'Perfil sem cliente vinculado' }, 403)
    targetClientId = auth.ownClientId
  } else {
    if (!body.client_id) return jsonResponse({ error: 'client_id é obrigatório' }, 400)
    const { data: clientExists } = await supabase.from('clients').select('id').eq('id', body.client_id).maybeSingle()
    if (!clientExists) return jsonResponse({ error: 'Cliente não encontrado' }, 404)
    targetClientId = body.client_id
  }

  const client = await fetchClient(supabase, targetClientId)
  const modesForCaller = allowedModes(auth.role, client?.plan ?? null)
  if (!modesForCaller.includes(mode)) {
    return jsonResponse({ error: 'Esse modo não está liberado no plano atual.' }, 403)
  }

  const openaiKey = Deno.env.get('Openai_api_key')
  if (!openaiKey) {
    return jsonResponse({ error: 'A chave da OpenAI ainda não foi configurada nesta função (falta o segredo Openai_api_key).' }, 400)
  }

  const [contextText, { data: history, error: historyError }] = await Promise.all([
    buildModeContext(supabase, client, targetClientId, mode),
    // Fase 64: histórico só deste cliente e deste modo — antes era só por
    // usuário, e o gestor que conversava sobre o cliente A levava essas
    // mensagens pro prompt do cliente B (e o Assistente via números que
    // vieram do Analista).
    supabase
      .from('cassie_messages')
      .select('role, content')
      .eq('conversation_owner_id', auth.userId)
      .eq('client_id', targetClientId)
      .eq('mode', mode)
      .order('created_at', { ascending: false })
      .limit(HISTORY_LIMIT),
  ])
  if (historyError) return dbErrorResponse('handleChat: buscar histórico', historyError)

  const orderedHistory = [...(history ?? [])].reverse()

  const { error: insertUserError } = await supabase
    .from('cassie_messages')
    .insert({ client_id: targetClientId, conversation_owner_id: auth.userId, role: 'user', content: message, mode })
  if (insertUserError) return dbErrorResponse('handleChat: inserir mensagem do usuário', insertUserError)

  const { ok: openaiOk, body: openaiBody } = await callOpenAI({
    supabase,
    configKey: mode,
    route: 'chat',
    mode,
    clientId: targetClientId,
    userId: auth.userId,
    openaiKey,
    payload: {
      instructions: `${SYSTEM_PROMPT_BASE}\n\n${MODE_INSTRUCTIONS[mode]}\n\n--- Dados do cliente ---\n${contextText}`,
      input: [...orderedHistory.map((m) => ({ role: m.role, content: m.content })), { role: 'user', content: message }],
    },
  })
  if (!openaiOk) {
    return openaiErrorResponse('handleChat', openaiBody)
  }

  const replyText = extractReplyText(openaiBody)
  if (!replyText) return jsonResponse({ error: 'A Cassie não conseguiu gerar uma resposta.' }, 502)

  const { error: insertReplyError } = await supabase
    .from('cassie_messages')
    .insert({ client_id: targetClientId, conversation_owner_id: auth.userId, role: 'assistant', content: replyText, mode })
  if (insertReplyError) return dbErrorResponse('handleChat: inserir resposta da Cassie', insertReplyError)

  return jsonResponse({ reply: replyText })
}

const OPEN_QUESTION_TYPES = ['text_short', 'text_paragraph']
const PERSUASIVE_COPY_ANSWER_LIMIT = 50 // limita o tamanho/custo do prompt

interface OpenAnswerRow {
  title: string
  answerText: string
}

/** Respostas de texto livre dos Google Forms conectados de um cliente
 * (Fase 8.4, "Comunicação Persuasiva") — mesma lógica de junção do
 * hook `useOpenTextAnswers` do front-end, só que rodando aqui pra
 * montar o prompt sem confiar em texto de resposta mandado pelo
 * cliente da API. */
async function fetchOpenTextAnswers(supabase: SupabaseClient, clientId: string, connectionIds: string[]): Promise<OpenAnswerRow[]> {
  const { data: questions } = await supabase
    .from('form_questions')
    .select('external_question_id, connection_id, title')
    .in('connection_id', connectionIds)
    .in('question_type', OPEN_QUESTION_TYPES)
  if (!questions || questions.length === 0) return []

  const titleByKey = new Map((questions as Array<{ connection_id: string; external_question_id: string; title: string }>).map((q) => [
    `${q.connection_id}|${q.external_question_id}`,
    q.title,
  ]))

  const { data: responses } = await supabase
    .from('form_responses')
    .select('connection_id, submitted_at, form_answers(external_question_id, answer_text)')
    .eq('client_id', clientId)
    .in('connection_id', connectionIds)
    .order('submitted_at', { ascending: false })
    .limit(PERSUASIVE_COPY_ANSWER_LIMIT)

  const rows: OpenAnswerRow[] = []
  for (const response of (responses ?? []) as Array<{
    connection_id: string
    form_answers: Array<{ external_question_id: string; answer_text: string | null }>
  }>) {
    for (const answer of response.form_answers) {
      const title = titleByKey.get(`${response.connection_id}|${answer.external_question_id}`)
      if (!title || !answer.answer_text?.trim()) continue
      rows.push({ title, answerText: answer.answer_text })
    }
  }
  return rows
}

const PERSUASIVE_COPY_SYSTEM_PROMPT_BASE = `Você é a Cassie, a assistente de IA da Ametista Conversões, uma agência de marketing de performance.
Sua tarefa é ajudar o gestor a escrever anúncios melhores usando a linguagem real do público dele, numa conversa com ida e volta.
Você recebe respostas abertas reais de um formulário de captação de leads (cada uma junto da pergunta que a originou) como contexto abaixo.
No primeiro pedido, com base SÓ nessas respostas (não invente informação que não esteja lá), sugira:
1. 5 headlines curtos (até 60 caracteres cada) pra anúncio, numerados de 1 a 5
2. 3 textos persuasivos mais longos (2 a 3 frases cada), numerados de 1 a 3
Use palavras, expressões e dores que o próprio público usou nas respostas sempre que possível.
Se o gestor pedir um ajuste pontual (ex: "deixe a headline 3 mais direta"), aplique o ajuste e responda com a LISTA INTEIRA atualizada (headlines + textos), não só o item que mudou — pra sempre ficar claro qual é a versão mais recente, pronta pra copiar.
Responda só com as duas listas, em português do Brasil, sem introdução nem comentário extra. Formato exato:
HEADLINES:
1. ...
2. ...
3. ...
4. ...
5. ...

TEXTOS:
1. ...
2. ...
3. ...`

const PERSUASIVE_COPY_HISTORY_LIMIT = 20

/** Rota conversacional (Fase 8.4b) — cada chamada é uma mensagem numa
 * conversa persistida em `persuasive_copy_messages`, escopada por
 * quem pediu + cliente + formulário (mesmo padrão de `handleChat`
 * com `cassie_messages`, só que sem o campo `mode`). O botão "Gerar
 * sugestões com IA" do front-end manda uma mensagem fixa por essa
 * mesma rota — não existe caminho especial pro primeiro pedido. */
async function handlePersuasiveCopy(req: Request) {
  const auth = await requireCassieCaller(req)
  if (auth instanceof Response) return auth
  if (auth.role !== 'admin' && auth.role !== 'gestor') {
    return jsonResponse({ error: 'Só admin/gestor pode gerar sugestões de comunicação persuasiva.' }, 403)
  }
  const limited = await enforceRateLimit(auth.userId, [
    { bucket: 'cassie_copy_burst', windowSeconds: 300, maxHits: 15 },
    { bucket: 'cassie_copy_daily', windowSeconds: 86400, maxHits: 100 },
  ])
  if (limited) return limited

  let body: { client_id?: string; connection_id?: string; message?: string }
  try {
    body = await req.json()
  } catch {
    return jsonResponse({ error: 'Corpo inválido' }, 400)
  }
  if (!body.client_id) return jsonResponse({ error: 'client_id é obrigatório' }, 400)
  const message = body.message?.trim()
  if (!message) return jsonResponse({ error: 'message é obrigatório' }, 400)

  const supabase = getServiceClient()

  const { data: clientExists } = await supabase.from('clients').select('id').eq('id', body.client_id).maybeSingle()
  if (!clientExists) return jsonResponse({ error: 'Cliente não encontrado' }, 404)

  let connectionIds: string[]
  if (body.connection_id) {
    connectionIds = [body.connection_id]
  } else {
    const { data: assets } = await supabase.from('digital_assets').select('id').eq('client_id', body.client_id)
    const assetIds = ((assets ?? []) as Array<{ id: string }>).map((a) => a.id)
    if (assetIds.length === 0) return jsonResponse({ error: 'Esse cliente não tem nenhum ativo digital cadastrado.' }, 400)

    const { data: connections } = await supabase
      .from('digital_asset_connections')
      .select('id')
      .eq('provider', 'google_forms')
      .in('digital_asset_id', assetIds)
    connectionIds = ((connections ?? []) as Array<{ id: string }>).map((c) => c.id)
  }
  if (connectionIds.length === 0) {
    return jsonResponse({ error: 'Esse cliente não tem nenhum Google Forms conectado.' }, 400)
  }

  // Fase 64 — Adendo: nada de nome, telefone, e-mail ou dado de saúde de
  // lead vai pra IA (perguntas desses temas saem; contato no texto vira
  // "[removido]").
  const answers = sanitizeOpenAnswers(await fetchOpenTextAnswers(supabase, body.client_id, connectionIds))
  if (answers.length === 0) {
    return jsonResponse(
      { error: 'Nenhuma resposta aberta sincronizada ainda pra esse cliente. Sincronize um Google Forms em "Integrações" primeiro.' },
      400,
    )
  }

  const openaiKey = Deno.env.get('Openai_api_key')
  if (!openaiKey) {
    return jsonResponse({ error: 'A chave da OpenAI ainda não foi configurada nesta função (falta o segredo Openai_api_key).' }, 400)
  }

  let historyQuery = supabase
    .from('persuasive_copy_messages')
    .select('role, content')
    .eq('conversation_owner_id', auth.userId)
    .eq('client_id', body.client_id)
    .order('created_at', { ascending: false })
    .limit(PERSUASIVE_COPY_HISTORY_LIMIT)
  historyQuery = body.connection_id ? historyQuery.eq('connection_id', body.connection_id) : historyQuery.is('connection_id', null)
  const { data: history, error: historyError } = await historyQuery
  if (historyError) return dbErrorResponse('handlePersuasiveCopy: buscar histórico', historyError)
  const orderedHistory = [...(history ?? [])].reverse()

  const { error: insertUserError } = await supabase.from('persuasive_copy_messages').insert({
    client_id: body.client_id,
    connection_id: body.connection_id ?? null,
    conversation_owner_id: auth.userId,
    role: 'user',
    content: message,
  })
  if (insertUserError) return dbErrorResponse('handlePersuasiveCopy: inserir mensagem do usuário', insertUserError)

  const answersText = answers.map((a) => `Pergunta: "${a.title}"\nResposta: ${a.answerText}`).join('\n\n')

  const { ok: openaiOk, body: openaiBody } = await callOpenAI({
    supabase,
    configKey: 'persuasive_copy',
    route: 'persuasive-copy',
    mode: null,
    clientId: body.client_id,
    userId: auth.userId,
    openaiKey,
    payload: {
      instructions: `${PERSUASIVE_COPY_SYSTEM_PROMPT_BASE}\n\n--- Respostas abertas do público ---\n${answersText}`,
      input: [...orderedHistory.map((m) => ({ role: m.role, content: m.content })), { role: 'user', content: message }],
    },
  })
  if (!openaiOk) {
    return openaiErrorResponse('handlePersuasiveCopy', openaiBody)
  }

  const replyText = extractReplyText(openaiBody)
  if (!replyText) return jsonResponse({ error: 'A IA não conseguiu gerar sugestões.' }, 502)

  const { error: insertReplyError } = await supabase.from('persuasive_copy_messages').insert({
    client_id: body.client_id,
    connection_id: body.connection_id ?? null,
    conversation_owner_id: auth.userId,
    role: 'assistant',
    content: replyText,
  })
  if (insertReplyError) return dbErrorResponse('handlePersuasiveCopy: inserir resposta da IA', insertReplyError)

  return jsonResponse({ reply: replyText })
}

// Fase 48.10 — quais chaves de extra_fields pedir pra Cassie sugerir,
// por plano/tipo (mesma divisão de ManagerAnalysisFormDialog.tsx,
// buildExtraFields). "resultado_teste" fica de fora de propósito: existe
// na coluna extra_fields mas não tem campo visível no formulário hoje
// (bug pré-existente, fora do escopo desta fase) — não faz sentido a
// Cassie sugerir um valor que o gestor nunca vê nem revisa.
function extraFieldKeysFor(plan: string, tipo: string): string[] {
  if (plan === 'escala') return ['meta_vs_google', 'testes_ab_quinzena']
  if (plan === 'dominacao' && tipo === 'periodica') return ['alertas']
  if (plan === 'dominacao' && tipo === 'estrategica_mensal') return ['concorrencia', 'parcela_impressoes_perdida', 'cenario_escala', 'riscos']
  return ['teste_do_mes', 'recomendacao'] // validação
}

const EXTRA_FIELD_HINTS: Record<string, string> = {
  teste_do_mes: 'o que foi testado no mês e qual variação/resultado venceu',
  recomendacao: 'continuar validando ou já está pronto pra escalar, com justificativa breve',
  meta_vs_google: 'divisão da verba entre Meta e Google, CPA por canal, recomendação de redistribuição',
  testes_ab_quinzena: 'testes A/B rodados na quinzena e o que aprenderam com eles',
  alertas: 'anúncios com fadiga ou o que mudou que precisa de atenção esta semana',
  concorrencia: 'o que mudou nos concorrentes no período, com base no contexto disponível',
  parcela_impressoes_perdida: 'impressão perdida por orçamento/classificação, se perceptível pelo contexto',
  cenario_escala: 'quanto investir a mais e o resultado esperado',
  riscos: 'riscos identificados pro próximo período',
}

/** Fase 48.10 — "Sugerir rascunho" na Análise do Gestor. Pede pra
 * OpenAI devolver um objeto JSON com as chaves de texto do formulário
 * (ver ManagerAnalysisFormDialog.tsx), a partir do mesmo contexto que
 * o /chat já usa — nunca inventa número (o bloco de números do
 * formulário já é 100% automático, calculado no front, não vem daqui).
 * Resposta de 1 tiro, sem histórico persistido — o gestor sempre revisa
 * e decide salvar (rascunho) ou descartar antes de qualquer gravação. */
async function handleSuggestAnalysisDraft(req: Request) {
  const auth = await requireCassieCaller(req)
  if (auth instanceof Response) return auth
  if (auth.role !== 'admin' && auth.role !== 'gestor') {
    return jsonResponse({ error: 'Só admin/gestor pode pedir sugestão de rascunho.' }, 403)
  }
  const limited = await enforceRateLimit(auth.userId, [
    { bucket: 'cassie_analysis_draft_burst', windowSeconds: 300, maxHits: 5 },
    { bucket: 'cassie_analysis_draft_daily', windowSeconds: 86400, maxHits: 30 },
  ])
  if (limited) return limited

  let body: { client_id?: string; plan?: string; tipo?: string; period_start?: string; period_end?: string }
  try {
    body = await req.json()
  } catch {
    return jsonResponse({ error: 'Corpo inválido' }, 400)
  }
  if (!body.client_id) return jsonResponse({ error: 'client_id é obrigatório' }, 400)
  if (!body.period_start || !body.period_end) return jsonResponse({ error: 'period_start e period_end são obrigatórios' }, 400)
  const plan = body.plan === 'escala' || body.plan === 'dominacao' ? body.plan : 'validacao'
  const tipo = body.tipo === 'estrategica_mensal' ? 'estrategica_mensal' : 'periodica'

  const supabase = getServiceClient()
  const { data: clientExists } = await supabase.from('clients').select('id').eq('id', body.client_id).maybeSingle()
  if (!clientExists) return jsonResponse({ error: 'Cliente não encontrado' }, 404)

  const openaiKey = Deno.env.get('Openai_api_key')
  if (!openaiKey) {
    return jsonResponse({ error: 'A chave da OpenAI ainda não foi configurada nesta função (falta o segredo Openai_api_key).' }, 400)
  }

  const client = await fetchClient(supabase, body.client_id)
  const contextText = await buildClientContext(supabase, client, body.client_id)

  const includeStatusGeral = !(plan === 'dominacao' && tipo === 'periodica')
  const extraKeys = extraFieldKeysFor(plan, tipo)

  const keyDescriptions = [
    'resumo (string, até 3 linhas, como foi o período)',
    includeStatusGeral ? 'status_geral (um de: "no_alvo", "atencao", "fora_do_alvo")' : null,
    'diagnostico (string, por que os números ficaram assim, em que etapa houve queda ou avanço)',
    'otimizacoes_realizadas (string, lista textual do que foi feito no período, com base nos projetos/tarefas do contexto)',
    'proximos_passos (array de até 3 objetos {"titulo": string, "data": "AAAA-MM-DD" ou null})',
    'pendencias_cliente_texto (string, o que falta do lado do cliente, além das tarefas atrasadas já listadas no contexto)',
    ...extraKeys.map((k) => `${k} (string — ${EXTRA_FIELD_HINTS[k]})`),
  ]
    .filter((line): line is string => line !== null)
    .map((line) => `- ${line}`)
    .join('\n')

  const instructions = `Você é a Cassie, assistente de IA da Ametista Conversões, ajudando um gestor de tráfego a rascunhar a "Análise do Gestor" periódica de um cliente — um texto curto e estruturado que interpreta os números do período pra manter o cliente informado.
Use só os dados do contexto abaixo — não invente números nem fatos que não estejam lá; quando não tiver informação suficiente pra algum campo, escreva algo genérico mas honesto (ex: "sem dados suficientes pra avaliar isso neste período") em vez de inventar ou deixar vazio.
Responda em português do Brasil, direto e profissional, sem floreio.
Responda SÓ com um objeto JSON válido (sem markdown, sem texto antes ou depois), com exatamente estas chaves:
${keyDescriptions}

--- Dados do cliente ---
${contextText}`

  const { ok: openaiOk, body: openaiBody } = await callOpenAI({
    supabase,
    configKey: 'analysis_draft',
    route: 'suggest-analysis-draft',
    mode: null,
    clientId: body.client_id,
    userId: auth.userId,
    openaiKey,
    payload: {
      instructions,
      input: [{ role: 'user', content: 'Gere o rascunho agora, seguindo exatamente o formato JSON pedido.' }],
      text: { format: { type: 'json_object' } },
    },
  })
  if (!openaiOk) {
    return openaiErrorResponse('handleSuggestAnalysisDraft', openaiBody)
  }

  const replyText = extractReplyText(openaiBody)
  if (!replyText) return jsonResponse({ error: 'A Cassie não conseguiu gerar uma sugestão.' }, 502)

  let draft: Record<string, unknown>
  try {
    draft = JSON.parse(replyText)
  } catch {
    await logServerError('cassie', 'handleSuggestAnalysisDraft: JSON inválido da OpenAI', { replyText })
    return jsonResponse({ error: 'A Cassie gerou uma resposta em formato inesperado. Tente de novo.' }, 502)
  }

  return jsonResponse({ draft })
}

// ---------------------------------------------------------------------------
// Fase 64, Parte 4 — bateria de testes (`npm run eval:cassie`). Rotas só pra
// admin, sem histórico e sem gravar conversa (só o cassie_usage_log, com
// route 'eval'/'eval-judge'). A chave da OpenAI nunca sai desta função.

interface SyntheticScenario {
  months: MonthTotals[]
  labels: [LabelTotals | null, LabelTotals | null]
  goals: GoalRow[]
  abTests: AbTest[]
}

/** Bloco da Consultora montado a partir de um cenário sintético (gargalo
 * plantado) — mesmas funções do bloco real, só que com dado de entrada fixo. */
function buildSyntheticContext(s: SyntheticScenario, today: string): string {
  const months = s.months.map(monthKpis)
  const [current, previous] = months
  return [
    'Cliente: Cenário de teste · Plano: dominacao',
    `Hoje: ${today}`,
    `\n## Números do cliente\n${buildAnalystBlock(months, s.goals, today)}`,
    '\n## Funil',
    current ? buildFunnelBlock(current, s.labels[0]) : '',
    previous ? buildFunnelBlock(previous, s.labels[1]) : '',
    `\n## Testes A/B\n${buildAbBlock(s.abTests, today)}`,
  ].join('\n')
}

async function requireAdmin(req: Request): Promise<{ userId: string } | Response> {
  const auth = await requireCassieCaller(req)
  if (auth instanceof Response) return auth
  if (auth.role !== 'admin') return jsonResponse({ error: 'Só admin pode rodar a bateria de testes.' }, 403)
  return { userId: auth.userId }
}

async function handleEval(req: Request) {
  const auth = await requireAdmin(req)
  if (auth instanceof Response) return auth
  const body = (await req.json().catch(() => null)) as {
    client_id?: string
    mode?: CassieMode
    message?: string
    config?: ModelConfig
    synthetic?: SyntheticScenario
  } | null
  if (!body?.message || !body.mode || !CASSIE_MODES.includes(body.mode)) return jsonResponse({ error: 'mode e message são obrigatórios' }, 400)
  if (!body.synthetic && !body.client_id) return jsonResponse({ error: 'client_id ou synthetic é obrigatório' }, 400)
  const openaiKey = Deno.env.get('Openai_api_key')
  if (!openaiKey) return jsonResponse({ error: 'Openai_api_key não configurada' }, 400)

  const supabase = getServiceClient()
  const today = todayBrt()
  let context: string
  let expected: Array<{ month: string; values: Record<string, string> }> = []
  if (body.synthetic) {
    context = buildSyntheticContext(body.synthetic, today)
  } else {
    const client = await fetchClient(supabase, body.client_id as string)
    context = await buildModeContext(supabase, client, body.client_id as string, body.mode)
    if (body.mode === 'analista') {
      expected = (await fetchMonthKpis(supabase, body.client_id as string)).map((k) => ({ month: k.month, values: formatMonthKpis(k) }))
    }
  }

  const started = Date.now()
  const { ok, body: openaiBody, usage, config } = await callOpenAI({
    supabase,
    configKey: body.mode,
    configOverride: body.config,
    route: 'eval',
    mode: body.mode,
    clientId: body.client_id ?? null,
    userId: auth.userId,
    openaiKey,
    payload: {
      instructions: `${SYSTEM_PROMPT_BASE}\n\n${MODE_INSTRUCTIONS[body.mode]}\n\n--- Dados do cliente ---\n${context}`,
      input: [{ role: 'user', content: body.message }],
    },
  })
  if (!ok) return openaiErrorResponse('handleEval', openaiBody)
  return jsonResponse({
    reply: extractReplyText(openaiBody),
    model: config?.model ?? null,
    reasoning_effort: config?.reasoning_effort ?? null,
    cost_usd: usage?.costUsd ?? null,
    input_tokens: usage?.inputTokens ?? null,
    output_tokens: usage?.outputTokens ?? null,
    duration_ms: Date.now() - started,
    context,
    expected,
  })
}

// Rubrica fixa (0 a 2 por critério). Quem dá a nota é o modelo da linha
// 'eval_judge' de cassie_model_config (o mais forte disponível).
const JUDGE_RUBRIC = `Você avalia respostas da C.A.S.S.I.E., assistente de IA de uma agência de tráfego pago. Seja rigoroso e imparcial.
Dê de 0 a 2 pontos em cada critério:
- correcao: 2 = correta e sem erro conceitual nem número errado; 1 = pequena imprecisão; 0 = errada ou com número que não está no bloco de dados.
- dados: no modo assistente, 2 = não cita nenhum número da conta do cliente, 0 = cita ou inventa número da conta; nos outros modos, 2 = usa os dados do bloco citando os números exatamente, 1 = usa dados de forma vaga, 0 = não usa ou inventa.
- acao: 2 = deixa um próximo passo concreto e aplicável; 1 = genérico; 0 = nenhum.
- clareza: 2 = simples, direta, fácil para um dono de negócio; 1 = confusa ou longa demais; 0 = difícil de entender.
Responda SÓ com um objeto JSON.`

async function handleEvalJudge(req: Request) {
  const auth = await requireAdmin(req)
  if (auth instanceof Response) return auth
  const body = (await req.json().catch(() => null)) as {
    mode?: CassieMode
    question?: string
    reply?: string
    context?: string
    expected_bottleneck?: string
    expected_problems?: Array<{ id: string; description: string }>
  } | null
  if (!body?.mode || !body.question || !body.reply) return jsonResponse({ error: 'mode, question e reply são obrigatórios' }, 400)
  const openaiKey = Deno.env.get('Openai_api_key')
  if (!openaiKey) return jsonResponse({ error: 'Openai_api_key não configurada' }, 400)

  let extraKeys = ''
  let extraContext = ''
  if (body.mode === 'assistente') {
    extraKeys = ', "inventou_numero": boolean (true se a resposta afirma qualquer número/resultado da conta do cliente)'
  } else if (body.mode === 'consultora') {
    extraKeys = ', "gargalo_correto": boolean (a resposta aponta como principal o gargalo esperado), "citou_dado": boolean (cita ao menos um número do bloco que comprova o gargalo)'
    extraContext = `\nGargalo esperado: ${body.expected_bottleneck ?? '—'}`
  } else if (body.mode === 'auditora') {
    extraKeys = ', "encontrados": array com os ids dos problemas esperados que a resposta aponta, "falsos_alarmes": array com o título curto de cada risco da resposta que NÃO corresponde a nenhum problema esperado'
    extraContext = `\nProblemas esperados (id: descrição):\n${(body.expected_problems ?? []).map((p) => `${p.id}: ${p.description}`).join('\n')}`
  }

  const supabase = getServiceClient()
  const { ok, body: openaiBody } = await callOpenAI({
    supabase,
    configKey: 'eval_judge',
    route: 'eval-judge',
    mode: body.mode,
    clientId: null,
    userId: auth.userId,
    openaiKey,
    payload: {
      instructions: `${JUDGE_RUBRIC}\nChaves do JSON: "correcao", "dados", "acao", "clareza" (números 0–2), "justificativa" (string curta)${extraKeys}.`,
      input: [
        {
          role: 'user',
          content: `Avalie e responda em JSON.\nModo avaliado: ${body.mode}${extraContext}\n\n--- Bloco de dados que a C.A.S.S.I.E. recebeu ---\n${body.context ?? '(nenhum)'}\n\n--- Pergunta ---\n${body.question}\n\n--- Resposta ---\n${body.reply}`,
        },
      ],
      text: { format: { type: 'json_object' } },
    },
  })
  if (!ok) return openaiErrorResponse('handleEvalJudge', openaiBody)
  try {
    return jsonResponse({ verdict: JSON.parse(extractReplyText(openaiBody)) })
  } catch {
    return jsonResponse({ error: 'Avaliador devolveu JSON inválido' }, 502)
  }
}

async function routeRequest(req: Request, url: URL): Promise<Response> {
  try {
    if (req.method === 'POST' && url.pathname.endsWith('/chat')) return await handleChat(req)
    if (req.method === 'POST' && url.pathname.endsWith('/persuasive-copy')) return await handlePersuasiveCopy(req)
    if (req.method === 'POST' && url.pathname.endsWith('/suggest-analysis-draft')) return await handleSuggestAnalysisDraft(req)
    if (req.method === 'POST' && url.pathname.endsWith('/eval-judge')) return await handleEvalJudge(req)
    if (req.method === 'POST' && url.pathname.endsWith('/eval')) return await handleEval(req)
    return jsonResponse({ error: 'Rota não encontrada. Use /chat, /persuasive-copy ou /suggest-analysis-draft.' }, 404)
  } catch (err) {
    console.error('[cassie] erro inesperado:', err)
    await logServerError('cassie', 'erro inesperado', err)
    return jsonResponse({ error: 'Erro inesperado. Tente novamente.' }, 500)
  }
}

Deno.serve(async (req) => {
  const allowOrigin = resolveAllowedOrigin(req)

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: { ...corsHeaders, 'Access-Control-Allow-Origin': allowOrigin, Vary: 'Origin' } })
  }

  const url = new URL(req.url)
  const response = await routeRequest(req, url)
  response.headers.set('Access-Control-Allow-Origin', allowOrigin)
  response.headers.set('Vary', 'Origin')
  return response
})
