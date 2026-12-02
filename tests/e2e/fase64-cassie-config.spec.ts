import { expect, test } from '@playwright/test'
import { getAuthenticatedClient } from './fixtures.js'

// Fase 64, Parte 2 — cada modo usa o modelo de `cassie_model_config` e cada
// chamada grava `cassie_usage_log` (modelo, tokens, custo, tempo). Roda contra
// a função publicada, no cliente demo Loja Aurora (sem dado pessoal real).
test.describe.configure({ mode: 'serial' })
test.setTimeout(240_000)

const FUNCTION_URL = `${process.env.VITE_SUPABASE_URL}/functions/v1/CASSIE/chat`
const MODES = ['assistente', 'analista', 'consultora', 'auditora'] as const

test('os 4 modos respondem com o modelo da config e registram custo e tempo', async () => {
  const admin = await getAuthenticatedClient('admin')
  const { data: session } = await admin.auth.getSession()
  const { data: demo } = await admin.from('clients').select('id').ilike('name', 'Loja Aurora%').single()
  const { data: configs } = await admin.from('cassie_model_config').select('key, model, reasoning_effort')
  const modelOf = new Map((configs ?? []).map((c) => [c.key, c.model]))
  const startedAt = new Date().toISOString()

  for (const mode of MODES) {
    const res = await fetch(FUNCTION_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.session!.access_token}`,
        apikey: process.env.VITE_SUPABASE_ANON_KEY!,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ client_id: demo!.id, mode, message: 'Em uma frase: como está o desempenho deste cliente?' }),
    })
    const body = (await res.json()) as { reply?: string }
    expect(res.status, `${mode}: ${JSON.stringify(body)}`).toBe(200)
    expect(String(body.reply).length).toBeGreaterThan(10)
  }

  const { data: logs } = await admin
    .from('cassie_usage_log')
    .select('mode, model, input_tokens, output_tokens, cost_usd, duration_ms, ok')
    .eq('client_id', demo!.id)
    .gte('created_at', startedAt)
  expect(logs).toHaveLength(MODES.length)
  for (const log of logs ?? []) {
    expect(log.ok).toBe(true)
    expect(log.model).toBe(modelOf.get(log.mode))
    expect(log.input_tokens).toBeGreaterThan(0)
    expect(log.output_tokens).toBeGreaterThan(0)
    expect(Number(log.cost_usd)).toBeGreaterThan(0)
    expect(log.duration_ms).toBeGreaterThan(0)
  }
  console.table(logs)
})

test('RLS: cliente não lê a config nem o log de uso', async () => {
  const cliente = await getAuthenticatedClient('cliente')
  const { data: config } = await cliente.from('cassie_model_config').select('key')
  const { data: log } = await cliente.from('cassie_usage_log').select('id')
  expect(config ?? []).toHaveLength(0)
  expect(log ?? []).toHaveLength(0)
})
