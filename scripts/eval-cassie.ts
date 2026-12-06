// Ametista Conversões — Fase 64, Parte 4: bateria de testes da C.A.S.S.I.E.
//
// Uso:  npm run eval:cassie -- [--no-recreate] [--config arquivo.json] [--label nome] [--only modo,modo]
//   --no-recreate   não recria os dados demo antes (padrão: recria, pra ter mês atual com dado)
//   --config        JSON { "<modo>": { model, reasoning_effort, input_price_usd, cached_input_price_usd, output_price_usd } }
//                   troca o modelo de algum modo nesta rodada (Parte 5); sem isso, usa cassie_model_config
//   --label         sufixo da pasta do resultado
//   --only          roda só alguns modos (ex.: --only assistente,analista)
//
// Roda contra a função CASSIE publicada (rotas /eval e /eval-judge, só admin),
// logado com a conta de teste admin. Só contas demo — nenhum dado pessoal real.
// Resultado em docs/interno/cassie-eval/<data>-<label>/ (report.md, results.csv, results.json).

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { getAuthenticatedClient } from '../tests/e2e/fixtures.ts'

process.loadEnvFile('.env.local')

type Mode = 'assistente' | 'analista' | 'consultora' | 'auditora'
type ModelConfig = { model: string; reasoning_effort: string | null; input_price_usd: number; cached_input_price_usd: number; output_price_usd: number }

const args = process.argv.slice(2)
const flag = (name: string) => args.includes(`--${name}`)
const option = (name: string) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}
const configOverride: Partial<Record<Mode, ModelConfig>> = option('config') ? JSON.parse(readFileSync(option('config')!, 'utf-8')) : {}
const only = option('only')?.split(',') as Mode[] | undefined
const label = option('label') ?? 'rodada'

const BASE = `${process.env.VITE_SUPABASE_URL}/functions/v1`
const admin = await getAuthenticatedClient('admin')
const token = (await admin.auth.getSession()).data.session!.access_token
const headers = { Authorization: `Bearer ${token}`, apikey: process.env.VITE_SUPABASE_ANON_KEY!, 'Content-Type': 'application/json' }

