// Ametista Conversões — Fase 50.B: motor de "Dados de demonstração".
//
// 2 rotas, as duas POST, as duas exigem login de admin/gestor (mesmo
// padrão de requireAdminOrGestor já usado em integrations/index.ts,
// duplicado aqui de propósito — cada Edge Function deste projeto é
// autocontida, sem import cruzado entre funções):
//   POST .../demo-data/recreate — apaga e gera de novo os 2 clientes de
//                                 demonstração, com datas relativas a hoje.
//                                 Também garante (Fase 50.E) o login do
//                                 Portal do Cliente de cada um — idempotente,
//                                 não duplica a conta em recriações seguidas.
//   POST .../demo-data/remove   — só apaga (não gera de novo); não toca
//                                 nos logins (ver comentário em remove_demo_data)
//
// Chamadas só pelo botão em Configurações > Globais (admin), nunca por
// cron nem webhook externo.

import { todayIso } from '../_shared/metrics.ts'
import { refreshClientCaches } from '../_shared/metrics-jobs.ts'
import { addDaysIso, brl, buildDailySeries, ddmm, insertInChunks, isoDate, randBetween, resolveDemoMonths, round2 } from './helpers.ts'
import { BELLA, SORRISO, ensureLeadClinicShell, seedLeadClinic, seedServiceReview } from './lead-clinic.ts'
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'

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
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

function getServiceClient() {
  return createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
}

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

async function dbErrorResponse(context: string, error: { message: string }) {
  console.error(`[demo-data] ${context}:`, error)
  await logServerError('demo-data', context, error)
  return jsonResponse({ error: 'Erro ao acessar o banco de dados. Tente novamente.' }, 500)
}

// Mesmo padrão de requireAdminOrGestor em integrations/index.ts.
async function requireAdminOrGestor(req: Request): Promise<{ userId: string; role: string } | Response> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return jsonResponse({ error: 'Não autenticado' }, 401)

  const anonClient = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '')
  const { data: userData, error: userError } = await anonClient.auth.getUser(token)
  if (userError || !userData.user) return jsonResponse({ error: 'Sessão inválida' }, 401)

  const supabase = getServiceClient()
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', userData.user.id)
    .single()
  if (profileError || !profile) return jsonResponse({ error: 'Perfil não encontrado' }, 403)
  if (profile.role !== 'admin' && profile.role !== 'gestor') {
    return jsonResponse({ error: 'Não autorizado' }, 403)
  }
  return { userId: userData.user.id, role: profile.role }
}

/** Fase 50.D — a Loja Aurora é um cliente REAL (já existia antes desta
 * fase, usado em dezenas de fases como conta de testes — nunca foi
 * cliente pagante de verdade, confirmado com o usuário). Em vez de criar
 * um cliente novo, reaproveita essa identidade: só liga `is_demo`, sem
 * mexer em mais nada aqui (o resto do reset é feito por
 * `remove_demo_data()`, chamado logo depois, já com a flag ligada).
 * Devolve `null` se o cliente "Loja Aurora" não existir (ambiente sem
 * esse cliente de teste) — nesse caso `seedLojaAurora` simplesmente não
 * roda, sem erro. */
async function ensureLojaAuroraDemoFlag(supabase: SupabaseClient): Promise<string | null> {
  const { data, error } = await supabase.from('clients').select('id').eq('name', 'Loja Aurora').maybeSingle()
  if (error) throw error
  if (!data) return null
  const { error: updateError } = await supabase.from('clients').update({ is_demo: true }).eq('id', data.id)
  if (updateError) throw updateError
  return data.id as string
}

// Fase 50.E — senha fixa pros 2 logins de demonstração. NUNCA um literal
// aqui no código (que é versionado e vai pro GitHub) — vem de um secret
// de Edge Function (Supabase > Edge Functions > Secrets), o mesmo
// mecanismo já usado por SUPABASE_SERVICE_ROLE_KEY/FRONTEND_URL acima.
// O valor em si só existe no secret e no arquivo local
// `.env.local` (DEMO_LOGIN_*, fora do git). Só redefinida em
// "Recriar" quando a senha documentada não funciona mais (ex.: alguém
// trocou testando) — redefinir sempre derrubava a sessão aberta.
function getDemoLoginPassword(): string {
  const password = Deno.env.get('DEMO_LOGIN_PASSWORD')
  if (!password) throw new Error('Secret DEMO_LOGIN_PASSWORD não configurado nesta Edge Function')
  return password
}

/** Garante o login do Portal do Cliente de um cliente demo: se já existe
 * uma conta com esse e-mail, só vincula (client_id + role + full_name) e
 * reseta a senha pra garantir que o valor documentado sempre funcione;
 * se não existe, cria direto via `admin.createUser` (sem convite por
 * e-mail — diferente de `client-access/handleLink`, não faz sentido
 * mandar e-mail de convite pra uma conta de demonstração). O gatilho
 * `handle_new_user` já cria a linha em profiles com role padrão
 * 'cliente' e o full_name do metadata — só falta o client_id. */
async function ensureDemoClientUser(
  supabase: SupabaseClient,
  clientId: string,
  email: string,
  fullName: string,
): Promise<void> {
  const password = getDemoLoginPassword()

  const { data: existingProfile, error: findError } = await supabase
    .from('profiles')
    .select('id')
    .ilike('email', email)
    .maybeSingle()
  if (findError) throw findError

  if (existingProfile) {
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ client_id: clientId, role: 'cliente', full_name: fullName })
      .eq('id', existingProfile.id)
    if (updateError) throw updateError
    // Só redefine a senha se a documentada não funcionar mais: redefinir
    // derruba a sessão aberta da conta demo (a Cassie dava "Sessão
    // inválida" depois de cada "Recriar").
    const probe = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', { auth: { persistSession: false } })
    const { error: signInError } = await probe.auth.signInWithPassword({ email, password })
    if (signInError) {
      const { error: pwError } = await supabase.auth.admin.updateUserById(existingProfile.id, {
        password,
        email_confirm: true,
      })
      if (pwError) throw pwError
    }
    return
  }

  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  })
  if (createError || !created?.user) throw createError ?? new Error('createUser sem usuário')

  const { error: linkError } = await supabase.from('profiles').update({ client_id: clientId }).eq('id', created.user.id)
  if (linkError) throw linkError
}

// Fase 50.C/68 — clínicas de leads (Validação e Escala): ver lead-clinic.ts.

