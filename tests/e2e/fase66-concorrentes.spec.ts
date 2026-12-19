import { expect, test } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { getAuthenticatedClient, loginAs } from './fixtures.ts'

// Análise de concorrentes — só com a conta de demonstração "Loja Aurora"
// (plano Dominação). Tudo que o teste cria é apagado no fim; os dados que a
// demo já traz (3 concorrentes, meses atuais) não são tocados.
// Senha do login demo em DEMO_LOGIN_PASSWORD (.env.local).

const DEMO_EMAIL = 'demo@lojaaurora.com'
const DEMO_NAME = 'Loja Aurora'
// Cliente demo Dominação sem concorrente cadastrado (teste do aviso).
const DEMO_NO_COMPETITORS = 'Auditoria (demo)'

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
  await expect(page.getByRole('combobox', { name: 'Cliente' })).toContainText('Escolha um cliente Dominação')
  await page.getByRole('combobox', { name: 'Cliente' }).click()
  await expect(page.getByRole('option')).toHaveCount(dominacao.length)
  const options = (await page.getByRole('option').allInnerTexts()).map((t) => t.replace(/ \(demonstração\)$/, '').trim())
  expect(options.sort()).toEqual([...dominacao].sort())
  for (const name of others) expect(options).not.toContain(name)
})