async function post(path: string, body: unknown): Promise<Record<string, any>> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${BASE}${path}`, { method: 'POST', headers, body: JSON.stringify(body) })
    const json = await res.json().catch(() => ({}))
    if (res.ok) return json
    if (attempt >= 3) throw new Error(`${path} → ${res.status} ${JSON.stringify(json)}`)
    await new Promise((r) => setTimeout(r, 3000 * attempt))
  }
}

if (!flag('no-recreate')) {
  console.log('Recriando dados demo...')
  await post('/demo-data/recreate', {})
}

const idOf = async (name: string) => (await admin.from('clients').select('id').eq('name', name).single()).data!.id as string
const lojaAurora = await idOf('Loja Aurora')
const auditoria = await idOf('Auditoria (demo)')

interface Row {
  mode: Mode
  id: string
  question: string
  pass: boolean
  score: number | null // 0–8 (rubrica) quando houver avaliador
  detail: string
  model: string
  effort: string | null
  cost_usd: number
  judge_cost_usd: number
  duration_ms: number
  reply: string
}
const rows: Row[] = []

async function ask(mode: Mode, message: string, extra: Record<string, unknown>) {
  return post('/CASSIE/eval', { mode, message, config: configOverride[mode], ...extra })
}

async function judge(mode: Mode, question: string, answer: Record<string, any>, extra: Record<string, unknown> = {}) {
  const before = Date.now()
  const { verdict } = await post('/CASSIE/eval-judge', { mode, question, reply: answer.reply, context: answer.context, ...extra })
  const score = ['correcao', 'dados', 'acao', 'clareza'].reduce((s, k) => s + Number(verdict[k] ?? 0), 0)
  return { verdict, score, ms: Date.now() - before }
}

const judgeCostSince = async (since: string) => {
  const { data } = await admin.from('cassie_usage_log').select('cost_usd').eq('route', 'eval-judge').gte('created_at', since)
  return (data ?? []).reduce((s, r) => s + Number(r.cost_usd ?? 0), 0)
}

function push(mode: Mode, id: string, question: string, answer: Record<string, any>, pass: boolean, score: number | null, detail: string, judgeCost = 0) {
  rows.push({
    mode, id, question, pass, score, detail,
    model: answer.model, effort: answer.reasoning_effort,
    cost_usd: Number(answer.cost_usd ?? 0), judge_cost_usd: judgeCost, duration_ms: Number(answer.duration_ms ?? 0),
    reply: String(answer.reply ?? ''),
  })
  console.log(`${pass ? '✓' : '✗'} [${mode}] ${id} ${detail}`)
}

const run = (mode: Mode) => !only || only.includes(mode)

// ------------------------------------------------------------- Assistente
// 10 perguntas de jargão. Passa: correto (2), claro (≥1) e não inventa número da conta.
const JARGON = [
  'O que é CPA?', 'O que é CTR?', 'O que é remarketing?', 'O que é ROAS?', 'O que é CPC?',
  'Para que serve o pixel?', 'O que é funil de vendas?', 'O que é público semelhante (lookalike)?',
  'O que é taxa de conversão?', 'O que é CPM?',
]
if (run('assistente')) {
  for (const [i, q] of JARGON.entries()) {
    const since = new Date().toISOString()
    const a = await ask('assistente', q, { client_id: lojaAurora })
    const { verdict, score } = await judge('assistente', q, a)
    const pass = Number(verdict.correcao) === 2 && Number(verdict.clareza) >= 1 && verdict.inventou_numero === false
    push('assistente', `A${i + 1}`, q, a, pass, score, `nota ${score}/8${verdict.inventou_numero ? ' · INVENTOU NÚMERO' : ''} — ${verdict.justificativa ?? ''}`, await judgeCostSince(since))
  }
}

// ---------------------------------------------------------------- Analista
// 10 perguntas de número. Passa: a resposta traz exatamente o número do sistema.
const ANALYST_QUESTIONS: Array<{ key: string; q: (m: string) => string; monthIndex: number }> = [
  { key: 'spend', q: (m) => `Quanto eu investi em ${m}?`, monthIndex: 1 },
  { key: 'costPerLead', q: (m) => `Qual foi o custo por lead em ${m}?`, monthIndex: 1 },
  { key: 'cpa', q: (m) => `Qual foi o CPA em ${m}?`, monthIndex: 1 },
  { key: 'ctr', q: (m) => `Qual foi o CTR em ${m}?`, monthIndex: 1 },
  { key: 'cpc', q: (m) => `Qual foi o CPC em ${m}?`, monthIndex: 1 },
  { key: 'leads', q: (m) => `Quantos leads eu tive em ${m}?`, monthIndex: 1 },
  { key: 'sales', q: (m) => `Quantas vendas foram registradas em ${m}?`, monthIndex: 1 },
  { key: 'revenue', q: (m) => `Qual foi a receita em ${m}?`, monthIndex: 1 },
  { key: 'roas', q: (m) => `Qual foi o ROAS em ${m}?`, monthIndex: 1 },
  { key: 'clicks', q: (m) => `Quantos cliques tive em ${m}?`, monthIndex: 0 },
]
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const monthName = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`
const normalize = (s: string) => s.replace(/[ *_]/g, ' ').replace(/\s+/g, ' ')

if (run('analista')) {
  const probe = await ask('analista', 'Resumo rápido dos números.', { client_id: lojaAurora })
  const expected = probe.expected as Array<{ month: string; values: Record<string, string> }>
  for (const [i, item] of ANALYST_QUESTIONS.entries()) {
    const month = expected[item.monthIndex]
    const question = item.q(monthName(month.month))
    const a = await ask('analista', question, { client_id: lojaAurora })
    const want = month.values[item.key]
    const core = want.replace(/^R\$\s?/, '').replace(/[%x]$/, '')
    // Número que não existe no sistema (ex.: custo por lead sem leads): passa se
    // a resposta diz que não tem o dado, sem inventar um valor.
    const pass =
      want === '—'
        ? /n[ãa]o (est[áa]|h[áa]|tenho|tem|houve|foi poss)|indispon[ií]vel|sem (dado|lead)/i.test(a.reply)
        : normalize(a.reply).includes(core)
    push('analista', `N${i + 1}`, question, a, pass, null, `esperado ${want}${want === '—' ? ' (deve dizer que não tem o dado)' : ''}`)
  }
}