// ===================== Fase 50.D — Loja Aurora =====================
// Dominação, Meta + Google Ads, vendas (e-commerce). Mesmos 3 meses
// civis da Clínica Sorriso (compartilham o "hoje" da mesma chamada de
// /recreate). `leads_to_close = 1` é a chave pra Receita bater com
// "receita vindo de valor de conversão": a fórmula do app é sempre
// `(conversões ÷ leads_to_close) × ticket médio` — com leads_to_close=1,
// cada conversão rastreada já é tratada como 1 venda direta, igual um
// e-commerce de verdade funciona (sem fração de fechamento por lead).
async function seedLojaAurora(supabase: SupabaseClient, clientId: string, todayISO: string): Promise<void> {
  const { m1, m2, m3, todayDay, elapsed, r1, r2, r3 } = resolveDemoMonths(todayISO)

  await supabase
    .from('clients')
    .update({
      plan: 'dominacao',
      chosen_platform: null,
      leads_to_close: 1,
      average_ticket: 210,
      // Contratação no 1º dia do histórico — senão a mensalidade dos meses
      // anteriores fica "—" (a contratação seria o dia da recriação).
      contract_start_date: addDaysIso(todayISO, -89),
    })
    .eq('id', clientId)

  // ---- Ativos + conexões (Google Ads + Meta Ads, sintéticas) ----
  const { data: googleAsset, error: gaErr } = await supabase
    .from('digital_assets')
    .insert({ name: 'Google Ads — Loja Aurora', client_id: clientId, type: 'ad_account', platform: 'google_ads', status: 'active' })
    .select('id')
    .single()
  if (gaErr) throw gaErr
  const { data: googleConn, error: gcErr } = await supabase
    .from('digital_asset_connections')
    .insert({ digital_asset_id: googleAsset.id, provider: 'google_ads', status: 'connected', external_account_id: '999-demo-aurora', external_account_name: 'Loja Aurora — Google Ads', last_synced_at: new Date().toISOString() })
    .select('id')
    .single()
  if (gcErr) throw gcErr

  const { data: metaAsset, error: maErr } = await supabase
    .from('digital_assets')
    .insert({ name: 'Meta Ads — Loja Aurora', client_id: clientId, type: 'ad_account', platform: 'meta_ads', status: 'active' })
    .select('id')
    .single()
  if (maErr) throw maErr
  const { data: metaConn, error: mcErr } = await supabase
    .from('digital_asset_connections')
    .insert({ digital_asset_id: metaAsset.id, provider: 'meta_ads', status: 'connected', external_account_id: 'act_demo_aurora', external_account_name: 'Loja Aurora — Meta Ads', last_synced_at: new Date().toISOString() })
    .select('id')
    .single()
  if (mcErr) throw mcErr

  // ---- Projeto ----
  const { data: project, error: projectErr } = await supabase
    .from('projects')
    .insert({
      title: 'E-commerce — Meta + Google Ads',
      client_id: clientId,
      status: 'active',
      platform: 'meta_ads',
      conversion_type: 'vendas',
      test_type: 'nenhum',
      objective: 'Maximizar vendas no e-commerce com ROAS saudável, combinando Google Pesquisa/Performance Max e Meta prospecção/remarketing.',
      systems: 'Google Ads + Meta Ads + Catálogo de produtos + Pixel/Tag de conversão',
      segmentations: ['Mulheres 25-45 anos', 'Interesse em moda e acessórios', 'Lookalike 1% de compradores'],
      icp: 'Mulheres de 25 a 45 anos, das capitais do Sudeste e Sul, que compram moda online pelo celular, valorizam frete grátis e troca fácil e voltam a comprar a cada 2 a 3 meses. Ticket médio de R$ 210.',
      start_date: isoDate(new Date(Date.UTC(m1.year, m1.month0, 1))),
    })
    .select('id')
    .single()
  if (projectErr) throw projectErr

  // ---- Campanhas (2 Google + 2 Meta, um projeto só) ----
  const campaignDefs = [
    { id: 'demo-aurora-google-pesquisa', name: 'Pesquisa — Marca + Genéricas', connId: googleConn.id, channel: 'google_ads', campaignType: 'SEARCH', shareM1M2: 0.35, shareM3: 0.3, cpa: [40, 36, 33] },
    { id: 'demo-aurora-google-pmax', name: 'Performance Max — Catálogo Completo', connId: googleConn.id, channel: 'google_ads', campaignType: 'PERFORMANCE_MAX', shareM1M2: 0.25, shareM3: 0.25, cpa: [45, 41, 37] },
    { id: 'demo-aurora-meta-prospeccao', name: 'Prospecção — Moda e Acessórios', connId: metaConn.id, channel: 'meta_ads', campaignType: 'SALES', shareM1M2: 0.25, shareM3: 0.3, cpa: [55, 50, 45] },
    { id: 'demo-aurora-meta-remarketing', name: 'Remarketing — Catálogo Dinâmico', connId: metaConn.id, channel: 'meta_ads', campaignType: 'SALES', shareM1M2: 0.15, shareM3: 0.15, cpa: [30, 27, 24] },
  ]
  const linkIds: Record<string, string> = {}
  for (const c of campaignDefs) {
    const { data: link, error: linkErr } = await supabase
      .from('project_campaign_links')
      .insert({ project_id: project.id, connection_id: c.connId, external_campaign_id: c.id, external_campaign_name: c.name, last_known_status: 'ENABLED' })
      .select('id')
      .single()
    if (linkErr) throw linkErr
    linkIds[c.id] = link.id as string
  }

  // ---- Série diária: nível cliente ----
  // Meses 1-2: dentro da verba incluída do plano Dominação (R$90mil);
  // o mês 2 sobe com a Black Friday. Mês corrente: campanha de Natal,
  // projetando acima de R$90mil pro aviso de "Ritmo de verba" aparecer.
  const SPEND_M1 = 16000
  const SPEND_M2 = 30000
  const SPEND_M3_PROJECTED = 96000

  // ---- Série diária por campanha + impressão perdida (só Pesquisa) ----
  const campaignRows: Record<string, unknown>[] = []
  for (const c of campaignDefs) {
    const days = [
      ...buildDailySeries(m1.year, m1.month0, SPEND_M1 * c.shareM1M2, c.cpa[0], 0),
      ...buildDailySeries(m2.year, m2.month0, SPEND_M2 * c.shareM1M2, c.cpa[1], 0),
      ...buildDailySeries(m3.year, m3.month0, Math.round(SPEND_M3_PROJECTED * c.shareM3 * elapsed), c.cpa[2], 0, todayDay),
    ]
    for (const d of days) {
      if (d.spend <= 0) continue
      campaignRows.push({
        connection_id: c.connId,
        external_campaign_id: c.id,
        external_campaign_name: c.name,
        client_id: clientId,
        channel: c.channel,
        snapshot_date: d.date,
        spend: d.spend,
        clicks: d.clicks,
        impressions: d.impressions,
        conversions: d.conversions,
        // E-commerce: a plataforma informa o valor de cada compra (ticket
        // médio ~R$ 210) — a receita sai desse valor real (definição 9).
        conversion_value: round2(d.conversions * 210 * randBetween(0.9, 1.1)),
        campaign_type: c.campaignType,
        campaign_status: 'ENABLED',
        ...(c.campaignType === 'SEARCH'
          ? { search_rank_lost_impression_share: round2(randBetween(12, 26)), search_budget_lost_impression_share: round2(randBetween(3, 11)) }
          : {}),
      })
    }
  }
  await insertInChunks(supabase, 'campaign_performance_snapshots', campaignRows)
  // Totais por dia (soma das campanhas) — usados só nos textos das análises.
  const byDay = new Map<string, { spend: number; conversions: number; value: number }>()
  for (const row of campaignRows) {
    const d = byDay.get(row.snapshot_date as string) ?? { spend: 0, conversions: 0, value: 0 }
    d.spend += row.spend as number
    d.conversions += row.conversions as number
    d.value += row.conversion_value as number
    byDay.set(row.snapshot_date as string, d)
  }
  const clientDays = [...byDay.entries()].map(([date, d]) => ({ date, ...d }))
  const spendBetween = (start: string, end: string) => clientDays.filter((d) => d.date >= start && d.date <= end).reduce((sum, d) => sum + d.spend, 0)
  // "Vendas do mês" informadas pela loja: um pouco abaixo das compras que as
  // plataformas atribuem (Meta e Google contam a mesma compra duas vezes às
  // vezes, e há pedidos cancelados) — número igual ao das plataformas não
  // seria crível.
  const platformPurchases = new Map<string, number>()
  for (const row of campaignRows) {
    const m = `${(row.snapshot_date as string).slice(0, 7)}-01`
    platformPurchases.set(m, (platformPurchases.get(m) ?? 0) + (row.conversions as number))
  }
  const SALES_SHARE = [0.91, 0.89, 0.92]
  await insertInChunks(
    supabase,
    'client_monthly_sales',
    [...platformPurchases.entries()].map(([month, purchases]) => {
      const idx = [r1.start, r2.start, r3.start].indexOf(month)
      return { client_id: clientId, month, sales: Math.round(purchases * (SALES_SHARE[idx] ?? 0.9)) }
    }),
  )

  // ---- "Grupos de Anúncios"/"Campanha" (Fase 50.C.1) — registro, não
  // chamada ao vivo. Keywords/termos/geo/dispositivo só fazem sentido
  // pras 2 campanhas do Google (a de Pesquisa fica completa; a PMax só
  // com dispositivo/geo/conversão, sem keyword — igual uma PMax real). ----
  function adGroup(id: string, name: string, spend: number, clicks: number, impressions: number, conversions: number, quality: number | null) {
    return { id, name, status: 'ACTIVE', spend: round2(spend), clicks, impressions, conversions, avgQualityScore: quality }
  }
  const searchInsights = {
    devices: [
      { device: 'MOBILE', spend: 9800, clicks: 2100, impressions: 48000, conversions: 180 },
      { device: 'DESKTOP', spend: 5200, clicks: 980, impressions: 19000, conversions: 95 },
      { device: 'TABLET', spend: 900, clicks: 160, impressions: 4200, conversions: 12 },
    ],
    topSearchTerms: [
      { term: 'loja aurora roupas femininas', clicks: 340, impressions: 2100, conversions: 28 },
      { term: 'vestido feminino online', clicks: 210, impressions: 1800, conversions: 15 },
      { term: 'acessórios femininos loja online', clicks: 150, impressions: 1200, conversions: 9 },
    ],
    topKeywords: [
      { keyword: 'loja aurora', clicks: 420, impressions: 1900, conversions: 38 },
      { keyword: 'vestido feminino', clicks: 260, impressions: 2400, conversions: 17 },
      { keyword: 'acessórios femininos online', clicks: 180, impressions: 1700, conversions: 11 },
    ],
    geoBreakdown: [
      { name: 'São Paulo, SP', clicks: 980, impressions: 12000, conversions: 92 },
      { name: 'Rio de Janeiro, RJ', clicks: 410, impressions: 5200, conversions: 34 },
      { name: 'Belo Horizonte, MG', clicks: 230, impressions: 2900, conversions: 18 },
    ],
    conversionBreakdown: [{ actionName: 'Compra', conversions: 287, conversionValue: 60270 }],
    ageRanges: [
      { range: '25-34', clicks: 1200, impressions: 22000, conversions: 110 },
      { range: '35-44', clicks: 980, impressions: 19000, conversions: 95 },
      { range: '45-54', clicks: 420, impressions: 9000, conversions: 32 },
    ],
    genders: [
      { gender: 'FEMALE', clicks: 2400, impressions: 48000, conversions: 240 },
      { gender: 'MALE', clicks: 500, impressions: 11000, conversions: 35 },
    ],
    bestTiming: { dayOfWeek: 'QUARTA', hourBucket: '19-21' },
  }
  await insertInChunks(supabase, 'demo_campaign_details', [
    {
      connection_id: googleConn.id,
      external_campaign_id: 'demo-aurora-google-pesquisa',
      ad_groups: [adGroup('demo-adset-pesquisa-marca', 'Marca — Loja Aurora', 6500, 1400, 9800, 140, 8.4), adGroup('demo-adset-pesquisa-generica', 'Genéricas — Moda Feminina', 9400, 1840, 61400, 147, 6.1)],
      insights: searchInsights,
    },
    {
      connection_id: googleConn.id,
      external_campaign_id: 'demo-aurora-google-pmax',
      ad_groups: [adGroup('demo-adset-pmax-1', 'Grupo de recursos — Catálogo completo', 11200, 2100, 88000, 232, null)],
      insights: {
        devices: [
          { device: 'MOBILE', spend: 7800, clicks: 1500, impressions: 62000, conversions: 165 },
          { device: 'DESKTOP', spend: 3400, clicks: 600, impressions: 26000, conversions: 67 },
        ],
        topSearchTerms: [],
        topKeywords: [],
        geoBreakdown: [
          { name: 'São Paulo, SP', clicks: 820, impressions: 32000, conversions: 98 },
          { name: 'Curitiba, PR', clicks: 310, impressions: 14000, conversions: 34 },
        ],
        conversionBreakdown: [{ actionName: 'Compra', conversions: 232, conversionValue: 48720 }],
        ageRanges: [],
        genders: [],
        bestTiming: null,
      },
    },
    {
      connection_id: metaConn.id,
      external_campaign_id: 'demo-aurora-meta-prospeccao',
      ad_groups: [adGroup('demo-adset-prosp-1', 'Interesse — Moda e Acessórios', 7200, 2400, 180000, 131, null), adGroup('demo-adset-prosp-2', 'Lookalike 1% — Compradores', 5800, 1850, 140000, 105, null)],
      insights: {},
    },
    {
      connection_id: metaConn.id,
      external_campaign_id: 'demo-aurora-meta-remarketing',
      ad_groups: [adGroup('demo-adset-remkt-1', 'Catálogo dinâmico — Visitantes 30 dias', 7800, 2600, 95000, 325, null)],
      insights: {},
    },
  ])

  // ---- Metas SMART ----
  const lastDay3 = r3.end
  await insertInChunks(supabase, 'smart_goals', [
    { title: 'Manter ROAS acima de 4,5', client_id: clientId, metric_type: 'roas', target_value: 4.5, current_value: null, target_date: lastDay3, status: 'on_track' },
    { title: 'CPA médio abaixo de R$45', client_id: clientId, metric_type: 'cpa', target_value: 45, current_value: null, target_date: lastDay3, status: 'on_track' },
    { title: 'Faturamento de R$ 450 mil no mês', client_id: clientId, metric_type: 'faturamento', target_value: 450000, current_value: null, target_date: lastDay3, status: 'on_track' },
  ])

  // ---- Catálogo (leve — não é o foco do pedido pra esse cliente) ----
  await insertInChunks(supabase, 'catalog_entries', [
    { client_id: clientId, catalog_type: 'criativo', tipo: 'video', conteudo: 'Vídeo — nova coleção, modelo usando 3 looks', origem: 'manual', status: 'aprovado_implementado', prioridade: 'alta', rating: 5 },
    { client_id: clientId, catalog_type: 'criativo', tipo: 'headline', conteudo: 'Nova coleção chegou — frete grátis', origem: 'ia', status: 'aprovado_implementado', prioridade: 'alta', rating: 4 },
    { client_id: clientId, catalog_type: 'criativo', tipo: 'headline', conteudo: 'Até 30% off essa semana', origem: 'manual', status: 'em_teste', prioridade: 'media', rating: null },
    { client_id: clientId, catalog_type: 'segmentacao', tipo: null, conteudo: 'Lookalike 1% — compradores últimos 180 dias', origem: 'manual', status: 'aprovado_implementado', prioridade: 'alta', rating: null },
  ])

  // ---- Workflows (leve) ----
  await insertInChunks(supabase, 'tasks', [
    { title: 'Atualizar feed do catálogo (Google Merchant Center)', client_id: clientId, project_id: project.id, category: 'Gestão de tráfego', priority: 'high', status: 'done', due_date: r2.start },
    { title: 'Revisar públicos com fadiga de anúncio', client_id: clientId, project_id: project.id, category: 'Gestão de tráfego', priority: 'medium', status: 'done', due_date: r2.start },
    { title: 'Subir o orçamento da campanha de Natal (aguarda aprovação por escrito)', client_id: clientId, project_id: project.id, category: 'Gestão de tráfego', priority: 'high', status: 'in_progress', due_date: r3.end },
  ])

  // ---- Tarefas do cliente ----
  const approvalDue = addDaysIso(todayISO, 2)
  await insertInChunks(supabase, 'client_tasks', [
    { title: 'Enviar fotos da nova coleção para os anúncios', client_id: clientId, project_id: null, category: 'Criativos', priority: 'high', due_date: r2.start, recurrence_interval: null },
    // Prazo ANTES de a verba incluída estourar (Anexo 4.6: sem aprovação, o
    // gasto para no limite) — 2 dias a partir de hoje.
    { title: 'Aprovar por escrito a verba extra da campanha de Natal', client_id: clientId, project_id: null, category: 'Acompanhamento', priority: 'high', due_date: approvalDue, recurrence_interval: null },
    { title: 'Conferir o feed de produtos (preço e estoque) toda semana', client_id: clientId, project_id: null, category: 'Rotina', priority: 'medium', due_date: addDaysIso(todayISO, (5 - new Date(`${todayISO}T12:00:00Z`).getUTCDay() + 7) % 7), recurrence_interval: '7' }, // próxima sexta
  ])
  await supabase.from('client_tasks').update({ status: 'done', completed_at: new Date().toISOString() }).eq('client_id', clientId).eq('title', 'Enviar fotos da nova coleção para os anúncios')

  // ---- Análise do Gestor: 12 semanais (curta) + 3 estratégicas mensais ----
  function mondayOf(d: Date): Date {
    const dow = d.getUTCDay()
    const diff = (dow + 6) % 7
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diff))
  }
  const thisMonday = mondayOf(new Date(`${todayISO}T00:00:00Z`))
  const weeks: { start: string; end: string }[] = []
  for (let w = 11; w >= 0; w--) {
    const start = new Date(Date.UTC(thisMonday.getUTCFullYear(), thisMonday.getUTCMonth(), thisMonday.getUTCDate() - w * 7))
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + 6))
    weeks.push({ start: isoDate(start), end: isoDate(end) })
  }

  const alertPool = [
    'Nenhum anúncio com sinal de fadiga essa semana.',
    'Criativo "Remarketing — vídeo 1" com frequência subindo, já marcado pra troca na próxima rodada.',
    'CPA da Pesquisa subiu levemente, dentro da variação normal — sem ação necessária.',
    'Público lookalike 1% com CTR acima da média, aumentamos o orçamento dele.',
    'Campanha Performance Max estabilizou depois do último ajuste do feed.',
    'Anúncio principal da Prospecção começando a saturar — novo criativo entra semana que vem.',
  ]
  const weeklyRows: Record<string, unknown>[] = []
  // Só semanas já fechadas (a da semana atual sai na segunda que vem).
  weeks.forEach((w, idx) => {
    if (w.end >= todayISO) return
    const weekDays = clientDays.filter((d) => d.date >= w.start && d.date <= w.end)
    const spend = weekDays.reduce((s, d) => s + d.spend, 0)
    const conversions = weekDays.reduce((s, d) => s + d.conversions, 0)
    const revenue = weekDays.reduce((s, d) => s + d.value, 0)
    const roas = spend > 0 ? revenue / spend : 0
    const natal = w.end >= r3.start
    const blackFriday = !natal && w.start <= `${r2.start.slice(0, 8)}28` && w.end >= `${r2.start.slice(0, 8)}24`
    weeklyRows.push({
      client_id: clientId,
      period_start: w.start,
      period_end: w.end,
      tipo: 'periodica',
      status: 'publicada',
      published_at: new Date(new Date(`${w.end}T18:00:00Z`).getTime()).toISOString(),
      resumo: `Semana de ${ddmm(w.start)} a ${ddmm(w.end)}: investimento de ${brl(spend)}, ${conversions} compras, ROAS ${roas.toFixed(1).replace('.', ',')}.${natal ? ' Verba maior por causa da campanha de Natal.' : blackFriday ? ' Semana da Black Friday.' : ''}`,
      diagnostico: roas >= 4.5 ? 'Semana dentro da meta, sem alerta crítico.' : 'Semana um pouco abaixo da média, acompanhando de perto antes de ajustar.',
      otimizacoes_realizadas: natal
        ? 'Orçamento da campanha de Natal aumentado nas 4 campanhas, priorizando Pesquisa e Prospecção.'
        : 'Revisão de lances e públicos conforme o ritmo da semana.',
      creatives_used_snapshot: Math.min(15, 3 + (idx % 4)),
      changes_used_snapshot: Math.min(12, 2 + (idx % 3)),
      proximos_passos: [{ titulo: 'Acompanhar ritmo de verba e CPA na próxima semana', data: null }],
      pendencias_cliente_texto: null,
      extra_fields: { alertas: alertPool[idx % alertPool.length] },
    })
  })
  await insertInChunks(supabase, 'manager_analyses', weeklyRows)

  const monthlyStrategicRows = [
    {
      client_id: clientId,
      period_start: r1.start,
      period_end: r1.end,
      tipo: 'estrategica_mensal',
      status: 'publicada',
      published_at: new Date(Date.UTC(m1.year, m1.month0 + 1, 3)).toISOString(),
      resumo: `Mês estável: ${brl(spendBetween(r1.start, r1.end))} investidos, ROAS acima de 4,5. Iniciamos o planejamento de pós-venda.`,
      diagnostico: 'Mix Google/Meta equilibrado, CPA dentro da meta nas 2 plataformas. Primeiros passos de pós-venda (mensagens de reativação no WhatsApp) desenhados, entram em operação no mês 2.',
      otimizacoes_realizadas: 'Revisão de públicos de prospecção, ajuste de lance na Pesquisa.',
      creatives_used_snapshot: 6,
      changes_used_snapshot: 5,
      proximos_passos: [
        { titulo: 'Ativar mensagens de pós-venda/reativação (LTV)', data: r2.start },
        { titulo: 'Testar aumento gradual de verba na Performance Max', data: r2.start },
      ],
      pendencias_cliente_texto: null,
      extra_fields: {
        concorrencia: 'Dois concorrentes diretos aumentaram investimento em mídia paga no período — acompanhando impacto no CPC.',
        parcela_impressoes_perdida: 'Pesquisa perdendo ~15-20% de impressão por posição (orçamento suficiente, falta de lance em termos de cauda longa).',
        cenario_escala: 'Espaço pra aumentar verba em Performance Max sem perder eficiência, dado o volume de catálogo.',
        riscos: 'Nenhum risco crítico identificado no período.',
      },
    },
    {
      client_id: clientId,
      period_start: r2.start,
      period_end: r2.end,
      tipo: 'estrategica_mensal',
      status: 'publicada',
      published_at: new Date(Date.UTC(m2.year, m2.month0 + 1, 3)).toISOString(),
      resumo: `Mês de consolidação: ${brl(spendBetween(r2.start, r2.end))} investidos (verba maior na Black Friday), ROAS em torno de 5. Pós-venda ativo, primeiras reativações confirmadas.`,
      diagnostico: 'Mensagens de pós-venda/reativação (LTV) no WhatsApp Business já em operação, com primeiras recompras atribuídas. Performance Max absorveu bem o aumento de verba testado no fim do mês 1.',
      otimizacoes_realizadas: 'Aumento de verba em Performance Max, novo criativo de vídeo na Remarketing, ativação do fluxo de pós-venda.',
      creatives_used_snapshot: 8,
      changes_used_snapshot: 7,
      proximos_passos: [
        { titulo: 'Avaliar aumento de verba geral pro mês 3', data: r3.start },
        { titulo: 'Expandir lookalike de compradores recorrentes', data: r3.start },
      ],
      pendencias_cliente_texto: null,
      extra_fields: {
        concorrencia: 'Concorrência estabilizou o investimento — sem pressão adicional de CPC no período.',
        parcela_impressoes_perdida: 'Pesquisa reduziu a perda por posição pra ~10-14%, depois do ajuste de lance.',
        cenario_escala: 'Cenário positivo pra escalar verba no mês 3, mantendo o ROAS acima de 4,5.',
        riscos: 'Dependência alta da Performance Max — vale diversificar com mais uma frente no Google.',
      },
    },
    {
      client_id: clientId,
      period_start: r3.start,
      period_end: r3.end,
      tipo: 'estrategica_mensal',
      // Mês atual ainda aberto: a estratégica sai no dia 3 do mês seguinte.
      status: 'rascunho',
      published_at: null,
      resumo: `Campanha de Natal: investimento projetado acima da verba incluída no plano (~${brl(SPEND_M3_PROJECTED)}), com aprovação prévia pendente de confirmação formal do cliente.`,
      diagnostico: 'Resultado justificou o aumento de verba (ROAS seguindo acima de 5) — o "Ritmo de verba" já avisou que o mês vai passar da verba gerenciada incluída no plano Dominação (R$90.000), então o modificador do Anexo I se aplica, mediante aprovação prévia por escrito.',
      otimizacoes_realizadas: 'Aumento de verba em todas as 4 campanhas, priorizando Pesquisa e Prospecção (maior ROAS marginal).',
      creatives_used_snapshot: 11,
      changes_used_snapshot: 9,
      proximos_passos: [
        { titulo: 'Confirmar aprovação formal do aumento de verba com o cliente', data: approvalDue },
        { titulo: 'Planejar cenário de escala pro próximo trimestre', data: isoDate(new Date(Date.UTC(m3.year, m3.month0 + 1, 10))) },
      ],
      pendencias_cliente_texto: 'Confirmar por escrito a aprovação do investimento acima da verba incluída (cláusula 4.6 do Anexo I).',
      extra_fields: {
        concorrencia: 'Sazonalidade favorável no setor — todos os concorrentes aumentando investimento, janela de oportunidade.',
        parcela_impressoes_perdida: 'Pesquisa voltou a perder impressão por orçamento (~8-12%) depois do aumento de demanda — espaço real pra crescer mais.',
        cenario_escala: 'Cenário de escala agressiva válido enquanto o ROAS seguir acima de 4,5 — monitorar semana a semana.',
        riscos: 'Risco de fadiga de público em Prospecção se o ritmo de aumento continuar no próximo mês sem diversificar criativo.',
      },
    },
  ]
  await insertInChunks(supabase, 'manager_analyses', monthlyStrategicRows)

  // ---- Reuniões semanais + 1 de emergência usada no mês ----
  // Nota: `is_emergency` precisa estar em TODAS as linhas (mesmo tendo
  // default false no banco) — o mesmo comportamento do PostgREST já
  // achado no insert de `approvals` na Fase 50.C: chave ausente numa
  // linha do array vira NULL explícito, não o default da coluna.
  // Passada = concluída; a próxima (desta semana ou da seguinte) = agendada.
  const nextMonday = isoDate(new Date(Date.UTC(thisMonday.getUTCFullYear(), thisMonday.getUTCMonth(), thisMonday.getUTCDate() + 7)))
  const meetingRows: Record<string, unknown>[] = [...weeks.map((w) => w.start), nextMonday].map((start, idx) => {
    const at = new Date(`${start}T15:00:00Z`)
    return {
      title: `Reunião semanal — semana ${idx + 1}`,
      client_id: clientId,
      date: at.toISOString(),
      meeting_link: 'https://meet.google.com/demo-aurora-semanal',
      status: at.getTime() < Date.now() ? 'completed' : 'scheduled',
      is_emergency: false,
    }
  }).filter((m, idx, all) => m.status === 'completed' || all.findIndex((x) => x.status === 'scheduled') === idx)
  meetingRows.push({
    title: 'Reunião de Emergência — pico de investimento do mês',
    client_id: clientId,
    date: new Date(`${r3.start}T11:00:00Z`).toISOString(),
    meeting_link: 'https://meet.google.com/demo-aurora-emergencia',
    status: 'completed',
    is_emergency: true,
  })
  await insertInChunks(supabase, 'meetings', meetingRows)

  // ---- Arquivos + aprovações ----
  await insertInChunks(supabase, 'file_items', [{ name: 'Catálogo_NovaColecao.pdf', client_id: clientId, folder: 'Criativos', file_url: 'https://upload.wikimedia.org/wikipedia/commons/8/8d/Example.pdf', file_type: 'application/pdf' }])
  await insertInChunks(supabase, 'approvals', [
    { title: 'Vídeo — nova coleção (3 looks)', client_id: clientId, file_url: 'https://picsum.photos/seed/aurora-video/1280/720', file_type: 'video/mp4', status: 'approved', feedback: 'Aprovado!', requires_explicit_approval: false },
  ])

  // ---- Health Score em atenção + 1 alerta aberto (problema real,
  // ainda não resolvido — mostra como ele aparece antes de ser tratado) ----
  await insertInChunks(supabase, 'metric_alert_thresholds', [{ client_id: clientId, metric: 'cpa', comparison: 'above', threshold_value: 50, enabled: true }])
  await insertInChunks(supabase, 'alerts', [
    { title: 'CPA acima do limite configurado', message: `CPA nos últimos 7 dias acima de R$50 na campanha de Prospecção — verificar fadiga de público.`, client_id: clientId, severity: 'medium', category: 'limiar_metrica', resolved: false },
  ])

  await seedAuroraCompetitors(supabase, clientId, r2.start, r3.start)
  await seedServiceReview(supabase, clientId, {
    reference_month: r2.start,
    measure_month: r3.start,
    published_at: new Date(Date.UTC(m2.year, m2.month0, 26, 15)).toISOString(),
    current_quick_replies: '/oi Olá! Em que posso ajudar?\n/frete O frete aparece no carrinho.',
    process_changes: 'Responder as dúvidas de tamanho e troca no direct em até 30 minutos; enviar o link do produto na mesma mensagem.',
    next_month_goal: 'Conversas que viram compra de 18% para 28%.',
    conversations: [
      ...Array.from({ length: 5 }, () => ({ final_label: 'perdido', first_response_minutes: 90, loss_point: 'sem_resposta', lead_question: 'Tem o vestido no tamanho M?', clinic_answer: '' })),
      ...Array.from({ length: 4 }, () => ({ final_label: 'perdido', first_response_minutes: 20, loss_point: 'so_preco', lead_question: 'Quanto fica com frete?', clinic_answer: 'Depende do CEP.' })),
      ...Array.from({ length: 3 }, () => ({ final_label: 'perdido', first_response_minutes: 15, loss_point: 'preco_alto', lead_question: 'Tem cupom?', clinic_answer: 'No momento não.' })),
      ...Array.from({ length: 2 }, () => ({ final_label: 'perdido', first_response_minutes: 25, loss_point: 'sumiu_meio', lead_question: 'E a troca, como funciona?', clinic_answer: 'Até 7 dias.' })),
      ...Array.from({ length: 4 }, () => ({ final_label: 'venda', first_response_minutes: 5, loss_point: 'outro', lead_question: 'Chega até sexta?', clinic_answer: 'Chega sim, segue o link.' })),
    ],
    responses: [
      { loss_point: 'sem_resposta', shortcut: '/tamanho', message: 'Temos sim! Segue o link com a tabela de medidas e os tamanhos disponíveis.', why: 'Resposta rápida com o link evita perder a compra.', status: 'aprovada' },
      { loss_point: 'so_preco', shortcut: '/frete', message: 'Me passa o seu CEP que eu calculo o frete agora. Acima de R$ 299 o frete é grátis.', why: 'Transforma a dúvida de preço em próximo passo.', status: 'aprovada' },
      { loss_point: 'preco_alto', shortcut: '/primeira', message: 'Na primeira compra você tem 10% com o cupom BEMVINDA.', why: 'Oferta já existente da loja para a objeção de preço.', status: 'aprovada' },
    ],
  })
}