test('RLS: o cliente não lê concorrentes, análises, dados nem prints (nem publicada)', async () => {
  const admin = await getAuthenticatedClient('admin')
  const { data: client } = await admin.from('clients').select('id').eq('name', DEMO_NAME).single()
  const clientId = client!.id as string
  const { data: comp, error: compErr } = await admin.from('competitors').insert({ client_id: clientId, name: 'Concorrente Teste E2E', active: false }).select('id').single()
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

test('Parte 2: "Copiar do mês anterior" e valores automáticos do cliente', async ({ page }) => {
  const admin = await getAuthenticatedClient('admin')
  const { data: client } = await admin.from('clients').select('id').eq('name', DEMO_NAME).single()
  const clientId = client!.id as string
  const { data: conn } = await admin
    .from('digital_asset_connections')
    .select('id, digital_assets!inner(client_id)')
    .eq('digital_assets.client_id', clientId)
    .eq('provider', 'meta_ads')
    .limit(1)
    .single()
  const competitorIds: string[] = []
  const analysisIds: string[] = []
  try {
    const { data: comps } = await admin
      .from('competitors')
      .insert([1, 2, 3].map((i) => ({ client_id: clientId, name: `Concorrente E2E ${i}`, active: false })))
      .select('id')
    competitorIds.push(...(comps ?? []).map((c) => c.id))
    const { data: prev } = await admin
      .from('competitor_analyses')
      .insert({ client_id: clientId, reference_month: '2019-11-01', best_competitor_id: competitorIds[0] })
      .select('id')
      .single()
    analysisIds.push(prev!.id)
    const { error: seedErr } = await admin.from('competitor_analysis_entries').insert([
      { analysis_id: prev!.id, competitor_id: competitorIds[0], meta_active_ads: 9, formats: ['video'], maps_rating: 4.6, main_offer: 'Oferta E2E' },
      { analysis_id: prev!.id, competitor_id: null, formats: [], maps_rating: 4.9, instagram_followers: 1500 },
    ])
    expect(seedErr).toBeNull()
    // Anúncios do cliente (como a sincronização gravaria): 2 ativos no Meta + 1 inativo.
    await admin.from('client_ads').insert([
      { client_id: clientId, connection_id: conn!.id, channel: 'meta_ads', external_ad_id: 'e2e-1', format: 'video', active: true, started_at: '2019-12-02' },
      { client_id: clientId, connection_id: conn!.id, channel: 'meta_ads', external_ad_id: 'e2e-2', format: 'imagem', active: true, started_at: '2019-10-01' },
      { client_id: clientId, connection_id: conn!.id, channel: 'meta_ads', external_ad_id: 'e2e-3', format: 'carrossel', active: false, started_at: '2019-09-01' },
    ])

    await loginAs(page, 'admin')
    await page.goto(`/competitors?cliente=${clientId}`)
    await expect(page.getByRole('button', { name: /novembro de 2019/ })).toBeVisible()
    // Seletor de mês do app (sem digitar): volta até 2019 e escolhe Dez.
    await page.getByRole('button', { name: /de \d{4}$/ }).click()
    const pop = page.locator('[data-radix-popper-content-wrapper]')
    for (let y = new Date().getFullYear(); y > 2019; y--) await pop.getByRole('button').first().click()
    await expect(pop.getByText('2019')).toBeVisible()
    await pop.getByRole('button', { name: 'Dez' }).click()
    await expect(page.getByRole('checkbox', { name: 'Copiar do mês anterior' })).toBeChecked()
    await page.getByRole('button', { name: 'Nova análise do mês' }).click()
    await expect(page.getByRole('heading', { name: 'dezembro de 2019' })).toBeVisible()

    const { data: created } = await admin.from('competitor_analyses').select('id, best_competitor_id').eq('client_id', clientId).eq('reference_month', '2019-12-01').single()
    analysisIds.push(created!.id)
    expect(created!.best_competitor_id).toBe(competitorIds[0])
    const { data: copied } = await admin.from('competitor_analysis_entries').select('competitor_id, meta_active_ads, formats, maps_rating, main_offer, instagram_followers').eq('analysis_id', created!.id)
    const compRow = copied!.find((r) => r.competitor_id === competitorIds[0])!
    expect(compRow).toMatchObject({ meta_active_ads: 9, formats: ['video'], main_offer: 'Oferta E2E' })
    expect(Number(compRow.maps_rating)).toBe(4.6)
    const clientRow = copied!.find((r) => r.competitor_id === null)!
    expect(clientRow.instagram_followers).toBe(1500)
    // Nenhum print copiado.
    const { count: prints } = await admin.from('competitor_prints').select('id', { count: 'exact', head: true }).eq('analysis_id', created!.id)
    expect(prints).toBe(0)

    // Lado do cliente: anúncios ativos no Meta = 2 (automático), novos no mês = 1.
    const metaInput = page.getByRole('spinbutton', { name: 'Anúncios ativos no Meta' }).first()
    await expect(metaInput).toHaveValue('2')
    await expect(metaInput).toBeDisabled()
    await expect(page.getByRole('spinbutton', { name: 'Anúncios novos no mês' }).first()).toHaveValue('1')
    await expect(page.getByText('automático').first()).toBeVisible()
  } finally {
    await admin.from('client_ads').delete().eq('client_id', clientId).like('external_ad_id', 'e2e-%')
    if (analysisIds.length) await admin.from('competitor_analyses').delete().in('id', analysisIds)
    await admin.from('competitor_analyses').delete().eq('client_id', clientId).eq('reference_month', '2019-12-01')
    if (competitorIds.length) await admin.from('competitors').delete().in('id', competitorIds)
  }
})

test('Parte 3: comparação, mudanças do mês e visão rápida na tela', async ({ page }) => {
  const admin = await getAuthenticatedClient('admin')
  const { data: client } = await admin.from('clients').select('id').eq('name', DEMO_NAME).single()
  const clientId = client!.id as string
  const competitorIds: string[] = []
  const analysisIds: string[] = []
  try {
    const { data: comps } = await admin
      .from('competitors')
      .insert([1, 2, 3].map((i) => ({ client_id: clientId, name: `Comparação E2E ${i}`, active: false })))
      .select('id')
    competitorIds.push(...(comps ?? []).map((c) => c.id))
    const best = competitorIds[0]
    const { data: an } = await admin
      .from('competitor_analyses')
      .insert([
        { client_id: clientId, reference_month: '2019-11-01', best_competitor_id: best },
        { client_id: clientId, reference_month: '2019-12-01', best_competitor_id: best },
      ])
      .select('id, reference_month')
    analysisIds.push(...(an ?? []).map((a) => a.id))
    const nov = an!.find((a) => a.reference_month === '2019-11-01')!.id
    const dec = an!.find((a) => a.reference_month === '2019-12-01')!.id
    const { error } = await admin.from('competitor_analysis_entries').insert([
      { analysis_id: nov, competitor_id: best, formats: ['imagem'], meta_active_ads: 4, google_advertises: false },
      { analysis_id: dec, competitor_id: best, formats: ['imagem', 'video'], meta_active_ads: 10, google_advertises: true, google_ads_count: 2, oldest_ad_days: 95, whatsapp_response_minutes: 5 },
      { analysis_id: dec, competitor_id: null, formats: [], whatsapp_response_minutes: 12, maps_rating: 4.8 },
    ])
    expect(error).toBeNull()

    await loginAs(page, 'admin')
    await page.goto(`/competitors?cliente=${clientId}&mes=${dec}`)
    const table = page.getByTestId('competitor-comparison')
    await expect(table).toBeVisible()
    await expect(table.locator('[data-row="whatsapp_response_minutes"]')).toContainText('Concorrente')
    await expect(table.locator('[data-row="oldest_ad_days"]')).toContainText('anúncio estável há 95 dias')
    await expect(table.locator('[data-row="main_offer"]')).not.toContainText('Cliente')
    const changes = page.getByTestId(`changes-${best}`)
    await expect(changes).toContainText('+6 anúncios ativos no Meta')
    await expect(changes).toContainText('começou a anunciar no Google')
    await expect(changes).toContainText('novo formato: vídeo')
    await expect(page.getByRole('cell', { name: 'Comparação E2E 1', exact: true })).toBeVisible()
  } finally {
    if (analysisIds.length) await admin.from('competitor_analyses').delete().in('id', analysisIds)
    if (competitorIds.length) await admin.from('competitors').delete().in('id', competitorIds)
  }
})

test('Parte 4: C.A.S.S.I.E. não recebe prints nem nomes; publicar leva só a conclusão ao cliente', async ({ page }) => {
  const admin = await getAuthenticatedClient('admin')
  const { data: client } = await admin.from('clients').select('id').eq('name', DEMO_NAME).single()
  const clientId = client!.id as string
  const competitorIds: string[] = []
  const analysisIds: string[] = []
  const printPath = `${clientId}/e2e/print-secreto-e2e.png`
  try {
    const { data: comps } = await admin
      .from('competitors')
      .insert([{ client_id: clientId, name: 'Odonto Nome Secreto E2E', site_url: 'https://exemplo.invalid/segredo', active: false }])
      .select('id')
    competitorIds.push(...(comps ?? []).map((c) => c.id))
    const { data: an } = await admin
      .from('competitor_analyses')
      .insert({ client_id: clientId, reference_month: '2019-12-01', best_competitor_id: competitorIds[0] })
      .select('id')
      .single()
    analysisIds.push(an!.id)
    await admin.from('competitor_analysis_entries').insert({ analysis_id: an!.id, competitor_id: competitorIds[0], formats: ['video'], meta_active_ads: 12, notes: 'observação secreta E2E' })
    await admin.from('competitor_prints').insert({ analysis_id: an!.id, competitor_id: competitorIds[0], storage_path: printPath, kind: 'anuncio' })

    // O que a Consultora receberia (dry_run: sem chamar a OpenAI).
    const token = (await admin.auth.getSession()).data.session!.access_token
    const res = await fetch(`${process.env.VITE_SUPABASE_URL}/functions/v1/CASSIE/suggest-competitor-conclusion`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, apikey: process.env.VITE_SUPABASE_ANON_KEY!, 'Content-Type': 'application/json' },
      body: JSON.stringify({ analysis_id: an!.id, dry_run: true }),
    })
    const resBody = (await res.json()) as { payload: string; error?: string }
    expect(res.status, resBody.error).toBe(200)
    const { payload } = resBody
    expect(payload).toContain('Anúncios ativos no Meta')
    expect(payload).toContain('| 12 |')
    for (const secret of ['print-secreto', printPath, 'Nome Secreto', 'exemplo.invalid', 'observação secreta']) expect(payload).not.toContain(secret)

    // Publicar pela tela.
    await loginAs(page, 'admin')
    await page.goto(`/competitors?cliente=${clientId}&mes=${an!.id}`)
    await page.getByLabel('Alertas').fill('O concorrente principal renova anúncios toda semana.')
    await page.getByLabel('Oportunidades').fill('Vídeos curtos com depoimento.')
    await page.getByLabel('Ação 1', { exact: true }).fill('Publicar 2 vídeos novos')
    await page.getByLabel('Responsável pela ação 1').fill('Gestor de tráfego')
    await page.getByLabel('Como medir a ação 1').fill('2 vídeos no ar até dia 15')
    await page.getByRole('button', { name: 'Publicar' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click()
    await expect(page.getByText('Publicada', { exact: true })).toBeVisible()

    const { data: published } = await admin.from('competitor_analyses').select('status, manager_analysis_id').eq('id', an!.id).single()
    expect(published!.status).toBe('publicada')
    const { data: ma } = await admin.from('manager_analyses').select('id, status, extra_fields').eq('id', published!.manager_analysis_id).single()
    const text = (ma!.extra_fields as { concorrencia: string }).concorrencia
    expect(text).toContain('Alertas: O concorrente principal renova anúncios toda semana.')
    expect(text).toContain('1. Publicar 2 vídeos novos — responsável: Gestor de tráfego — como medir: 2 vídeos no ar até dia 15')
    expect(text).not.toContain('Nome Secreto')

    // Cliente: não vê enquanto a Análise do Gestor é rascunho; vê a conclusão quando ela é publicada.
    const demo = await demoClientSession()
    const { data: hidden } = await demo.from('manager_analyses').select('id').eq('id', ma!.id)
    expect(hidden).toEqual([])
    await admin.from('manager_analyses').update({ status: 'publicada', published_at: new Date().toISOString() }).eq('id', ma!.id)
    const { data: visible } = await demo.from('manager_analyses').select('extra_fields').eq('id', ma!.id).single()
    expect((visible!.extra_fields as { concorrencia: string }).concorrencia).toBe(text)
    analysisIds.push(`ma:${ma!.id}`)
  } finally {
    for (const id of analysisIds.filter((x) => x.startsWith('ma:'))) await admin.from('manager_analyses').delete().eq('id', id.slice(3))
    const ids = analysisIds.filter((x) => !x.startsWith('ma:'))
    if (ids.length) await admin.from('competitor_analyses').delete().in('id', ids)
    if (competitorIds.length) await admin.from('competitors').delete().in('id', competitorIds)
  }
})

test('Parte 5: Lembretes do gestor nas Configurações (dia do mês)', async ({ page }) => {
  const admin = await getAuthenticatedClient('admin')
  const { data: before } = await admin.from('manager_reminder_settings').select('enabled, day_of_month').eq('kind', 'competitor_analysis').single()
  try {
    await loginAs(page, 'admin')
    await page.goto('/settings')
    await page.getByRole('tab', { name: 'Agência' }).click()
    await expect(page.getByText('Lembretes do gestor')).toBeVisible()
    await page.getByRole('combobox', { name: 'Dia do mês do lembrete de análise de concorrentes' }).click()
    await page.getByRole('option', { name: '15', exact: true }).click()
    await expect.poll(async () => (await admin.from('manager_reminder_settings').select('day_of_month').eq('kind', 'competitor_analysis').single()).data?.day_of_month).toBe(15)
  } finally {
    await admin.from('manager_reminder_settings').update(before!).eq('kind', 'competitor_analysis')
  }
})

test('apagar rascunho e aviso sem concorrente cadastrado', async ({ page }) => {
  const admin = await getAuthenticatedClient('admin')
  const { data: client } = await admin.from('clients').select('id').eq('name', DEMO_NO_COMPETITORS).single()
  const clientId = client!.id as string
  const { data: own } = await admin.from('competitors').select('id').eq('client_id', clientId)
  test.skip((own ?? []).length > 0, 'cliente demo já tem concorrentes cadastrados')
  const { data: an } = await admin.from('competitor_analyses').insert({ client_id: clientId, reference_month: '2019-10-01' }).select('id').single()
  try {
    await loginAs(page, 'admin')
    await page.goto(`/competitors?cliente=${clientId}&mes=${an!.id}`)
    await expect(page.getByTestId('best-of-month')).toHaveText('Nenhum concorrente cadastrado. Cadastre um na aba "Concorrentes".')
    await page.getByRole('button', { name: 'Apagar rascunho' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Apagar' }).click()
    await expect.poll(async () => (await admin.from('competitor_analyses').select('id').eq('id', an!.id)).data?.length).toBe(0)
  } finally {
    await admin.from('competitor_analyses').delete().eq('id', an!.id)
  }
})
