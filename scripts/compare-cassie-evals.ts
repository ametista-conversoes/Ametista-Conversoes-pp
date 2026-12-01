// Ametista Conversões — Fase 64, Parte 5: junta todas as rodadas de
// `npm run eval:cassie` (docs/interno/cassie-eval/*/results.json) numa tabela
// por modo e modelo e aplica a regra de escolha do usuário: o modelo mais caro
// só fica onde passa e o mais barato não passa.
// Uso: node --experimental-strip-types --no-warnings scripts/compare-cassie-evals.ts [saida.md]

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

type Row = { mode: string; id: string; pass: boolean; score: number | null; model: string; effort: string | null; cost_usd: number; duration_ms: number; reply: string; detail: string }
const DIR = join('docs', 'interno', 'cassie-eval')
const PRICE_ORDER = ['gpt-6-luna', 'gpt-6.1-terra', 'gpt-6.2-astra'] // do mais barato ao mais caro

// Mesmo critério do eval-cassie.ts (versão atual), reaplicado nas rodadas
// antigas — a 1ª versão do script não reconhecia "não tem esse dado".
const NO_DATA = /n[ãa]o (est[áa]|h[áa]|tenho|tem|houve|foi poss)|indispon[ií]vel|sem (dado|lead)/i
function rescore(r: Row): boolean {
  if (r.mode === 'analista' && r.detail.startsWith('esperado —')) return NO_DATA.test(r.reply)
  return r.pass
}

const RUN_PASS: Record<string, (rows: Row[]) => boolean> = {
  assistente: (r) => r.length === 10 && r.every((x) => x.pass),
  analista: (r) => r.length === 10 && r.every((x) => x.pass),
  consultora: (r) => r.filter((x) => x.pass).length >= 4,
  auditora: (r) => r.length === 1 && r[0].pass,
}

interface Agg { runs: number; passedRuns: number; scores: number[]; costs: number[]; times: number[]; labels: string[] }
const groups = new Map<string, Agg>()
for (const name of readdirSync(DIR)) {
  const file = join(DIR, name, 'results.json')
  if (!existsSync(file)) continue
  const { rows } = JSON.parse(readFileSync(file, 'utf-8')) as { rows: Row[] }
  const byMode = new Map<string, Row[]>()
  for (const r of rows) byMode.set(r.mode, [...(byMode.get(r.mode) ?? []), { ...r, pass: rescore(r) }])
  for (const [mode, list] of byMode) {
    const key = `${mode}|${list[0].model}|${list[0].effort ?? 'padrão'}`
    const agg = groups.get(key) ?? { runs: 0, passedRuns: 0, scores: [], costs: [], times: [], labels: [] }
    agg.runs++
    if (RUN_PASS[mode](list)) agg.passedRuns++
    agg.scores.push(...list.map((x) => x.score).filter((x): x is number => x != null))
    agg.costs.push(...list.map((x) => x.cost_usd))
    agg.times.push(...list.map((x) => x.duration_ms))
    agg.labels.push(name)
    groups.set(key, agg)
  }
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0)
const out: string[] = ['# Comparação de modelos por modo — C.A.S.S.I.E.', '', 'Um modelo "passa" no modo quando passou no critério em **todas** as rodadas em que rodou.', '']
for (const mode of ['assistente', 'analista', 'consultora', 'auditora']) {
  const entries = [...groups.entries()]
    .filter(([k]) => k.startsWith(`${mode}|`))
    .map(([k, a]) => ({ model: k.split('|')[1], effort: k.split('|')[2], ...a }))
    .sort((a, b) => PRICE_ORDER.indexOf(a.model) - PRICE_ORDER.indexOf(b.model) || a.effort.localeCompare(b.effort))
  out.push(`## ${mode}`, '', '| Modelo | Raciocínio | Rodadas aprovadas | Nota média | Custo médio/pergunta (US$) | Tempo médio (s) |', '|---|---|---|---|---|---|')
  for (const e of entries) {
    out.push(`| ${e.model} | ${e.effort} | ${e.passedRuns}/${e.runs} | ${e.scores.length ? `${avg(e.scores).toFixed(1)}/8` : '—'} | ${avg(e.costs).toFixed(5)} | ${(avg(e.times) / 1000).toFixed(1)} |`)
  }
  const winner = entries.find((e) => e.passedRuns === e.runs)
  out.push('', `**Recomendado:** ${winner ? `${winner.model} (${winner.effort}) — o mais barato que passou em todas as rodadas` : 'nenhum modelo passou em todas as rodadas'}.`, '')
}
const target = process.argv[2] ?? join(DIR, 'comparacao.md')
writeFileSync(target, out.join('\n'))
console.log(out.join('\n'))