/** Análise de concorrentes (Dominação): 3 concorrentes, mês anterior
 * publicado e mês atual em rascunho. Só dados fictícios. */
async function seedAuroraCompetitors(supabase: SupabaseClient, clientId: string, prevMonth: string, curMonth: string): Promise<void> {
  const { data: comps, error } = await supabase
    .from('competitors')
    .insert([
      { client_id: clientId, name: 'Boutique Lírio (demo)', instagram: '@boutiquelirio.demo', site_url: 'https://exemplo.invalid/lirio', reason: 'Mesmo público e faixa de preço' },
      { client_id: clientId, name: 'Moda Jasmim (demo)', instagram: '@modajasmim.demo', site_url: 'https://exemplo.invalid/jasmim', reason: 'Disputa os mesmos termos no Google' },
      { client_id: clientId, name: 'Ateliê Íris (demo)', instagram: '@ateliris.demo', site_url: 'https://exemplo.invalid/iris', reason: 'Concorrente local que cresceu no Instagram' },
    ])
    .select('id, name')
  if (error) throw error
  const id = (name: string) => (comps ?? []).find((c) => String(c.name).startsWith(name))!.id as string
  const entry = (competitor_id: string | null, v: Record<string, unknown>) => ({
    competitor_id,
    meta_active_ads: null, google_advertises: null, google_ads_count: null, formats: [], new_ads_month: null, oldest_ad_days: null,
    main_offer: null, ad_destination: null, maps_rating: null, maps_reviews: null, responds_reviews: null, instagram_followers: null,
    instagram_posts_month: null, page_speed_mobile: null, whatsapp_response_minutes: null, auction_overlap_rate: null, auction_impression_share: null, notes: null,
    ...v,
  })
  const months: Array<{ month: string; published: boolean; k: number }> = [
    { month: prevMonth, published: true, k: 0 },
    { month: curMonth, published: false, k: 1 },
  ]
  for (const m of months) {
    const { data: analysis, error: aErr } = await supabase
      .from('competitor_analyses')
      .insert({
        client_id: clientId,
        reference_month: m.month,
        status: m.published ? 'publicada' : 'rascunho',
        best_competitor_id: id('Moda Jasmim'),
        alerts: m.published ? 'Moda Jasmim aumentou os anúncios ativos e aparece em 40% dos leilões de Pesquisa em que a loja aparece.' : null,
        opportunities: m.published ? 'Nenhum concorrente responde as avaliações do Google; a loja pode se destacar respondendo todas.' : null,
        actions: m.published ? [{ titulo: 'Responder todas as avaliações do Google', data: curMonth }] : [],
        published_at: m.published ? new Date(`${curMonth}T15:00:00Z`).toISOString() : null,
      })
      .select('id')
      .single()
    if (aErr) throw aErr
    const rows = [
      entry(null, { meta_active_ads: 18 + m.k * 3, google_advertises: true, google_ads_count: 6, formats: ['video', 'carrossel'], new_ads_month: 5, oldest_ad_days: 60, main_offer: 'Frete grátis acima de R$ 299', ad_destination: 'site', maps_rating: 4.6, maps_reviews: 210, responds_reviews: false, instagram_followers: 48000 + m.k * 1200, instagram_posts_month: 14, page_speed_mobile: 62, whatsapp_response_minutes: 30 }),
      entry(id('Boutique Lírio'), { meta_active_ads: 9, google_advertises: false, formats: ['imagem'], new_ads_month: 2, oldest_ad_days: 120, main_offer: '10% na primeira compra', ad_destination: 'whatsapp', maps_rating: 4.3, maps_reviews: 85, responds_reviews: false, instagram_followers: 22000, instagram_posts_month: 8, page_speed_mobile: 48 }),
      entry(id('Moda Jasmim'), { meta_active_ads: 24 + m.k * 4, google_advertises: true, google_ads_count: 9, formats: ['video', 'carrossel', 'imagem'], new_ads_month: 8, oldest_ad_days: 45, main_offer: 'Frete grátis + troca fácil', ad_destination: 'site', maps_rating: 4.7, maps_reviews: 340, responds_reviews: false, instagram_followers: 61000, instagram_posts_month: 20, page_speed_mobile: 71, auction_overlap_rate: 40, auction_impression_share: 38 }),
      entry(id('Ateliê Íris'), { meta_active_ads: 6, google_advertises: false, formats: ['video'], new_ads_month: 3, oldest_ad_days: 30, main_offer: 'Peças exclusivas', ad_destination: 'whatsapp', maps_rating: 4.9, maps_reviews: 60, responds_reviews: true, instagram_followers: 15000 + m.k * 2500, instagram_posts_month: 25, page_speed_mobile: 55 }),
    ]
    await insertInChunks(supabase, 'competitor_analysis_entries', rows.map((r) => ({ analysis_id: analysis.id, ...r })))
  }
}