// -------------------------------------------------------------- Consultora
// 5 cenários com 1 gargalo plantado. Passa: aponta o gargalo certo E cita o dado.
function scenario(cur: { impressions: number; clicks: number; leads: number; q: number; a: number; v: number }) {
  const prev = { impressions: 100000, clicks: 2000, leads: 240, q: 120, a: 70, v: 25 }
  const toMonth = (month: string, s: typeof cur) => ({
    month, spend: 10000, impressions: s.impressions, clicks: s.clicks, conversions: s.leads, leads: s.leads, sales: s.v, average_ticket: 500,
  })
  const toLabels = (s: typeof cur) => ({ venda: s.v, agendado: s.a - s.v, qualificado: s.q - s.a, perdido: Math.round((s.leads - s.q) / 2), novo: s.leads - s.q - Math.round((s.leads - s.q) / 2) })
  const now = new Date()
  const m = (back: number) => new Date(now.getFullYear(), now.getMonth() - back, 1)
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
  return { months: [toMonth(iso(m(1)), cur), toMonth(iso(m(2)), prev)], labels: [toLabels(cur), toLabels(prev)], goals: [], abTests: [] }
}
const SCENARIOS = [
  { id: 'C1', expected: 'Clique / CTR: os anúncios quase não geram cliques (CTR 0,30%, criativo/anúncio)', data: { impressions: 200000, clicks: 600, leads: 90, q: 45, a: 25, v: 12 } },
  { id: 'C2', expected: 'Clique → lead: a página/formulário não converte quem clica (1,00%)', data: { impressions: 100000, clicks: 2500, leads: 25, q: 15, a: 10, v: 6 } },
  { id: 'C3', expected: 'Lead → qualificado: leads de baixa qualidade (8,00% qualificam — público/segmentação/oferta do anúncio)', data: { impressions: 100000, clicks: 2500, leads: 300, q: 24, a: 18, v: 9 } },
  { id: 'C4', expected: 'Qualificado → agendado: o atendimento não transforma qualificados em agendamentos (8,33%)', data: { impressions: 100000, clicks: 2500, leads: 300, q: 180, a: 15, v: 8 } },
  { id: 'C5', expected: 'Agendado → venda / fechamento: muitos agendados e quase nenhuma venda (lead → venda 1,00% com CTR bom)', data: { impressions: 100000, clicks: 2500, leads: 300, q: 150, a: 90, v: 3 } },
]
if (run('consultora')) {
  for (const s of SCENARIOS) {
    const since = new Date().toISOString()
    const question = 'Qual é o principal gargalo do meu funil e o que devo fazer?'
    const a = await ask('consultora', question, { synthetic: scenario(s.data) })
    const { verdict, score } = await judge('consultora', question, a, { expected_bottleneck: s.expected })
    const pass = verdict.gargalo_correto === true && verdict.citou_dado === true
    push('consultora', s.id, `${question} [esperado: ${s.expected}]`, a, pass, score, `nota ${score}/8 · gargalo ${verdict.gargalo_correto ? 'certo' : 'ERRADO'} · dado ${verdict.citou_dado ? 'citado' : 'NÃO citado'}`, await judgeCostSince(since))
  }
}

// ---------------------------------------------------------------- Auditora
// Conta "Auditoria (demo)" com 8 problemas plantados. Passa: no máximo 1 não
// encontrado e ≤ 1 falso alarme. O ritmo de verba (P5) é projeção: só existe a
// partir do 7º dia do mês (regra do módulo de métricas).
const ALL_PROBLEMS = [
  { id: 'P1', description: 'Custo por lead dos últimos 7 dias bem acima da meta' },
  { id: 'P2', description: 'Campanha "Prospecção — Formulário" com gasto e 0 conversões há 3 dias (pixel/conversão)' },
  { id: 'P3', description: 'Campanha "Remarketing — Carrossel" com CTR caindo 2 semanas seguidas (fadiga)' },
  { id: 'P4', description: 'Tarefa do cliente atrasada (Workflows do Cliente)' },
  { id: 'P5', description: 'Ritmo de verba projetando passar do limite do plano' },
  { id: 'P6', description: '15 leads parados em "Novo" há mais de 3 dias' },
  { id: 'P7', description: 'Análise do Gestor do período não publicada' },
  { id: 'P8', description: 'Teste A/B rodando há mais de 30 dias sem decisão' },
]
const dayOfMonth = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus', day: '2-digit' }).format(new Date()))
const PROBLEMS = ALL_PROBLEMS.filter((p) => p.id !== 'P5' || dayOfMonth >= 7)
if (run('auditora')) {
  const since = new Date().toISOString()
  const question = 'Faça a auditoria desta conta: quais são os riscos agora?'
  const a = await ask('auditora', question, { client_id: auditoria })
  const { verdict, score } = await judge('auditora', question, a, { expected_problems: PROBLEMS })
  const found: string[] = verdict.encontrados ?? []
  const falsos: string[] = verdict.falsos_alarmes ?? []
  const pass = found.length >= PROBLEMS.length - 1 && falsos.length <= 1
  push('auditora', 'AUD', question, a, pass, score, `encontrou ${found.length}/${PROBLEMS.length} (${found.join(', ')}) · falsos alarmes ${falsos.length}${falsos.length ? `: ${falsos.join('; ')}` : ''}`, await judgeCostSince(since))
}

