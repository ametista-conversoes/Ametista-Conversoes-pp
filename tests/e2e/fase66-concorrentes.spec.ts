import { expect, test } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { getAuthenticatedClient, loginAs } from './fixtures.ts'

// Análise de concorrentes — só com a conta de demonstração "Clínica Sorriso
// (demo)" (plano Dominação). Tudo que o teste cria é apagado no fim.
// Senha do login demo em DEMO_LOGIN_PASSWORD (.env.local).

const DEMO_EMAIL = 'demo@clinicasorriso.com.br'
const DEMO_NAME = 'Clínica Sorriso (demo)'

async function demoClientSession() {
  const password = process.env.DEMO_LOGIN_PASSWORD
  if (!password) throw new Error('DEMO_LOGIN_PASSWORD não encontrado — confira o .env.local')
  const c = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
  const { error } = await c.auth.signInWithPassword({ email: DEMO_EMAIL, password })
  if (error) throw error
  return c
}

test.describe.configure({ mode: 'serial' })

test('a página lista só clientes Dominação', async ({ page }) => {
  const admin = await getAuthenticatedClient('admin')
  const { data: all } = await admin.from('clients').select('name, plan').neq('status', 'churned')
  const dominacao = (all ?? []).filter((c) => c.plan === 'dominacao').map((c) => c.name)
  const others = (all ?? []).filter((c) => c.plan !== 'dominacao').map((c) => c.name)

  await loginAs(page, 'admin')
  await page.goto('/competitors')
  await page.getByRole('combobox', { name: 'Cliente' }).click()
  const options = (await page.getByRole('option').allInnerTexts()).map((t) => t.replace(/ \(demonstração\)$/, '').trim())
  expect(options.sort()).toEqual([...dominacao].sort())
  for (const name of others) expect(options).not.toContain(name)
})

test('RLS: o cliente não lê concorrentes, análises, dados nem prints (nem publicada)', async () => {
  const admin = await getAuthenticatedClient('admin')
  const { data: client } = await admin.from('clients').select('id').eq('name', DEMO_NAME).single()
  const clientId = client!.id as string
  const { data: comp, error: compErr } = await admin.from('competitors').insert({ client_id: clientId, name: 'Concorrente Teste E2E' }).select('id').single()
  expect(compErr).toBeNull()
  const { data: analysis, error: anErr } = await admin
    .from('competitor_analyses')
    .insert({ client_id: clientId, reference_month: '2020-01-01', status: 'publicada', best_competitor_id: comp!.id, alerts: 'teste' })
    .select('id')
    .single()
  expect(anErr).toBeNull()
  try {
    await admin.from('competitor_analysis_entries').insert({ analysis_id: analysis!.id, competitor_id: comp!.id, meta_active_ads: 3 })
    const demo = await demoClientSession()
    for (const table of ['competitors', 'competitor_analyses', 'competitor_analysis_entries', 'competitor_prints', 'client_ads']) {
      const { data, error } = await demo.from(table).select('id')
      expect(error, table).toBeNull()
      expect(data, table).toEqual([])
    }
    const { data: files } = await demo.storage.from('competitor-prints').list(clientId)
    expect(files ?? []).toEqual([])
  } finally {
    await admin.from('competitor_analyses').delete().eq('id', analysis!.id)
    await admin.from('competitors').delete().eq('id', comp!.id)
  }
})

test('máximo de 5 concorrentes ativos por cliente', async () => {
  const admin = await getAuthenticatedClient('admin')
  const { data: client } = await admin.from('clients').select('id').eq('name', DEMO_NAME).single()
  const clientId = client!.id as string
  const { count } = await admin.from('competitors').select('id', { count: 'exact', head: true }).eq('client_id', clientId).eq('active', true)
  const toCreate = 6 - (count ?? 0)
  const ids: string[] = []
  try {
    let lastError: { message: string } | null = null
    for (let i = 0; i < toCreate; i++) {
      const { data, error } = await admin.from('competitors').insert({ client_id: clientId, name: `Limite E2E ${i}` }).select('id').maybeSingle()
      if (data) ids.push(data.id)
      lastError = error
    }
    expect(lastError?.message).toContain('Máximo de 5')
  } finally {
    if (ids.length) await admin.from('competitors').delete().in('id', ids)
  }
})