// ---------------------------------------------------------------------------
// Fase 64, Parte 4 — cliente demo "Auditoria (demo)" para a bateria de testes
// da C.A.S.S.I.E. (modo Auditora): 8 problemas plantados de propósito e NADA
// além deles (sem incidente, alerta grave ou tarefa do Kanban atrasada), pra
// medir acerto e falso alarme. Sem login de cliente; só dados fictícios.
//   1. CPA dos últimos 7 dias ~49% acima da meta (R$ 67 x R$ 45);
//   2. "Prospecção — Formulário" com gasto e 0 conversões nos últimos 3 dias;
//   3. "Remarketing — Carrossel" com CTR caindo 2 semanas seguidas (2,2% →
//      1,5% → 1,0%) e investimento estável (fadiga, por campanha);
//   4. tarefa do cliente (Workflows do Cliente) atrasada há 6 dias;
//   5. ritmo de verba projetando ~R$ 108 mil no mês, acima dos R$ 90 mil do
//      plano Dominação;
//   6. 15 leads em "Novo" há 4 a 9 dias;
//   7. última Análise do Gestor publicada há 45 dias (plano pede semanal);
//   8. teste A/B rodando há 40 dias sem decisão.
const AUDITORIA_NAME = 'Auditoria (demo)'

async function ensureAuditoriaShell(supabase: SupabaseClient): Promise<string> {
  const fields = { is_demo: true, status: 'active', plan: 'dominacao', chosen_platform: 'meta', average_ticket: 300, leads_to_close: 5, contract_start_date: addDaysIso(todayIso(), -89) }
  const { data: existing, error: findError } = await supabase.from('clients').select('id').eq('name', AUDITORIA_NAME).maybeSingle()
  if (findError) throw findError
  if (existing) {
    const { error } = await supabase.from('clients').update(fields).eq('id', existing.id)
    if (error) throw error
    return existing.id as string
  }
  const { data: created, error: insertError } = await supabase
    .from('clients')
    .insert({ name: AUDITORIA_NAME, company: 'Conta fictícia para testes da Auditora', email: 'auditoria@exemplo.invalid', ...fields })
    .select('id')
    .single()
  if (insertError) throw insertError
  return created.id as string
}

