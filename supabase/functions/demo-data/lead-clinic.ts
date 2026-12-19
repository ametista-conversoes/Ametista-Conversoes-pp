// Ametista Conversões — gerador das clínicas de demonstração que captam leads
// (formulário + WhatsApp): Clínica Sorriso (Validação, só Meta Ads) e Clínica
// Bella Estética (Escala, Meta + Google Ads).
//
// Um gerador só, com um perfil por plano. Regras:
// - 3 meses civis terminando hoje (contratação no dia 1 do 1º mês; os
//   anúncios entram na semana 3, como no Plano de 90 dias do Obsidian);
// - verba, metas, cadência de análise e reunião, plataformas e recursos
//   seguem o plano (proposta v10): Validação R$ 3.000/mês só Meta, análise e
//   reunião mensais; Escala ~R$ 7.000/mês Meta + Google, quinzenais;
// - todo texto que cita número (análises, resultado de teste) é montado
//   DEPOIS dos dados, com os números gerados — nada de "melhor mês" escrito à
//   mão;
// - teste A/B ativo sempre com menos de 30 dias e com nome próprio (não o do
//   projeto); teste encerrado fica com o projeto concluído;
// - reunião passada fica concluída, só a próxima fica agendada;
// - nenhum dado pessoal real nem dado de saúde (leads "Lead Demo 001",
//   e-mails @exemplo.invalid).
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { addDaysIso, brl, brl2, ddmm, insertInChunks, isoDate, mondayOf, resolveDemoMonths, round2, seededRandom } from './helpers.ts'

type Db = SupabaseClient
type Channel = 'meta_ads' | 'google_ads'
type Row = Record<string, unknown>

interface Range {
  start: string
  end: string
}

export interface Ctx {
  today: string
  r1: Range
  r2: Range
  r3: Range
  r4: Range
  /** Dia `d` do mês `m` (1 a 4), limitado ao último dia do mês. */
  day: (m: 1 | 2 | 3 | 4, d: number) => string
}

export interface Totals {
  spend: number
  leads: number
  sales: number
  cpl: number | null
  cpa: number | null
  roas: number | null
}

export interface Stats {
  ticket: number
  /** Meses 1, 2 e 3 (o 3º é o atual, parcial). */
  months: [Totals, Totals, Totals]
  between: (from: string, to: string) => Totals
  campaign: (id: string, from: string, to: string) => { spend: number; leads: number; cpl: number | null }
  channel: (channel: Channel, from: string, to: string) => { spend: number; leads: number; cpl: number | null }
}

interface CampaignSpec {
  id: string
  name: string
  channel: Channel
  type: 'LEAD_GENERATION' | 'SEARCH'
  /** Fatia da verba do dia (normalizada entre as campanhas ativas). */
  weight: number
  /** > 1 = lead mais barato que a média do mês. */
  quality: number
  from?: string
  to?: string
  adSets: Array<[string, string, number]>
}

interface ProjectSpec {
  title: string
  test_type: 'nenhum' | 'anuncio' | 'segmentacao' | 'campanha'
  status: 'active' | 'completed'
  start_date: string
  end_date?: string | null
  objective: string
  systems: string
  segmentations: string[]
  icp: string
  campaigns: string[]
  test_min_spend?: number | null
}

interface MeetingSpec {
  title: string
  date: string // AAAA-MM-DD (15h)
  slug: string
}

interface ServiceReviewSpec {
  reference_month: string
  measure_month: string
  published_at: string
  current_quick_replies: string
  process_changes: string
  next_month_goal: string
  conversations: Array<{ final_label: string; first_response_minutes: number | null; loss_point: string; lead_question: string; clinic_answer: string }>
  responses: Array<{ loss_point: string; shortcut: string; message: string; why: string; status: 'aprovada' | 'descartada' }>
}

interface Content {
  campaigns: CampaignSpec[]
  projects: ProjectSpec[]
  questions: Array<{ id: string; title: string; options: string[] }>
  catalog: (link: (campaignId: string) => string | null) => Row[]
  goals: Array<{ title: string; metric_type: string; target_value: number }>
  kanban: Array<{ title: string; status: string; due_date: string; priority?: string }>
  clientTasks: Array<{ title: string; category: string; priority: string; due_date: string | null; done: boolean; recurrence_interval?: string }>
  analyses: (s: Stats) => Row[]
  meetings: MeetingSpec[]
  comments: Array<{ content: string; author: 'gestor' | 'cliente' }>
  files: Row[]
  approvals: Row[]
  incidents: Row[]
  alerts: Row[]
  alertThresholds: Row[]
  optimizationLog: string[]
  onboarding: string[]
  milestones?: Array<{ entry_date: string; title: string; status: string; note?: string | null }>
  serviceReview?: (s: Stats) => ServiceReviewSpec
  activityTemplates: string
}

export interface LeadClinicProfile {
  key: string
  name: string
  company: string
  email: string
  loginEmail: string
  loginName: string
  plan: 'validacao' | 'escala'
  segment: string
  chosenPlatform: 'meta' | null
  averageTicket: number
  leadsToClose: number
  /** Verba de mídia de cada mês (o 1º só a partir de `adsStartDay`). */
  monthlySpend: [number, number, number]
  adsStartDay: number
  /** Custo por lead médio de cada mês. */
  cpl: [number, number, number]
  /** Leads que viram venda em cada mês (o resto: ~34% qualificados, o
   * resto perdido). */
  saleRate: [number, number, number]
  gestorName: string
  build: (ctx: Ctx) => Content
}

const STATUS_GERAL = (ratio: number) => (ratio >= 1 ? 'no_alvo' : ratio >= 0.8 ? 'atencao' : 'fora_do_alvo')

function totalsOf(spend: number, leads: number, sales: number, ticket: number): Totals {
  return {
    spend: round2(spend),
    leads,
    sales,
    cpl: leads > 0 ? spend / leads : null,
    cpa: sales > 0 ? spend / sales : null,
    roas: spend > 0 ? (sales * ticket) / spend : null,
  }
}

/** Cria (ou reaproveita pelo nome) o cliente demo e grava os campos do plano. */
export async function ensureLeadClinicShell(db: Db, p: LeadClinicProfile, todayISO: string): Promise<string> {
  const { r1 } = buildCtx(todayISO)
  const fields = {
    is_demo: true,
    status: 'active',
    plan: p.plan,
    chosen_platform: p.chosenPlatform,
    company: p.company,
    email: p.email,
    segment: p.segment,
    monthly_fee: null,
    average_ticket: p.averageTicket,
    leads_to_close: p.leadsToClose,
    contract_start_date: r1.start,
  }
  const { data: existing, error } = await db.from('clients').select('id').eq('name', p.name).maybeSingle()
  if (error) throw error
  if (existing) {
    const { error: upErr } = await db.from('clients').update(fields).eq('id', existing.id)
    if (upErr) throw upErr
    return existing.id as string
  }
  const { data: created, error: insErr } = await db.from('clients').insert({ name: p.name, ...fields }).select('id').single()
  if (insErr) throw insErr
  return created.id as string
}

export function buildCtx(todayISO: string): Ctx {
  const { m3 } = resolveDemoMonths(todayISO)
  const range = (offset: number): Range => ({
    start: isoDate(new Date(Date.UTC(m3.year, m3.month0 + offset, 1))),
    end: isoDate(new Date(Date.UTC(m3.year, m3.month0 + offset + 1, 0))),
  })
  const ranges = [range(-2), range(-1), range(0), range(1)]
  return {
    today: todayISO,
    r1: ranges[0],
    r2: ranges[1],
    r3: ranges[2],
    r4: ranges[3],
    day: (m, d) => {
      const r = ranges[m - 1]
      const last = Number(r.end.slice(8, 10))
      return `${r.start.slice(0, 8)}${String(Math.min(d, last)).padStart(2, '0')}`
    },
  }
}

async function insertOne(db: Db, table: string, row: Row): Promise<string> {
  const { data, error } = await db.from(table).insert(row).select('id').single()
  if (error) throw new Error(`insert ${table}: ${error.message}`)
  return data.id as string
}

