import { expect, test, type Page } from '@playwright/test'
import { getAuthenticatedClient, loginAs } from './fixtures.ts'

// Métricas com fonte única — mesmo cliente e mesmo período mostram os MESMOS
// números no Dashboard do Cliente, no Portal do Gestor, no Histórico Mensal
// (de onde sai o PDF) e no bloco que a C.A.S.S.I.E. recebe. Só a conta de
// demonstração "Clínica Sorriso (demo)" (rode "Recriar dados de demonstração"
// antes). Senha do login demo em DEMO_LOGIN_PASSWORD (.env.local).

const DEMO_EMAIL = 'demo@clinicasorriso.com.br'
const METRICS = ['spend', 'leads', 'costPerLead', 'sales', 'cpa', 'revenue', 'roas'] as const

async function loginDemoClient(page: Page) {
  const password = process.env.DEMO_LOGIN_PASSWORD
  if (!password) throw new Error('DEMO_LOGIN_PASSWORD não encontrado — confira o .env.local')
  await page.goto('/login')
  await page.locator('input[type="email"]').fill(DEMO_EMAIL)
  await page.locator('input[type="password"]').fill(password)
  await page.locator('button[type="submit"]').click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 10_000 })
}

async function readCards(page: Page, scope = page.locator('body')): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const key of METRICS) {
    const card = scope.locator(`[data-metric="${key}"]`).first()
    await expect(card).toBeVisible({ timeout: 15_000 })
    out[key] = ((await card.locator('p.text-2xl').innerText()) ?? '').trim()
  }
  return out
}

test.describe.configure({ mode: 'serial' })

let clientView: Record<string, string>
let clientPeriod: string

test('Dashboard do Cliente mostra o período e números sem NaN/Infinity', async ({ page }) => {
  await loginDemoClient(page)
  await page.goto('/dashboard')
  clientPeriod = (await page.locator('[data-metric="period"]').first().innerText()).trim()
  expect(clientPeriod).toMatch(/Período: \w+ de \d{4}/)
  clientView = await readCards(page)
  for (const v of Object.values(clientView)) expect(v).not.toMatch(/NaN|Infinity|undefined/)
})

test('Portal do Gestor mostra os mesmos números e o mesmo período', async ({ page }) => {
  const admin = await getAuthenticatedClient('admin')
  const { data } = await admin.from('clients').select('id').eq('name', 'Clínica Sorriso (demo)').single()
  await loginAs(page, 'admin')
  await page.goto(`/clients/${data!.id}`)
  const card = page.locator('text=Métricas de Performance').locator('xpath=ancestor::div[contains(@class,"rounded-xl")][1]')
  await expect(card.locator('[data-metric="period"]')).toHaveText(clientPeriod)
  const managerView = await readCards(page, card)
  expect(managerView).toEqual(clientView)
})

test('Histórico Mensal (base do PDF) do mês atual bate com o Dashboard', async ({ page }) => {
  await loginDemoClient(page)
  await page.goto('/reports')
  await page.getByRole('tab', { name: 'Histórico Mensal' }).click()
  await expect(page.locator('[data-metric="month-period"]')).toContainText(clientPeriod.replace('Período: ', ''))
  const tab = page.getByRole('tabpanel')
  const text = await tab.innerText()
  // Os cards do Histórico Mensal (mesmo objeto que vira o PDF) trazem os
  // mesmos valores formatados do Dashboard.
  for (const key of ['spend', 'leads', 'costPerLead', 'sales', 'cpa', 'roas'] as const) {
    expect(text, key).toContain(clientView[key])
  }
})

test('C.A.S.S.I.E. recebe os mesmos números (bloco do Analista)', async () => {
  const admin = await getAuthenticatedClient('admin')
  const { data } = await admin.from('clients').select('id').eq('name', 'Clínica Sorriso (demo)').single()
  const token = (await admin.auth.getSession()).data.session!.access_token
  const res = await fetch(`${process.env.VITE_SUPABASE_URL}/functions/v1/CASSIE/eval`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, apikey: process.env.VITE_SUPABASE_ANON_KEY!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'analista', client_id: data!.id, message: 'Quanto investi este mês? Responda em uma frase.' }),
  })
  const body = (await res.json()) as { context?: string }
  expect(res.status).toBe(200)
  const context = body.context ?? ''
  // A Cassie usa "R$ 1.234,56" (com espaço normal); a tela, o Intl (espaço fino).
  const norm = (s: string) => s.replace(/\s/g, ' ')
  const ctx = norm(context)
  expect(ctx).toContain(`Investimento | ${norm(clientView.spend)}`)
  expect(ctx).toContain(`Leads | ${clientView.leads}`)
  expect(ctx).toContain(`Custo por lead | ${norm(clientView.costPerLead)}`)
  expect(ctx).toContain(`CPA (custo por venda) | ${norm(clientView.cpa)}`)
})