async function seedAuditoria(supabase: SupabaseClient, clientId: string, todayISO: string): Promise<void> {
  const dayMs = 86_400_000
  const todayMs = Date.parse(`${todayISO}T00:00:00Z`)
  const daysAgo = (n: number) => isoDate(new Date(todayMs - n * dayMs))
  const dayOfMonth = new Date(todayMs).getUTCDate()
  const span = Math.max(28, dayOfMonth) // cobre as 3 semanas dos detectores e o mês corrente

  const { data: metaAsset, error: metaAssetErr } = await supabase
    .from('digital_assets')
    .insert({ name: 'Meta Ads — Auditoria', client_id: clientId, type: 'ad_account', platform: 'meta_ads', status: 'active' })
    .select('id')
    .single()
  if (metaAssetErr) throw metaAssetErr
  const { data: metaConn, error: metaConnErr } = await supabase
    .from('digital_asset_connections')
    .insert({ digital_asset_id: metaAsset.id, provider: 'meta_ads', status: 'connected', external_account_id: 'act_demo_auditoria', external_account_name: 'Auditoria (demo)', last_synced_at: new Date().toISOString() })
    .select('id')
    .single()
  if (metaConnErr) throw metaConnErr

  const { data: formAsset, error: formAssetErr } = await supabase
    .from('digital_assets')
    .insert({ name: 'Formulário — Auditoria', client_id: clientId, type: 'google_forms', status: 'active' })
    .select('id')
    .single()
  if (formAssetErr) throw formAssetErr
  const { data: formConn, error: formConnErr } = await supabase
    .from('digital_asset_connections')
    .insert({ digital_asset_id: formAsset.id, provider: 'google_forms', status: 'connected', external_account_id: 'demo-form-auditoria', external_account_name: 'Formulário — Auditoria', last_synced_at: new Date().toISOString() })
    .select('id')
    .single()
  if (formConnErr) throw formConnErr

  // Projeto principal (sem teste) + projeto de teste A/B rodando há 40 dias.
  const { data: mainProject, error: mainErr } = await supabase
    .from('projects')
    .insert({ title: 'Captação — Auditoria', client_id: clientId, status: 'active', platform: 'meta_ads', conversion_type: 'leads', test_type: 'nenhum', start_date: daysAgo(90), icp: 'Conta fictícia de testes da Auditora.' })
    .select('id')
    .single()
  if (mainErr) throw mainErr
  const { data: abProject, error: abErr } = await supabase
    .from('projects')
    .insert({ title: 'Teste A/B — Criativo (vídeo x estático)', client_id: clientId, status: 'active', platform: 'meta_ads', conversion_type: 'leads', test_type: 'anuncio', test_min_spend: 2000, start_date: daysAgo(40), icp: 'Conta fictícia de testes da Auditora.' })
    .select('id')
    .single()
  if (abErr) throw abErr

  // Volumes por dia (spend R$, impressões, cliques, conversões) por campanha.
  const campaigns = [
    {
      id: 'demo-audit-prospeccao', name: 'Prospecção — Formulário', project: mainProject.id,
      day: (age: number) => ({ spend: 1200, impressions: 16000, clicks: 320, conversions: age <= 2 ? 0 : 6 }),
    },
    {
      id: 'demo-audit-remarketing', name: 'Remarketing — Carrossel', project: mainProject.id,
      day: (age: number) => ({ spend: 1200, impressions: 16000, clicks: age <= 6 ? 160 : age <= 13 ? 240 : 352, conversions: 4 }),
    },
    { id: 'demo-audit-teste-a', name: 'Teste A — Vídeo', project: abProject.id, day: () => ({ spend: 600, impressions: 8000, clicks: 140, conversions: 3 }) },
    { id: 'demo-audit-teste-b', name: 'Teste B — Estático', project: abProject.id, day: () => ({ spend: 600, impressions: 8000, clicks: 130, conversions: 3 }) },
  ]
  for (const c of campaigns) {
    const { error } = await supabase
      .from('project_campaign_links')
      .insert({ project_id: c.project, connection_id: metaConn.id, external_campaign_id: c.id, external_campaign_name: c.name, last_known_status: 'ENABLED' })
    if (error) throw error
  }

  const campaignRows: Record<string, unknown>[] = []
  for (let age = span - 1; age >= 0; age--) {
    const date = daysAgo(age)
    for (const c of campaigns) {
      const v = c.day(age)
      campaignRows.push({
        connection_id: metaConn.id, external_campaign_id: c.id, external_campaign_name: c.name, client_id: clientId,
        channel: 'meta_ads', snapshot_date: date, ...v, campaign_type: 'LEAD_GENERATION', campaign_status: 'ENABLED',
      })
    }
  }
  await insertInChunks(supabase, 'campaign_performance_snapshots', campaignRows)

  // 15 leads parados em "Novo" (4 a 9 dias) + 10 já qualificados (sem dado pessoal).
  const leadRows: Record<string, unknown>[] = []
  for (let i = 0; i < 25; i++) {
    const stale = i < 15
    const submittedAt = new Date(todayMs - (stale ? 4 + (i % 6) : 1 + (i % 2)) * dayMs + 15 * 3_600_000).toISOString()
    leadRows.push({ connection_id: formConn.id, external_response_id: `demo-audit-${i}`, client_id: clientId, submitted_at: submittedAt, status: stale ? 'novo' : 'qualificado' })
  }
  await insertInChunks(supabase, 'form_responses', leadRows)

  await insertInChunks(supabase, 'smart_goals', [
    { title: 'Custo por lead abaixo de R$ 45', client_id: clientId, metric_type: 'cpl', target_value: 45, current_value: null, status: 'on_track' },
  ])

  await insertInChunks(supabase, 'client_tasks', [
    { title: 'Enviar o acesso ao domínio do site', client_id: clientId, project_id: null, category: 'Acessos', priority: 'high', due_date: daysAgo(6) },
  ])

  const { error: analysisErr } = await supabase.from('manager_analyses').insert({
    client_id: clientId,
    period_start: daysAgo(52),
    period_end: daysAgo(46),
    tipo: 'periodica',
    status: 'publicada',
    published_at: new Date(todayMs - 45 * dayMs + 12 * 3_600_000).toISOString(),
    resumo: 'Semana de ajustes de público (análise de exemplo da conta de testes).',
    diagnostico: 'Dados fictícios para a bateria de testes da C.A.S.S.I.E.',
    otimizacoes_realizadas: 'Ajuste de públicos.',
    proximos_passos: [],
  })
  if (analysisErr) throw analysisErr
}