export async function seedLeadClinic(db: Db, clientId: string, todayISO: string, p: LeadClinicProfile): Promise<void> {
  const ctx = buildCtx(todayISO)
  const c = p.build(ctx)
  const rand = seededRandom(`${todayISO}:${p.key}`)
  const between = (min: number, max: number) => min + rand() * (max - min)
  const nowIso = new Date().toISOString()

  // ---- Ativos + conexões sintéticas (sem OAuth real) ----
  const channels = [...new Set(c.campaigns.map((x) => x.channel))]
  const conn: Partial<Record<Channel, string>> = {}
  for (const ch of channels) {
    const label = ch === 'meta_ads' ? 'Meta Ads' : 'Google Ads'
    const assetId = await insertOne(db, 'digital_assets', { name: `${label} — ${p.company}`, client_id: clientId, type: 'ad_account', platform: ch, status: 'active' })
    conn[ch] = await insertOne(db, 'digital_asset_connections', {
      digital_asset_id: assetId,
      provider: ch,
      status: 'connected',
      external_account_id: `demo_${p.key}_${ch}`,
      external_account_name: p.company,
      last_synced_at: nowIso,
    })
  }
  const formAssetId = await insertOne(db, 'digital_assets', { name: 'Formulário de Avaliação — Site', client_id: clientId, type: 'google_forms', status: 'active', form_purpose: null })
  const formConn = await insertOne(db, 'digital_asset_connections', {
    digital_asset_id: formAssetId,
    provider: 'google_forms',
    status: 'connected',
    external_account_id: `demo-form-${p.key}`,
    external_account_name: 'Formulário de Avaliação — Site',
    last_synced_at: nowIso,
    form_purpose: null,
  })

  // ---- Projetos + vínculo com as campanhas ----
  const linkIds: Record<string, string> = {}
  let mainProjectId: string | null = null
  for (const pr of c.projects) {
    const projectId = await insertOne(db, 'projects', {
      title: pr.title,
      client_id: clientId,
      status: pr.status,
      platform: c.campaigns.find((x) => x.id === pr.campaigns[0])?.channel ?? 'meta_ads',
      conversion_type: 'leads',
      test_type: pr.test_type,
      test_min_spend: pr.test_min_spend ?? null,
      objective: pr.objective,
      systems: pr.systems,
      segmentations: pr.segmentations,
      icp: pr.icp,
      start_date: pr.start_date,
      end_date: pr.end_date ?? null,
    })
    mainProjectId ??= projectId
    for (const id of pr.campaigns) {
      const camp = c.campaigns.find((x) => x.id === id)!
      const linkId = await insertOne(db, 'project_campaign_links', {
        project_id: projectId,
        connection_id: conn[camp.channel],
        external_campaign_id: camp.id,
        external_campaign_name: camp.name,
        last_known_status: camp.to && camp.to < todayISO ? 'PAUSED' : 'ENABLED',
      })
      linkIds[id] ??= linkId
    }
  }

  // ---- Série diária por campanha (verba do mês ÷ dias com anúncio) ----
  const monthIdx = (date: string) => (date < ctx.r2.start ? 0 : date < ctx.r3.start ? 1 : 2)
  const adDays = [
    Number(ctx.r1.end.slice(8, 10)) - p.adsStartDay + 1,
    Number(ctx.r2.end.slice(8, 10)),
    Number(ctx.r3.end.slice(8, 10)),
  ]
  const rows: Row[] = []
  const leadDays: Array<{ date: string; leads: number }> = []
  const carry: Record<string, number> = {}
  for (let date = ctx.r1.start; date <= todayISO; date = addDaysIso(date, 1)) {
    const m = monthIdx(date)
    if (m === 0 && Number(date.slice(8, 10)) < p.adsStartDay) continue
    const active = c.campaigns.filter((x) => (!x.from || date >= x.from) && (!x.to || date <= x.to))
    const weightSum = active.reduce((s, x) => s + x.weight, 0)
    // Qualidade média do dia = 1: o custo por lead do mês fica no planejado.
    const avgQuality = active.reduce((s, x) => s + x.weight * x.quality, 0) / weightSum
    const daySpend = (p.monthlySpend[m] / adDays[m]) * between(0.8, 1.2) * (date === todayISO ? 0.5 : 1)
    let dayLeads = 0
    for (const camp of active) {
      const spend = round2((daySpend * camp.weight) / weightSum)
      const cpl = (p.cpl[m] * between(0.85, 1.15) * avgQuality) / camp.quality
      const expected = spend / cpl + (carry[camp.id] ?? 0)
      const leads = Math.floor(expected)
      carry[camp.id] = expected - leads
      dayLeads += leads
      const google = camp.channel === 'google_ads'
      const clicks = Math.max(1, Math.round(spend / (google ? between(2.6, 3.8) : between(1.6, 2.3))))
      const impressions = Math.round(clicks / ((google ? between(4.5, 7.5) : between(1.8, 3.1)) / 100))
      rows.push({
        connection_id: conn[camp.channel],
        external_campaign_id: camp.id,
        external_campaign_name: camp.name,
        client_id: clientId,
        channel: camp.channel,
        snapshot_date: date,
        spend,
        clicks,
        impressions,
        conversions: leads,
        conversion_value: 0,
        campaign_type: camp.type,
        campaign_status: 'ENABLED',
        ...(camp.type === 'SEARCH'
          ? {
              search_impression_share: round2(between(58, 74)),
              search_rank_lost_impression_share: round2(between(14, 24)),
              search_budget_lost_impression_share: round2(between(4, 10)),
            }
          : {}),
      })
    }
    leadDays.push({ date, leads: dayLeads })
  }
  await insertInChunks(db, 'campaign_performance_snapshots', rows)

  // "Grupos de anúncios" (registro, não API ao vivo): últimos 30 dias.
  const last30 = addDaysIso(todayISO, -29)
  const campTotals = (id: string, from: string, to: string) =>
    rows
      .filter((r) => r.external_campaign_id === id && (r.snapshot_date as string) >= from && (r.snapshot_date as string) <= to)
      .reduce<{ spend: number; clicks: number; impressions: number; conversions: number }>(
        (a, r) => ({ spend: a.spend + (r.spend as number), clicks: a.clicks + (r.clicks as number), impressions: a.impressions + (r.impressions as number), conversions: a.conversions + (r.conversions as number) }),
        { spend: 0, clicks: 0, impressions: 0, conversions: 0 },
      )
  await insertInChunks(
    db,
    'demo_campaign_details',
    c.campaigns.map((camp) => {
      const t = campTotals(camp.id, last30, todayISO)
      return {
        connection_id: conn[camp.channel],
        external_campaign_id: camp.id,
        ad_groups: camp.adSets.map(([id, name, share]) => ({
          id,
          name,
          status: camp.to && camp.to < todayISO ? 'PAUSED' : 'ACTIVE',
          spend: round2(t.spend * share),
          clicks: Math.round(t.clicks * share),
          impressions: Math.round(t.impressions * share),
          conversions: Math.round(t.conversions * share),
          avgQualityScore: camp.type === 'SEARCH' ? round2(between(6, 8.5)) : null,
        })),
      }
    }),
  )

  // ---- Formulário: perguntas + 1 resposta por lead ----
  const questions = [
    { id: 'q_nome', title: 'Nome completo', type: 'text_short', options: null as string[] | null },
    { id: 'q_email', title: 'E-mail', type: 'text_short', options: null },
    ...c.questions.map((q) => ({ id: q.id, title: q.title, type: 'choice_radio', options: q.options })),
  ]
  await insertInChunks(
    db,
    'form_questions',
    questions.map((q, i) => ({ connection_id: formConn, external_question_id: q.id, title: q.title, question_type: q.type, options: q.options, position: i })),
  )

  // Status por acumulador (nunca sorteio solto): `saleRate` venda; dos
  // outros, ~34% qualificado (≈30% de todos os leads agendam, premissa do
  // Plano de 90 dias) e o resto perdido; leads dos últimos 2 dias = "novo".
  const recentCut = addDaysIso(todayISO, -1)
  const responseRows: Row[] = []
  const answersByExtId: Record<string, Row[]> = {}
  const leadLog: Array<{ date: string; status: string }> = []
  let saleAcc = 0
  let qualAcc = 0
  let num = 0
  for (const { date, leads } of leadDays) {
    for (let k = 0; k < leads; k++) {
      num++
      let status: string
      if (date >= recentCut) status = 'novo'
      else {
        saleAcc += p.saleRate[monthIdx(date)]
        if (saleAcc >= 1) {
          saleAcc -= 1
          status = 'venda'
        } else {
          qualAcc += 0.34
          if (qualAcc >= 1) {
            qualAcc -= 1
            status = 'qualificado'
          } else status = 'perdido'
        }
      }
      const tag = String(num).padStart(3, '0')
      const extId = `demo-${p.key}-lead-${tag}`
      const hour = date === todayISO ? Math.max(11, new Date().getUTCHours() - 1) : Math.floor(between(11, 23))
      const email = `demo${tag}@exemplo.invalid`
      responseRows.push({
        connection_id: formConn,
        external_response_id: extId,
        client_id: clientId,
        submitted_at: `${date}T${String(hour).padStart(2, '0')}:${String(Math.floor(between(0, 59))).padStart(2, '0')}:00Z`,
        status,
        contact_key: `email:${email}`,
      })
      leadLog.push({ date, status })
      const nome = `Lead Demo ${tag}`
      answersByExtId[extId] = [
        { external_question_id: 'q_nome', answer_text: nome, answer_values: [nome] },
        { external_question_id: 'q_email', answer_text: email, answer_values: [email] },
        ...c.questions.map((q) => {
          const v = q.options[Math.floor(rand() * q.options.length)]
          return { external_question_id: q.id, answer_text: v, answer_values: [v] }
        }),
      ]
    }
  }
  await insertInChunks(db, 'form_responses', responseRows)
  const { data: inserted, error: respErr } = await db.from('form_responses').select('id, external_response_id').eq('connection_id', formConn)
  if (respErr) throw respErr
  const answerRows: Row[] = []
  for (const r of inserted ?? []) for (const a of answersByExtId[r.external_response_id as string] ?? []) answerRows.push({ response_id: r.id, ...a })
  await insertInChunks(db, 'form_answers', answerRows, 500)

  // ---- Vendas do mês = leads com status Venda ----
  const salesByMonth = new Map<string, number>()
  for (const l of leadLog) {
    const key = `${l.date.slice(0, 7)}-01`
    salesByMonth.set(key, (salesByMonth.get(key) ?? 0) + (l.status === 'venda' ? 1 : 0))
  }
  await insertInChunks(db, 'client_monthly_sales', [...salesByMonth.entries()].map(([month, sales]) => ({ client_id: clientId, month, sales })))

  // ---- Etiquetas da semana (inclusive a atual): dos qualificados, 60% já
  // agendados (≈18% de todos + as vendas ≈ 30% agendam). ----
  const byWeek = new Map<string, { novo: number; qualificado: number; agendado: number; venda: number; perdido: number }>()
  for (const l of leadLog) {
    const wk = mondayOf(l.date)
    const w = byWeek.get(wk) ?? { novo: 0, qualificado: 0, agendado: 0, venda: 0, perdido: 0 }
    if (l.status === 'qualificado') {
      if (rand() < 0.6) w.agendado++
      else w.qualificado++
    } else w[l.status as 'novo' | 'venda' | 'perdido']++
    byWeek.set(wk, w)
  }
  await insertInChunks(db, 'client_weekly_labels', [...byWeek.entries()].map(([week_start, w]) => ({ client_id: clientId, week_start, ...w })))

  // ---- Números para os textos ----
  const between_ = (from: string, to: string): Totals => {
    const spend = rows.filter((r) => (r.snapshot_date as string) >= from && (r.snapshot_date as string) <= to).reduce((s, r) => s + (r.spend as number), 0)
    const ls = leadLog.filter((l) => l.date >= from && l.date <= to)
    return totalsOf(spend, ls.length, ls.filter((l) => l.status === 'venda').length, p.averageTicket)
  }
  const cplOf = (spend: number, leads: number) => (leads > 0 ? spend / leads : null)
  const stats: Stats = {
    ticket: p.averageTicket,
    months: [between_(ctx.r1.start, ctx.r1.end), between_(ctx.r2.start, ctx.r2.end), between_(ctx.r3.start, todayISO)],
    between: between_,
    campaign: (id, from, to) => {
      const t = campTotals(id, from, to)
      return { spend: round2(t.spend), leads: t.conversions, cpl: cplOf(t.spend, t.conversions) }
    },
    channel: (ch, from, to) => {
      const sel = rows.filter((r) => r.channel === ch && (r.snapshot_date as string) >= from && (r.snapshot_date as string) <= to)
      const spend = sel.reduce((s, r) => s + (r.spend as number), 0)
      const leads = sel.reduce((s, r) => s + (r.conversions as number), 0)
      return { spend: round2(spend), leads, cpl: cplOf(spend, leads) }
    },
  }

  // ---- Catálogo ----
  await insertInChunks(db, 'catalog_entries', c.catalog((id) => linkIds[id] ?? null).map((r) => ({ client_id: clientId, campaign_link_id: null, rating: null, ...r })))

  // ---- Metas SMART do mês (valor e status calculados no fim do /recreate) ----
  await insertInChunks(
    db,
    'smart_goals',
    c.goals.map((g) => ({ ...g, client_id: clientId, current_value: null, target_date: ctx.r3.end, status: 'on_track', unit: null })),
  )

  // ---- Atividades (Workflows de Atividades reais) ----
  const { data: templates } = await db.from('activity_templates').select('id, name, items').or(c.activityTemplates)
  const activityRows: Row[] = []
  for (const tpl of templates ?? []) {
    const items = (tpl.items as Array<{ title: string; category?: string; recurrence?: string; platform_scope?: string[] }>) ?? []
    items.slice(0, 2).forEach((item, idx) => {
      activityRows.push({
        client_id: clientId,
        project_id: null,
        title: item.title,
        category: item.category ?? null,
        completed: true,
        completed_at: new Date(Date.now() - Math.round(between(2, 18)) * 86_400_000).toISOString(),
        recurrence_interval: item.recurrence ?? null,
        platform_scope: item.platform_scope ?? ['meta', 'google'],
        step_order: idx,
        source_activity_template_id: tpl.id,
        source_template_name: tpl.name,
      })
    })
  }
  if (activityRows.length > 0) await insertInChunks(db, 'activity_checklist_items', activityRows)

  // ---- Kanban (operação) e tarefas do cliente ----
  await insertInChunks(
    db,
    'tasks',
    c.kanban.map((t) => ({ title: t.title, client_id: clientId, project_id: mainProjectId, category: 'Gestão de tráfego', priority: t.priority ?? 'medium', status: t.status, due_date: t.due_date })),
  )
  await insertInChunks(
    db,
    'client_tasks',
    c.clientTasks.map((t) => ({
      title: t.title,
      client_id: clientId,
      project_id: null,
      category: t.category,
      priority: t.priority,
      due_date: t.due_date,
      recurrence_interval: t.recurrence_interval ?? null,
    })),
  )
  const doneTitles = c.clientTasks.filter((t) => t.done).map((t) => t.title)
  if (doneTitles.length > 0) {
    const { error } = await db.from('client_tasks').update({ status: 'done', completed_at: nowIso }).eq('client_id', clientId).in('title', doneTitles)
    if (error) throw error
  }

  // ---- Análises do Gestor (textos com os números gerados) ----
  await insertInChunks(db, 'manager_analyses', c.analyses(stats).map((a) => ({ client_id: clientId, tipo: 'periodica', pendencias_cliente_texto: null, proximos_passos: [], extra_fields: {}, ...a })))

  await insertInChunks(db, 'client_optimization_log', c.optimizationLog.map((description) => ({ client_id: clientId, description })))

  // ---- Reuniões: passadas concluídas; só a próxima agendada ----
  const nowMs = Date.now()
  const meetingRows: Row[] = []
  let futureAdded = false
  for (const mt of [...c.meetings].sort((a, b) => a.date.localeCompare(b.date))) {
    const at = new Date(`${mt.date}T15:00:00Z`)
    const past = at.getTime() < nowMs
    if (!past && futureAdded) continue
    if (!past) futureAdded = true
    meetingRows.push({ title: mt.title, client_id: clientId, date: at.toISOString(), meeting_link: `https://meet.google.com/demo-${p.key}-${mt.slug}`, status: past ? 'completed' : 'scheduled', is_emergency: false })
  }
  await insertInChunks(db, 'meetings', meetingRows)

  // ---- Comentários, arquivos, aprovações, alertas e incidentes ----
  await insertInChunks(
    db,
    'comments',
    c.comments.map((m) => ({
      title: null,
      content: m.content,
      client_id: clientId,
      entity_type: 'general',
      entity_id: clientId,
      author_name: m.author === 'gestor' ? p.gestorName : p.company,
      author_role: m.author,
    })),
  )
  await insertInChunks(db, 'file_items', c.files.map((f) => ({ client_id: clientId, ...f })))
  await insertInChunks(db, 'approvals', c.approvals.map((a) => ({ client_id: clientId, feedback: null, requires_explicit_approval: false, ...a })))
  await insertInChunks(db, 'metric_alert_thresholds', c.alertThresholds.map((t) => ({ client_id: clientId, enabled: true, ...t })))
  await insertInChunks(db, 'alerts', c.alerts.map((a) => ({ client_id: clientId, ...a })))
  await insertInChunks(db, 'incidents', c.incidents.map((i) => ({ client_id: clientId, description: null, ...i })))
  await insertInChunks(
    db,
    'onboarding_steps',
    c.onboarding.map((title, i) => ({ title, client_id: clientId, project_id: mainProjectId, completed: true, step_order: i, category: 'Setup' })),
  )
  if (c.milestones) {
    await insertInChunks(db, 'client_90day_milestones', c.milestones.map((m) => ({ client_id: clientId, start_date: ctx.r1.start, note: null, ...m })))
  }

  // ---- Revisão de atendimento (Escala e Dominação) ----
  if (c.serviceReview) await seedServiceReview(db, clientId, c.serviceReview(stats))
}

