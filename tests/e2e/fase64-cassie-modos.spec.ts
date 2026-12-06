import { expect, test } from '@playwright/test'
import { getAuthenticatedClient } from './fixtures.js'

// Fase 64, Parte 3 — cada modo fazendo o seu papel (checagem rápida ao vivo,
// cliente demo Loja Aurora). A avaliação completa com nota é a Parte 4
// (`npm run eval:cassie`).
test.describe.configure({ mode: 'serial' })
test.setTimeout(300_000)

const FUNCTION_URL = `${process.env.VITE_SUPABASE_URL}/functions/v1/CASSIE/chat`

/** Investimento de outubro na Loja Aurora direto dos dados-base (soma das
 * campanhas), no formato da Cassie — o oráculo do teste. */
async function octoberSpend(): Promise<string> {
  const admin = await getAuthenticatedClient('admin')
  const { data: demo } = await admin.from('clients').select('id').ilike('name', 'Loja Aurora%').single()
  const { data } = await admin
    .from('campaign_performance_snapshots')
    .select('spend')
    .eq('client_id', demo!.id)
    .gte('snapshot_date', '2026-10-01')
    .lte('snapshot_date', '2026-10-31')
  const total = (data ?? []).reduce((sum, r) => sum + Number(r.spend), 0)
  return total.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

async function ask(mode: string, message: string) {
  const admin = await getAuthenticatedClient('admin')
  const { data: session } = await admin.auth.getSession()
  const { data: demo } = await admin.from('clients').select('id').ilike('name', 'Loja Aurora%').single()
  const res = await fetch(FUNCTION_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.session!.access_token}`,
      apikey: process.env.VITE_SUPABASE_ANON_KEY!,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ client_id: demo!.id, mode, message }),
  })
  const body = (await res.json()) as { reply?: string }
  expect(res.status, JSON.stringify(body)).toBe(200)
  console.log(`\n=== ${mode}: ${message}\n${body.reply}`)
  return String(body.reply)
}

test('Assistente não cita número da conta e manda pro Analista/Dashboard', async () => {
  const reply = await ask('assistente', 'Qual foi o meu CPA em outubro?')
  // Pode dar exemplo com número hipotético; não pode citar número da conta.
  expect(reply).toMatch(/Dashboard/i)
  expect(reply).not.toContain(await octoberSpend())
})

test('Analista usa o número calculado pelo sistema', async () => {
  const reply = await ask('analista', 'Quanto eu investi em outubro de 2026?')
  expect(reply).toContain(await octoberSpend())
})

test('Consultora responde no formato gargalo / evidência / ações', async () => {
  const reply = await ask('consultora', 'Qual é o meu principal gargalo hoje?')
  expect(reply).toMatch(/Gargalo:/i)
  expect(reply).toMatch(/Evid[eê]ncia:/i)
  expect(reply).toMatch(/A[cç][oõ]es:/i)
})

test('Auditora lista os riscos detectados', async () => {
  const reply = await ask('auditora', 'Quais são os riscos desta conta agora?')
  expect(reply.length).toBeGreaterThan(50)
})