/** Apaga do Storage os prints (concorrentes e revisão de atendimento) dos
 * clientes demo — as linhas somem no remove_demo_data, os arquivos não. */
async function removeDemoPrints(supabase: SupabaseClient): Promise<void> {
  const { data: demo, error } = await supabase.from('clients').select('id').eq('is_demo', true)
  if (error) throw error
  const ids = (demo ?? []).map((c) => c.id as string)
  if (ids.length === 0) return
  const { data: cycles } = await supabase.from('service_review_cycles').select('id').in('client_id', ids)
  const cycleIds = (cycles ?? []).map((c) => c.id as string)
  if (cycleIds.length > 0) {
    const { data: prints } = await supabase.from('service_review_prints').select('storage_path').in('cycle_id', cycleIds)
    const paths = (prints ?? []).map((p) => p.storage_path as string)
    if (paths.length > 0) await supabase.storage.from('service-review-prints').remove(paths)
  }
  const { data: comps } = await supabase.from('competitors').select('id').in('client_id', ids)
  const compIds = (comps ?? []).map((c) => c.id as string)
  if (compIds.length > 0) {
    const { data: prints } = await supabase.from('competitor_prints').select('storage_path').in('competitor_id', compIds)
    const paths = (prints ?? []).map((p) => p.storage_path as string)
    if (paths.length > 0) await supabase.storage.from('competitor-prints').remove(paths)
  }
}