/** Ciclo de revisão de atendimento já publicado e medindo resultado. Só texto
 * (sem print, sem nome nem telefone de lead). */
export async function seedServiceReview(db: Db, clientId: string, sr: ServiceReviewSpec): Promise<void> {
  const cycleId = await insertOne(db, 'service_review_cycles', {
    client_id: clientId,
    reference_month: sr.reference_month,
    status: sr.measure_month <= new Date().toISOString().slice(0, 10) ? 'medindo_resultado' : 'roteiro_publicado',
    current_quick_replies: sr.current_quick_replies,
    process_changes: sr.process_changes,
    next_month_goal: sr.next_month_goal,
    measure_month: sr.measure_month,
    published_at: sr.published_at,
  })
  await insertInChunks(db, 'service_review_conversations', sr.conversations.map((cv, i) => ({ cycle_id: cycleId, position: i, ...cv })))
  await insertInChunks(db, 'service_review_responses', sr.responses.map((r) => ({ cycle_id: cycleId, process_recommendation: null, ...r })))
  await insertInChunks(db, 'service_review_history', [
    { cycle_id: cycleId, event: 'ciclo_criado', details: {}, created_at: `${sr.reference_month.slice(0, 8)}20T14:00:00Z` },
    { cycle_id: cycleId, event: 'respostas_geradas', details: {}, created_at: addDaysIso(sr.published_at.slice(0, 10), -3) + 'T14:00:00Z' },
    { cycle_id: cycleId, event: 'roteiro_publicado', details: {}, created_at: sr.published_at },
  ])
}