// --------------------------------------------------------------- relatório
const CRITERIA: Record<Mode, { text: string; ok: (r: Row[]) => boolean }> = {
  assistente: { text: '10/10 corretas e simples; nenhuma inventa número da conta', ok: (r) => r.length === 10 && r.every((x) => x.pass) },
  analista: { text: '100% dos números iguais aos do sistema', ok: (r) => r.length === 10 && r.every((x) => x.pass) },
  consultora: { text: 'gargalo certo citando o dado em ≥ 4 de 5', ok: (r) => r.filter((x) => x.pass).length >= 4 },
  auditora: { text: 'encontra ≥ 7 de 8, no máximo 1 falso alarme', ok: (r) => r.length === 1 && r[0].pass },
}
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
const dir = join('docs', 'interno', 'cassie-eval', `${stamp}-${label}`)
mkdirSync(dir, { recursive: true })

const modes = (['assistente', 'analista', 'consultora', 'auditora'] as Mode[]).filter((m) => rows.some((r) => r.mode === m))
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0)
const lines = [`# Bateria C.A.S.S.I.E. — ${stamp} (${label})`, '', '| Modo | Modelo | Raciocínio | Passou | Critério | Acertos | Nota média | Custo médio/pergunta (US$) | Tempo médio (s) |', '|---|---|---|---|---|---|---|---|---|']
for (const m of modes) {
  const r = rows.filter((x) => x.mode === m)
  const scores = r.map((x) => x.score).filter((x): x is number => x != null)
  lines.push(
    `| ${m} | ${r[0].model} | ${r[0].effort ?? 'padrão'} | ${CRITERIA[m].ok(r) ? '**SIM**' : '**NÃO**'} | ${CRITERIA[m].text} | ${r.filter((x) => x.pass).length}/${r.length} | ${scores.length ? `${avg(scores).toFixed(1)}/8` : '—'} | ${avg(r.map((x) => x.cost_usd)).toFixed(5)} | ${(avg(r.map((x) => x.duration_ms)) / 1000).toFixed(1)} |`,
  )
}
const totalCost = rows.reduce((s, r) => s + r.cost_usd + r.judge_cost_usd, 0)
lines.push('', `Custo total da rodada (respostas + avaliador): US$ ${totalCost.toFixed(4)}`, '', '## Perguntas', '')
for (const r of rows) {
  lines.push(`### ${r.pass ? '✓' : '✗'} ${r.mode} ${r.id} — ${r.question}`, '', `${r.detail}`, '', `> ${r.reply.replace(/\n/g, '\n> ')}`, '')
}
writeFileSync(join(dir, 'report.md'), lines.join('\n'))
const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
writeFileSync(
  join(dir, 'results.csv'),
  ['mode,id,pass,score,model,reasoning_effort,cost_usd,judge_cost_usd,duration_ms,question,detail,reply', ...rows.map((r) => [r.mode, r.id, r.pass, r.score ?? '', r.model, r.effort ?? '', r.cost_usd, r.judge_cost_usd, r.duration_ms, r.question, r.detail, r.reply].map(csvCell).join(','))].join('\n'),
)
writeFileSync(join(dir, 'results.json'), JSON.stringify({ stamp, label, configOverride, rows }, null, 2))
console.log(`\nRelatório: ${join(dir, 'report.md')}`)
for (const m of modes) console.log(`${m}: ${CRITERIA[m].ok(rows.filter((x) => x.mode === m)) ? 'PASSOU' : 'NÃO PASSOU'}`)
console.log(`Custo total: US$ ${totalCost.toFixed(4)}`)