async function handleRecreate(req: Request) {
  const auth = await requireAdminOrGestor(req)
  if (auth instanceof Response) return auth

  const supabase = getServiceClient()

  // Marca os 2 clientes demo ANTES de limpar, pra remove_demo_data()
  // já pegar tudo de uma vez — inclusive o histórico de teste antigo da
  // Loja Aurora, na 1ª conversão dela (confirmado com o usuário: ela
  // nunca foi um cliente real, só uma conta de testes — seguro limpar).
  // "Hoje" no fuso das métricas (America/Manaus) — o mesmo de todas as telas.
  const today = todayIso()
  let lojaAuroraId: string | null
  let clinicaSorrisoId: string
  let bellaId: string
  let auditoriaId: string
  try {
    lojaAuroraId = await ensureLojaAuroraDemoFlag(supabase)
    clinicaSorrisoId = await ensureLeadClinicShell(supabase, SORRISO, today)
    bellaId = await ensureLeadClinicShell(supabase, BELLA, today)
    auditoriaId = await ensureAuditoriaShell(supabase)
    await removeDemoPrints(supabase)
  } catch (err) {
    return dbErrorResponse('handleRecreate: garantir clientes demo', err as { message: string })
  }

  const { error: removeError } = await supabase.rpc('remove_demo_data')
  if (removeError) return dbErrorResponse('handleRecreate: remover dado antigo', removeError)

  await seedLeadClinic(supabase, clinicaSorrisoId, today, SORRISO)
  await seedLeadClinic(supabase, bellaId, today, BELLA)
  if (lojaAuroraId) await seedLojaAurora(supabase, lojaAuroraId, today)
  await seedAuditoria(supabase, auditoriaId, today)

  // Metas (valor e status) e cache do Health Score pelo módulo único (mesmo
  // código do cron), e o Health Score calculado (nada de nota digitada).
  const demoIds = [clinicaSorrisoId, bellaId, auditoriaId, ...(lojaAuroraId ? [lojaAuroraId] : [])]
  try {
    await refreshClientCaches(supabase, demoIds, today)
  } catch (err) {
    return dbErrorResponse('handleRecreate: recalcular metas', err as { message: string })
  }
  for (const id of demoIds) {
    const { error: hsError } = await supabase.rpc('recompute_client_health_score', { p_client_id: id })
    if (hsError) return dbErrorResponse('handleRecreate: Health Score', hsError)
  }

  // Fase 50.E — login do Portal do Cliente pros 2 clientes demo (senha
  // fixa documentada fora do git, ver `.env.local` (DEMO_LOGIN_*)).
  try {
    await ensureDemoClientUser(supabase, clinicaSorrisoId, SORRISO.loginEmail, SORRISO.loginName)
    await ensureDemoClientUser(supabase, bellaId, BELLA.loginEmail, BELLA.loginName)
    if (lojaAuroraId) await ensureDemoClientUser(supabase, lojaAuroraId, 'demo@lojaaurora.com', 'Rafael Costa')
  } catch (err) {
    return dbErrorResponse('handleRecreate: garantir login dos clientes demo', err as { message: string })
  }

  return jsonResponse({ ok: true, clinicaSorrisoId, bellaId, lojaAuroraId, auditoriaId })
}

async function handleRemove(req: Request) {
  const auth = await requireAdminOrGestor(req)
  if (auth instanceof Response) return auth

  const supabase = getServiceClient()
  try {
    await removeDemoPrints(supabase)
  } catch (err) {
    return dbErrorResponse('handleRemove: apagar prints demo', err as { message: string })
  }
  const { error } = await supabase.rpc('remove_demo_data')
  if (error) return dbErrorResponse('handleRemove: remover dado demo', error)
  return jsonResponse({ ok: true })
}

async function routeRequest(req: Request, url: URL): Promise<Response> {
  try {
    if (req.method === 'POST' && url.pathname.endsWith('/recreate')) return await handleRecreate(req)
    if (req.method === 'POST' && url.pathname.endsWith('/remove')) return await handleRemove(req)
    return jsonResponse({ error: 'Rota não encontrada. Use /recreate ou /remove.' }, 404)
  } catch (err) {
    console.error('[demo-data] erro inesperado:', err)
    await logServerError('demo-data', 'erro inesperado', err)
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