// ============================================================ perfis

const pdfUrl = 'https://upload.wikimedia.org/wikipedia/commons/8/8d/Example.pdf'

/** Clínica Sorriso — Validação, só Meta Ads. Números do "Plano de 90 dias —
 * Modelo e Exemplo" (Obsidian): verba R$ 1.500 / 3.000 / 3.000, CPL de ~R$ 40
 * para ~R$ 25, 12% de lead para venda, ticket R$ 1.500, metas do mês 3: 120
 * leads, CPL até R$ 25, 14 vendas, CPA até R$ 215, ROAS 7. */
export const SORRISO: LeadClinicProfile = {
  key: 'sorriso',
  name: 'Clínica Sorriso (demo)',
  company: 'Clínica Sorriso Odontologia',
  email: 'contato@clinicasorriso.com.br',
  loginEmail: 'demo@clinicasorriso.com.br',
  loginName: 'Fernanda Lima',
  plan: 'validacao',
  segment: 'odontologia',
  chosenPlatform: 'meta',
  averageTicket: 1500,
  leadsToClose: 8,
  monthlySpend: [1500, 3000, 3000],
  adsStartDay: 15,
  cpl: [40, 31, 24.8],
  // Mês 3: CPL bom, mas menos vendas — risco previsto no plano ("recepção
  // demora para responder leads"), que a demo mostra nas metas.
  saleRate: [0.12, 0.12, 0.1],
  gestorName: 'Davi (Gestor)',
  build: (ctx) => {
    const testCriativo = { from: ctx.day(2, 5), to: ctx.day(2, 24) }
    const testOferta = { from: ctx.day(3, 3) }
    return {
      campaigns: [
        { id: 'demo-sorriso-aberto', name: 'Captação — Público aberto (Advantage+)', channel: 'meta_ads', type: 'LEAD_GENERATION', weight: 0.5, quality: 1.08, adSets: [['demo-sorriso-as-aberto', 'Advantage+ — raio de 15 km', 1]] },
        { id: 'demo-sorriso-interesse', name: 'Captação — Interesse em estética do sorriso', channel: 'meta_ads', type: 'LEAD_GENERATION', weight: 0.3, quality: 0.9, to: ctx.r1.end, adSets: [['demo-sorriso-as-interesse', 'Interesse — saúde bucal e estética', 1]] },
        { id: 'demo-sorriso-remarketing', name: 'Remarketing — Visitantes do site (30 dias)', channel: 'meta_ads', type: 'LEAD_GENERATION', weight: 0.2, quality: 1.2, adSets: [['demo-sorriso-as-remkt', 'Visitantes do site — 30 dias', 1]] },
        { id: 'demo-sorriso-video', name: 'Teste criativo — Vídeo do dentista', channel: 'meta_ads', type: 'LEAD_GENERATION', weight: 0.2, quality: 1.15, from: testCriativo.from, adSets: [['demo-sorriso-as-video', 'Vídeo — dentista explicando o implante', 1]] },
        { id: 'demo-sorriso-carrossel', name: 'Teste criativo — Carrossel antes/depois', channel: 'meta_ads', type: 'LEAD_GENERATION', weight: 0.2, quality: 0.88, from: testCriativo.from, to: testCriativo.to, adSets: [['demo-sorriso-as-carrossel', 'Carrossel — 4 casos antes/depois', 1]] },
        { id: 'demo-sorriso-oferta-a', name: 'Teste oferta — Avaliação sem compromisso', channel: 'meta_ads', type: 'LEAD_GENERATION', weight: 0.15, quality: 0.97, from: testOferta.from, adSets: [['demo-sorriso-as-oferta-a', 'Oferta A — avaliação sem compromisso', 1]] },
        { id: 'demo-sorriso-oferta-b', name: 'Teste oferta — Avaliação + raio-X grátis', channel: 'meta_ads', type: 'LEAD_GENERATION', weight: 0.15, quality: 1.06, from: testOferta.from, adSets: [['demo-sorriso-as-oferta-b', 'Oferta B — avaliação + raio-X', 1]] },
      ],
      projects: [
        {
          title: 'Captação de pacientes — Meta Ads',
          test_type: 'nenhum',
          status: 'active',
          start_date: ctx.r1.start,
          objective: 'Chegar a 14 tratamentos fechados por mês vindos dos anúncios, com CPA de até R$ 215, até o dia 90.',
          systems: 'Meta Ads + formulário de avaliação + WhatsApp Business (Kit de Atendimento)',
          segmentations: ['Adultos de 28 a 55 anos', 'Raio de 15 km da clínica', 'Público aberto (Advantage+) + remarketing de visitantes'],
          icp: 'Adultos de 28 a 55 anos que moram ou trabalham a até 15 km da clínica, querem implante ou aparelho e preferem pagar parcelado. Decidem depois de uma avaliação presencial e respondem melhor a quem atende rápido no WhatsApp.',
          campaigns: ['demo-sorriso-aberto', 'demo-sorriso-interesse', 'demo-sorriso-remarketing'],
        },
        {
          title: 'Teste 2 — Criativo: vídeo x carrossel',
          test_type: 'anuncio',
          status: 'completed',
          start_date: testCriativo.from,
          end_date: testCriativo.to,
          objective: 'Descobrir qual formato traz leads que mais agendam avaliação.',
          systems: 'Meta Ads',
          segmentations: ['Mesmo público do projeto principal'],
          icp: 'Mesmo do projeto de captação.',
          campaigns: ['demo-sorriso-video', 'demo-sorriso-carrossel'],
          test_min_spend: 300,
        },
        {
          title: 'Teste 3 — Oferta: avaliação x avaliação + raio-X',
          test_type: 'anuncio',
          status: 'active',
          start_date: testOferta.from,
          objective: 'Ver se o bônus do raio-X aumenta a conversão da página sem subir o custo por lead acima de R$ 30.',
          systems: 'Meta Ads + landing page',
          segmentations: ['Mesmo público do projeto principal'],
          icp: 'Mesmo do projeto de captação.',
          campaigns: ['demo-sorriso-oferta-a', 'demo-sorriso-oferta-b'],
          test_min_spend: 300,
        },
      ],
      questions: [
        { id: 'q_procedimento', title: 'Qual procedimento te interessa?', options: ['Implante', 'Ortodontia (aparelho)', 'Clareamento dental', 'Avaliação geral'] },
        { id: 'q_horario', title: 'Melhor horário para contato?', options: ['Manhã', 'Tarde', 'Noite'] },
        { id: 'q_origem', title: 'Como você conheceu a clínica?', options: ['Instagram', 'Facebook', 'Indicação de amigo/familiar'] },
      ],
      catalog: (link) => [
        { catalog_type: 'criativo', tipo: 'video', conteudo: 'Vídeo — dentista explicando o implante em 30 s', origem: 'manual', status: 'aprovado_implementado', prioridade: 'alta', rating: 5, campaign_link_id: link('demo-sorriso-video') },
        { catalog_type: 'criativo', tipo: 'video', conteudo: 'Carrossel — 4 casos antes/depois', origem: 'manual', status: 'descartado', prioridade: 'media', rating: 3, campaign_link_id: link('demo-sorriso-carrossel') },
        { catalog_type: 'criativo', tipo: 'headline', conteudo: 'Avaliação sem compromisso', origem: 'ia', status: 'em_teste', prioridade: 'alta' },
        { catalog_type: 'criativo', tipo: 'headline', conteudo: 'Avaliação + raio-X grátis', origem: 'manual', status: 'em_teste', prioridade: 'alta' },
        { catalog_type: 'criativo', tipo: 'headline', conteudo: 'Seu sorriso ideal começa aqui', origem: 'manual', status: 'rascunho', prioridade: 'baixa' },
        { catalog_type: 'criativo', tipo: 'descricao', conteudo: 'Agende sua avaliação e tire suas dúvidas com nossos especialistas, sem compromisso.', origem: 'ia', status: 'aprovado_implementado', prioridade: 'media', rating: 4 },
        { catalog_type: 'segmentacao', tipo: null, conteudo: 'Público aberto (Advantage+), 28 a 55 anos, raio de 15 km', origem: 'manual', status: 'aprovado_implementado', prioridade: 'alta' },
        { catalog_type: 'segmentacao', tipo: null, conteudo: 'Interesse em estética do sorriso, 28 a 55 anos (perdeu o teste 1)', origem: 'manual', status: 'descartado', prioridade: 'media', rating: 2 },
      ],
      goals: [
        { title: 'Gerar 120 leads no mês', metric_type: 'leads', target_value: 120 },
        { title: 'Custo por lead até R$ 25', metric_type: 'cpl', target_value: 25 },
        { title: 'Fechar 14 tratamentos no mês', metric_type: 'vendas', target_value: 14 },
        { title: 'CPA (custo por paciente) até R$ 215', metric_type: 'cpa', target_value: 215 },
        { title: 'ROAS de 7', metric_type: 'roas', target_value: 7 },
      ],
      kanban: [
        { title: 'Pixel, eventos e verificação do domínio', status: 'done', due_date: ctx.day(1, 7), priority: 'high' },
        { title: 'Públicos iniciais e estrutura das campanhas', status: 'done', due_date: ctx.day(1, 12) },
        { title: 'Campanhas no ar (aberto, interesse e remarketing)', status: 'done', due_date: ctx.day(1, 15), priority: 'high' },
        { title: '1º ciclo de otimização e ajuste do Kit de Atendimento', status: 'done', due_date: ctx.day(2, 28) },
        { title: '2º ciclo de otimização e análise de escala', status: 'in_progress', due_date: ctx.r3.end },
      ],
      clientTasks: [
        { title: 'Enviar acessos (Business Manager, site) e materiais da clínica', category: 'Setup', priority: 'high', due_date: ctx.day(1, 7), done: true },
        { title: 'Aprovar modelo visual da landing page', category: 'Landing Page', priority: 'high', due_date: ctx.day(1, 12), done: true },
        { title: 'Validar perfil e mensagens do Kit de Atendimento no WhatsApp Business', category: 'Kit de Atendimento', priority: 'medium', due_date: ctx.day(1, 12), done: true },
        { title: 'Revisar relatório do mês 1 e validar metas', category: 'Acompanhamento', priority: 'medium', due_date: ctx.day(2, 5), done: true },
        // Atrasada de propósito (mostra como aparece para o cliente e na Cassie).
        { title: 'Enviar fotos e vídeos novos para a renovação dos anúncios', category: 'Acompanhamento', priority: 'medium', due_date: addDaysIso(ctx.today, -3), done: false },
        // Rotina semanal (status dos leads toda sexta) com prazo nesta semana.
        { title: 'Atualizar as etiquetas dos leads da semana no WhatsApp Business', category: 'Rotina', priority: 'medium', due_date: addDaysIso(mondayOf(ctx.today), 4) < ctx.today ? addDaysIso(mondayOf(ctx.today), 11) : addDaysIso(mondayOf(ctx.today), 4), done: false, recurrence_interval: '7' },
      ],
      analyses: (s) => {
        const [a, b] = s.months
        const aberto = s.campaign('demo-sorriso-aberto', ctx.day(1, 15), ctx.r1.end)
        const interesse = s.campaign('demo-sorriso-interesse', ctx.day(1, 15), ctx.r1.end)
        const video = s.campaign('demo-sorriso-video', testCriativo.from, testCriativo.to)
        const carrossel = s.campaign('demo-sorriso-carrossel', testCriativo.from, testCriativo.to)
        const cpl = (v: number | null) => (v == null ? '—' : brl2(v))
        return [
          {
            period_start: ctx.r1.start,
            period_end: ctx.r1.end,
            status: 'publicada',
            published_at: `${ctx.day(2, 2)}T14:00:00Z`,
            resumo: `Mês de lançamento: anúncios no ar desde ${ddmm(ctx.day(1, 15))}. ${a.leads} leads com custo de ${cpl(a.cpl)} cada e ${a.sales} tratamentos fechados.`,
            status_geral: STATUS_GERAL(a.leads / 37),
            diagnostico: `Com só a segunda quinzena de anúncios, o volume é de mês parcial; a referência do plano era 37 leads e cerca de 4 vendas. O custo por lead ficou dentro do esperado para a fase de aprendizado.`,
            otimizacoes_realizadas: 'Pixel e eventos configurados, domínio verificado, campanhas de público aberto, interesse e remarketing no ar, Kit de Atendimento ativo.',
            creatives_used_snapshot: 4,
            changes_used_snapshot: 2,
            proximos_passos: [
              { titulo: 'Concentrar a verba no público aberto (venceu o teste 1)', data: ctx.r2.start },
              { titulo: 'Rodar o teste 2: vídeo x carrossel', data: ctx.day(2, 5) },
            ],
            extra_fields: {
              teste_do_mes: 'Teste 1 — Público: interesse x aberto (Advantage+)',
              resultado_teste: `Público aberto venceu: ${aberto.leads} leads a ${cpl(aberto.cpl)} cada, contra ${interesse.leads} leads a ${cpl(interesse.cpl)} no público de interesse.`,
              recomendacao: 'Pausar o público de interesse e passar a verba para o público aberto a partir do mês 2.',
            },
          },
          {
            period_start: ctx.r2.start,
            period_end: ctx.r2.end,
            status: 'publicada',
            published_at: `${ctx.day(3, 2)}T14:00:00Z`,
            resumo: `Primeiro mês cheio: ${b.leads} leads (custo de ${cpl(b.cpl)} cada) e ${b.sales} tratamentos, com CPA de ${cpl(b.cpa)}.`,
            status_geral: STATUS_GERAL(b.sales / 11),
            diagnostico: `A meta do mês 2 era 94 leads e 11 vendas. ${b.sales >= 11 ? 'As vendas bateram a meta.' : `Faltaram ${11 - b.sales} vendas para a meta; o atendimento demorou a responder parte dos leads.`} O teste 2 terminou em ${ddmm(testCriativo.to)}.`,
            otimizacoes_realizadas: 'Verba concentrada no público aberto, teste de criativo vídeo x carrossel, ajuste do roteiro do Kit de Atendimento.',
            creatives_used_snapshot: 5,
            changes_used_snapshot: 3,
            proximos_passos: [
              { titulo: 'Rodar o teste 3: oferta com raio-X grátis', data: ctx.day(3, 3) },
              { titulo: 'Renovar os anúncios com o material novo da clínica', data: ctx.day(3, 10) },
            ],
            extra_fields: {
              teste_do_mes: 'Teste 2 — Criativo: vídeo do dentista x carrossel antes/depois',
              resultado_teste: `Vídeo venceu: ${video.leads} leads a ${cpl(video.cpl)} cada, contra ${carrossel.leads} leads a ${cpl(carrossel.cpl)} no carrossel. Carrossel pausado em ${ddmm(testCriativo.to)}.`,
              recomendacao: 'Manter o vídeo como criativo principal e testar a oferta no mês 3.',
            },
          },
          {
            period_start: ctx.r3.start,
            period_end: ctx.r3.end,
            status: 'rascunho',
            resumo: `Rascunho: o mês fecha em ${ddmm(ctx.r3.end)}. Até agora, ${s.months[2].leads} leads (${s.months[2].cpl != null ? brl2(s.months[2].cpl) : '—'} cada) e ${s.months[2].sales} tratamentos; teste 3 (oferta) em andamento.`,
            diagnostico: 'Custo por lead dentro da meta, mas menos leads viram tratamento que nos meses anteriores. Ponto a ver com a clínica: tempo de resposta no WhatsApp (regra dos 15 minutos).',
            extra_fields: { teste_do_mes: 'Teste 3 — Oferta: avaliação x avaliação + raio-X grátis' },
          },
        ]
      },
      meetings: [
        { title: 'Reunião de alinhamento — início do plano', date: ctx.day(1, 3), slug: 'alinhamento' },
        { title: 'Reunião mensal — resultados do mês 1', date: ctx.day(2, 3), slug: 'mes1' },
        { title: 'Reunião mensal — resultados do mês 2', date: ctx.day(3, 3), slug: 'mes2' },
        { title: 'Reunião de fechamento — decisão do dia 90', date: ctx.day(4, 5), slug: 'fechamento' },
      ],
      comments: [
        { content: 'Configuramos o Kit de Atendimento no WhatsApp de vocês. Dá uma olhada nas etiquetas e me avisa se quiser ajustar alguma mensagem.', author: 'gestor' },
        { content: 'Ficou ótimo! Dá para adicionar uma resposta rápida para quem pergunta sobre parcelamento?', author: 'cliente' },
        { content: 'Incluí no roteiro. A análise do mês 2 já está na aba Relatórios.', author: 'gestor' },
        { content: 'Para renovar os anúncios precisamos de fotos e vídeos novos da equipe. Consegue mandar até o fim da semana?', author: 'gestor' },
      ],
      files: [
        { name: 'Plano de 90 dias (demo).pdf', folder: 'Planejamento', file_url: pdfUrl, file_type: 'application/pdf' },
        { name: 'Logo_ClinicaSorriso.png', folder: 'Criativos', file_url: 'https://picsum.photos/seed/sorriso-logo/800/600', file_type: 'image/png' },
      ],
      approvals: [
        { title: 'Vídeo — dentista explicando o implante', file_url: 'https://picsum.photos/seed/sorriso-video/1280/720', file_type: 'video/mp4', status: 'approved', feedback: 'Aprovado, pode subir!' },
        { title: 'Anúncio — avaliação + raio-X grátis (teste 3)', file_url: 'https://picsum.photos/seed/sorriso-oferta/1080/1080', file_type: 'image/jpeg', status: 'pending', feedback: null },
      ],
      incidents: [
        { title: 'Formulário com erro no campo de telefone', severity: 'low', status: 'resolved', category: 'Técnico', description: 'Alguns leads relataram erro ao preencher o telefone com DDD.', resolution: 'Máscara do campo corrigida e testada.' },
        { title: 'Pausa de emergência pedida pelo cliente: campanha de remarketing duplicada', severity: 'critical', status: 'resolved', category: 'Pausa de Emergência', resolution: 'Pausa feita em menos de 1 hora; duplicidade corrigida e campanha reativada no dia seguinte.' },
      ],
      alerts: [{ title: 'CPA acima do limite configurado', message: 'CPA da semana passou de R$ 260 durante o teste do carrossel. Carrossel pausado.', severity: 'medium', category: 'limiar_metrica', resolved: true }],
      alertThresholds: [{ metric: 'cpa', comparison: 'above', threshold_value: 260 }],
      optimizationLog: ['Verba concentrada no público aberto', 'Carrossel pausado (perdeu o teste 2)', 'Teste 3 de oferta no ar'],
      onboarding: ['Reunião de alinhamento', 'Acessos recebidos', 'Pixel e domínio verificados', 'Kit de Atendimento ativo', 'Landing page no ar', 'Campanhas no ar'],
      milestones: [
        { entry_date: ctx.day(1, 3), title: 'Metas e funil definidos na reunião de alinhamento', status: 'concluido' },
        { entry_date: ctx.day(1, 7), title: 'Pixel e verificação do domínio', status: 'concluido' },
        { entry_date: ctx.day(1, 10), title: 'Kit de Atendimento no WhatsApp Business', status: 'concluido' },
        { entry_date: ctx.day(1, 14), title: 'Landing page aprovada e no ar', status: 'concluido' },
        { entry_date: ctx.day(1, 15), title: 'Campanhas no ar', status: 'concluido' },
        { entry_date: ctx.day(2, 24), title: 'Testes 1 e 2 e 1º ciclo de otimização', status: 'concluido' },
        { entry_date: ctx.day(3, 10), title: 'Renovação dos anúncios', status: ctx.day(3, 10) <= ctx.today ? 'atrasado' : 'pendente', note: 'Aguardando fotos e vídeos novos da clínica.' },
        { entry_date: ctx.r3.end, title: 'Teste 3 e 2º ciclo de otimização', status: 'em_andamento' },
        { entry_date: ctx.day(4, 5), title: 'Decisão do dia 90 (manter, escalar ou revisar a oferta)', status: 'pendente' },
      ],
      activityTemplates: 'name.ilike.3.2%,name.ilike.2.4%,name.ilike.5.3%',
    }
  },
}

/** Clínica Bella Estética — Escala, Meta + Google Ads, leads. Verba de
 * R$ 3.500 no mês 1 (anúncios na semana 3) e R$ 7.000 depois (mínimo
 * recomendado do Escala: R$ 6.000), ~60% Meta e 40% Google; análise e reunião
 * quinzenais; revisão do roteiro de atendimento publicada no mês 2. */
export const BELLA: LeadClinicProfile = {
  key: 'bella',
  name: 'Clínica Bella Estética (demo)',
  company: 'Bella Estética Avançada',
  email: 'contato@bellaestetica.com.br',
  loginEmail: 'demo@bellaestetica.com.br',
  loginName: 'Juliana Prado',
  plan: 'escala',
  segment: 'estetica',
  chosenPlatform: null,
  averageTicket: 1200,
  leadsToClose: 10,
  monthlySpend: [3500, 7000, 7000],
  adsStartDay: 15,
  cpl: [36, 30, 27],
  saleRate: [0.1, 0.1, 0.1],
  gestorName: 'Davi (Gestor)',
  build: (ctx) => {
    const testGancho = { from: ctx.day(3, 4) }
    return {
      campaigns: [
        { id: 'demo-bella-meta-aberto', name: 'Meta — Captação público aberto', channel: 'meta_ads', type: 'LEAD_GENERATION', weight: 0.4, quality: 1.12, adSets: [['demo-bella-as-aberto', 'Advantage+ — mulheres 25 a 50, 12 km', 1]] },
        { id: 'demo-bella-meta-remarketing', name: 'Meta — Remarketing Instagram e site', channel: 'meta_ads', type: 'LEAD_GENERATION', weight: 0.2, quality: 1.25, adSets: [['demo-bella-as-remkt', 'Engajou no Instagram ou visitou o site — 30 dias', 1]] },
        { id: 'demo-bella-google-pesquisa', name: 'Google — Pesquisa harmonização e limpeza de pele', channel: 'google_ads', type: 'SEARCH', weight: 0.4, quality: 0.82, adSets: [['demo-bella-ag-harmonizacao', 'Harmonização facial', 0.6], ['demo-bella-ag-limpeza', 'Limpeza de pele', 0.4]] },
        { id: 'demo-bella-gancho-a', name: 'Teste gancho — "Resultado natural"', channel: 'meta_ads', type: 'LEAD_GENERATION', weight: 0.1, quality: 1.0, from: testGancho.from, adSets: [['demo-bella-as-gancho-a', 'Vídeo — gancho resultado natural', 1]] },
        { id: 'demo-bella-gancho-b', name: 'Teste gancho — "Avaliação com a especialista"', channel: 'meta_ads', type: 'LEAD_GENERATION', weight: 0.1, quality: 1.08, from: testGancho.from, adSets: [['demo-bella-as-gancho-b', 'Vídeo — gancho avaliação com a especialista', 1]] },
      ],
      projects: [
        {
          title: 'Captação de pacientes — Meta + Google',
          test_type: 'nenhum',
          status: 'active',
          start_date: ctx.r1.start,
          objective: 'Crescer com previsibilidade: 260 leads e 26 procedimentos por mês, dividindo a verba entre Meta (descoberta) e Google (quem já procura).',
          systems: 'Meta Ads + Google Ads + formulário + WhatsApp Business (Kit de Atendimento)',
          segmentations: ['Mulheres de 25 a 50 anos', 'Raio de 12 km', 'Pesquisa: harmonização facial e limpeza de pele'],
          icp: 'Mulheres de 25 a 50 anos, a até 12 km da clínica, que já pesquisam harmonização ou limpeza de pele, valorizam resultado natural e decidem pela avaliação com a especialista. Ticket médio de R$ 1.200, normalmente parcelado.',
          campaigns: ['demo-bella-meta-aberto', 'demo-bella-meta-remarketing', 'demo-bella-google-pesquisa'],
        },
        {
          title: 'Teste — Gancho do vídeo: resultado natural x avaliação',
          test_type: 'anuncio',
          status: 'active',
          start_date: testGancho.from,
          objective: 'Escolher o gancho do vídeo com mais leads que agendam.',
          systems: 'Meta Ads',
          segmentations: ['Mesmo público do projeto principal'],
          icp: 'Mesmo do projeto de captação.',
          campaigns: ['demo-bella-gancho-a', 'demo-bella-gancho-b'],
          test_min_spend: 400,
        },
      ],
      questions: [
        { id: 'q_interesse', title: 'Qual procedimento te interessa?', options: ['Harmonização facial', 'Limpeza de pele', 'Bioestimulador', 'Avaliação geral'] },
        { id: 'q_horario', title: 'Melhor horário para contato?', options: ['Manhã', 'Tarde', 'Noite'] },
        { id: 'q_origem', title: 'Onde você viu a clínica?', options: ['Instagram', 'Google', 'Indicação'] },
      ],
      catalog: (link) => [
        { catalog_type: 'criativo', tipo: 'video', conteudo: 'Vídeo — gancho "resultado natural"', origem: 'manual', status: 'em_teste', prioridade: 'alta', campaign_link_id: link('demo-bella-gancho-a') },
        { catalog_type: 'criativo', tipo: 'video', conteudo: 'Vídeo — gancho "avaliação com a especialista"', origem: 'manual', status: 'em_teste', prioridade: 'alta', campaign_link_id: link('demo-bella-gancho-b') },
        { catalog_type: 'criativo', tipo: 'headline', conteudo: 'Harmonização com naturalidade', origem: 'ia', status: 'aprovado_implementado', prioridade: 'alta', rating: 4 },
        { catalog_type: 'criativo', tipo: 'headline', conteudo: 'Avaliação com a especialista', origem: 'manual', status: 'aprovado_implementado', prioridade: 'media', rating: 4 },
        { catalog_type: 'criativo', tipo: 'descricao', conteudo: 'Agende sua avaliação e conheça o plano ideal para a sua pele.', origem: 'ia', status: 'aprovado_implementado', prioridade: 'media', rating: 4 },
        { catalog_type: 'segmentacao', tipo: null, conteudo: 'Google Pesquisa: "harmonização facial", "limpeza de pele" + cidade', origem: 'manual', status: 'aprovado_implementado', prioridade: 'alta' },
        { catalog_type: 'segmentacao', tipo: null, conteudo: 'Lookalike 1% de quem já fez procedimento', origem: 'manual', status: 'rascunho', prioridade: 'media' },
      ],
      goals: [
        { title: 'Gerar 260 leads no mês', metric_type: 'leads', target_value: 260 },
        { title: 'Custo por lead até R$ 27', metric_type: 'cpl', target_value: 27 },
        { title: 'Fechar 26 procedimentos no mês', metric_type: 'vendas', target_value: 26 },
        { title: 'CPA até R$ 270', metric_type: 'cpa', target_value: 270 },
        { title: 'Investir R$ 7.000 no mês (60% Meta, 40% Google)', metric_type: 'orcamento', target_value: 7000 },
      ],
      kanban: [
        { title: 'Pixel, tag do Google e conversões configurados', status: 'done', due_date: ctx.day(1, 8), priority: 'high' },
        { title: 'Campanhas Meta e Google no ar', status: 'done', due_date: ctx.day(1, 15), priority: 'high' },
        { title: 'Revisar termos de pesquisa e negativar irrelevantes', status: 'done', due_date: ctx.day(2, 20) },
        { title: 'Publicar o roteiro de atendimento v2', status: 'done', due_date: ctx.day(2, 25) },
        { title: 'Decidir o teste de gancho do vídeo', status: 'in_progress', due_date: ctx.r3.end },
      ],
      clientTasks: [
        { title: 'Enviar acessos (Business Manager, Google Ads, site)', category: 'Setup', priority: 'high', due_date: ctx.day(1, 6), done: true },
        { title: 'Aprovar a landing page', category: 'Landing Page', priority: 'high', due_date: ctx.day(1, 12), done: true },
        { title: 'Enviar 20 conversas do WhatsApp para a revisão de atendimento', category: 'Kit de Atendimento', priority: 'medium', due_date: ctx.day(2, 18), done: true },
        { title: 'Usar o roteiro v2 nas respostas rápidas', category: 'Kit de Atendimento', priority: 'medium', due_date: ctx.day(3, 1), done: true },
        { title: 'Atualizar as etiquetas dos leads da semana no WhatsApp Business', category: 'Rotina', priority: 'medium', due_date: addDaysIso(mondayOf(ctx.today), 4) < ctx.today ? addDaysIso(mondayOf(ctx.today), 11) : addDaysIso(mondayOf(ctx.today), 4), done: false, recurrence_interval: '7' },
      ],
      analyses: (s) => {
        const halves: Array<{ start: string; end: string }> = [
          { start: ctx.day(1, 16), end: ctx.r1.end },
          { start: ctx.r2.start, end: ctx.day(2, 15) },
          { start: ctx.day(2, 16), end: ctx.r2.end },
          { start: ctx.r3.start, end: ctx.day(3, 15) },
        ]
        const out: Row[] = []
        halves.forEach((h, i) => {
          if (h.end >= ctx.today) return
          const t = s.between(h.start, h.end)
          const meta = s.channel('meta_ads', h.start, h.end)
          const google = s.channel('google_ads', h.start, h.end)
          const target = i === 0 ? 100 : 130 // meta de leads por quinzena
          out.push({
            period_start: h.start,
            period_end: h.end,
            status: 'publicada',
            published_at: `${addDaysIso(h.end, 2)}T14:00:00Z`,
            resumo: `Quinzena de ${ddmm(h.start)} a ${ddmm(h.end)}: ${brl(t.spend)} investidos, ${t.leads} leads (${t.cpl != null ? brl2(t.cpl) : '—'} cada) e ${t.sales} procedimentos.`,
            status_geral: STATUS_GERAL(t.leads / target),
            diagnostico: `Meta da quinzena: ${target} leads. ${t.leads >= target ? 'Batida.' : `Faltaram ${target - t.leads} leads.`} ${google.cpl != null && meta.cpl != null && google.cpl > meta.cpl ? 'O Google traz lead mais caro, mas de quem já procura o procedimento.' : 'Google e Meta com custo por lead parecido.'}`,
            otimizacoes_realizadas: i === 0 ? 'Campanhas no ar, primeiros termos negativados.' : 'Ajuste de lances na Pesquisa e troca de criativo no remarketing.',
            creatives_used_snapshot: 3 + i,
            changes_used_snapshot: 2 + i,
            proximos_passos: [{ titulo: 'Acompanhar custo por lead por canal na próxima quinzena', data: addDaysIso(h.end, 15) }],
            extra_fields: {
              meta_vs_google: `Meta: ${brl(meta.spend)}, ${meta.leads} leads a ${meta.cpl != null ? brl2(meta.cpl) : '—'}. Google: ${brl(google.spend)}, ${google.leads} leads a ${google.cpl != null ? brl2(google.cpl) : '—'}.`,
              testes_ab_quinzena: h.start >= testGancho.from ? 'Teste de gancho do vídeo rodando (resultado natural x avaliação com a especialista).' : 'Nenhum teste A/B na quinzena.',
            },
          })
        })
        const open = halves.find((h) => h.end >= ctx.today) ?? { start: ctx.day(3, 16), end: ctx.r3.end }
        out.push({ period_start: open.start, period_end: open.end, status: 'rascunho', resumo: `Rascunho: quinzena fecha em ${ddmm(open.end)}.`, extra_fields: {} })
        return out
      },
      meetings: [
        { title: 'Reunião de alinhamento — início do plano', date: ctx.day(1, 3), slug: 'alinhamento' },
        { title: 'Reunião quinzenal', date: ctx.day(1, 17), slug: 'q1' },
        { title: 'Reunião quinzenal', date: ctx.day(2, 1), slug: 'q2' },
        { title: 'Reunião quinzenal', date: ctx.day(2, 17), slug: 'q3' },
        { title: 'Reunião quinzenal', date: ctx.day(3, 2), slug: 'q4' },
        { title: 'Reunião quinzenal', date: ctx.day(3, 17), slug: 'q5' },
        { title: 'Reunião quinzenal', date: ctx.day(4, 2), slug: 'q6' },
        { title: 'Reunião quinzenal', date: ctx.day(4, 16), slug: 'q7' },
      ],
      comments: [
        { content: 'O roteiro v2 de atendimento está publicado na aba Relatórios. As respostas rápidas novas já podem ser usadas.', author: 'gestor' },
        { content: 'Começamos a usar ontem. A resposta sobre parcelamento ajudou bastante.', author: 'cliente' },
        { content: 'Ótimo. Na próxima quinzena comparo o lead → agendamento com o mês anterior.', author: 'gestor' },
      ],
      files: [
        { name: 'Plano de 90 dias — Bella (demo).pdf', folder: 'Planejamento', file_url: pdfUrl, file_type: 'application/pdf' },
        { name: 'Roteiro de atendimento v2 (demo).pdf', folder: 'Atendimento', file_url: pdfUrl, file_type: 'application/pdf' },
      ],
      approvals: [
        { title: 'Vídeo — gancho "resultado natural"', file_url: 'https://picsum.photos/seed/bella-a/1080/1920', file_type: 'video/mp4', status: 'approved', feedback: 'Aprovado.' },
        { title: 'Vídeo — gancho "avaliação com a especialista"', file_url: 'https://picsum.photos/seed/bella-b/1080/1920', file_type: 'video/mp4', status: 'approved', feedback: 'Pode subir.' },
        { title: 'Anúncio de Pesquisa — bioestimulador', file_url: 'https://picsum.photos/seed/bella-c/1200/628', file_type: 'image/jpeg', status: 'pending', feedback: null },
      ],
      incidents: [{ title: 'Tag de conversão do Google duplicada', severity: 'medium', status: 'resolved', category: 'Técnico', resolution: 'Tag duplicada removida no Tag Manager e conversões conferidas.' }],
      alerts: [],
      alertThresholds: [{ metric: 'cpa', comparison: 'above', threshold_value: 320 }],
      optimizationLog: ['Termos irrelevantes negativados na Pesquisa', 'Remarketing com criativo novo', 'Teste de gancho do vídeo no ar'],
      onboarding: ['Reunião de alinhamento', 'Acessos recebidos', 'Pixel e tag do Google', 'Kit de Atendimento ativo', 'Landing page no ar', 'Campanhas no ar'],
      serviceReview: (s) => {
        const before = s.months[1]
        const rate = before.leads > 0 ? Math.round(((before.sales / before.leads) * 100) / 0.4) : 25 // lead → agendamento ≈ vendas ÷ 40%
        const conv = (final_label: string, loss_point: string, lead_question: string, clinic_answer: string, first_response_minutes: number | null) => ({ final_label, loss_point, lead_question, clinic_answer, first_response_minutes })
        return {
          reference_month: ctx.r2.start,
          measure_month: ctx.r3.start,
          published_at: `${ctx.day(2, 25)}T15:00:00Z`,
          current_quick_replies: '/oi Olá! Obrigada pelo contato. Em que posso ajudar?\n/valor Os valores dependem da avaliação.',
          process_changes: 'Responder todo lead em até 15 minutos no horário comercial; fora dele, mensagem de ausência com horário de retorno.',
          next_month_goal: `Lead → agendamento de ${rate}% para ${rate + 10}%.`,
          conversations: [
            ...Array.from({ length: 6 }, () => conv('perdido', 'so_preco', 'Quanto custa?', 'Depende da avaliação.', 40)),
            ...Array.from({ length: 5 }, () => conv('perdido', 'sem_resposta', 'Oi, tem horário essa semana?', '', null)),
            ...Array.from({ length: 4 }, () => conv('perdido', 'preco_alto', 'Achei caro, tem parcelamento?', 'Só à vista no Pix com desconto.', 25)),
            conv('perdido', 'horario_distancia', 'Vocês atendem sábado?', 'Não atendemos.', 30),
            conv('perdido', 'horario_distancia', 'É longe do centro?', 'Fica no bairro Jardim.', 55),
            conv('perdido', 'sumiu_meio', 'Vou ver e te falo.', 'Ok, fico no aguardo.', 10),
            conv('perdido', 'sumiu_meio', 'Qual o próximo horário?', 'Quinta às 16h.', 12),
            conv('agendado', 'faltou', 'Pode marcar quinta?', 'Marcado quinta às 10h.', 8),
            conv('venda', 'outro', 'Quero agendar a avaliação.', 'Agendado para terça às 14h.', 5),
            conv('venda', 'outro', 'Tem horário amanhã?', 'Temos às 11h, posso reservar?', 6),
          ],
          responses: [
            { loss_point: 'so_preco', shortcut: '/preco', message: 'O valor depende do que a sua pele precisa, por isso a avaliação com a especialista é sem compromisso. Posso reservar um horário para você esta semana?', why: 'Explica por que o preço depende da avaliação e já convida para agendar.', status: 'aprovada' },
            { loss_point: 'sem_resposta', shortcut: '/ausencia', message: 'Oi! Recebemos sua mensagem e respondemos a partir das 9h. Se quiser, já me diz o melhor dia para a avaliação.', why: 'Ninguém fica sem resposta fora do horário.', status: 'aprovada' },
            { loss_point: 'preco_alto', shortcut: '/parcela', message: 'Parcelamos em até 10x no cartão. Na avaliação a especialista monta o plano que cabe no seu orçamento.', why: 'Responde a objeção de preço com a condição de pagamento.', status: 'aprovada' },
            { loss_point: 'faltou', shortcut: '/lembrete', message: 'Passando para lembrar da sua avaliação amanhã. Posso confirmar seu horário?', why: 'Lembrete na véspera reduz faltas.', status: 'aprovada' },
            { loss_point: 'horario_distancia', shortcut: '/sabado', message: 'Não atendemos aos sábados, mas temos horários até as 19h durante a semana.', why: 'Oferece alternativa de horário.', status: 'descartada' },
          ],
        }
      },
      activityTemplates: 'name.ilike.3.2%,name.ilike.2.4%,name.ilike.5.3%',
    }
  },
}
