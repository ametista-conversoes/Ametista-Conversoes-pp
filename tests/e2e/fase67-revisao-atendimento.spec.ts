import { expect, test } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { getAuthenticatedClient, loginAs } from './fixtures.ts'
import { runServiceReviewJobs } from '../../supabase/functions/_shared/service-review-jobs.ts'

// Revisão de atendimento — só com a conta de demonstração "Clínica Bella Estética
// (demo)". Tudo que o teste cria é apagado no fim. Senha do login demo em
// DEMO_LOGIN_PASSWORD (.env.local).

const DEMO_EMAIL = 'demo@bellaestetica.com.br'
const DEMO_NAME = 'Clínica Bella Estética (demo)'
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

async function demoClientSession() {
  const c = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
  const { error } = await c.auth.signInWithPassword({ email: DEMO_EMAIL, password: process.env.DEMO_LOGIN_PASSWORD! })
  if (error) throw error
  return c
}

async function demoClientId() {
  const admin = await getAuthenticatedClient('admin')
  const { data } = await admin.from('clients').select('id').eq('name', DEMO_NAME).single()
  return { admin, clientId: data!.id as string }
}

test.describe.configure({ mode: 'serial' })

test('Parte 1: lista só Escala/Dominação, cria ciclo e mostra a mensagem para pedir os prints', async ({ page }) => {
  const { admin, clientId } = await demoClientId()
  const { data: all } = await admin.from('clients').select('name, plan').neq('status', 'churned')
  const allowed = (all ?? []).filter((c) => c.plan === 'escala' || c.plan === 'dominacao').map((c) => c.name)
  await loginAs(page, 'admin')
  await page.goto('/service-review')
  await expect(page.getByRole('combobox', { name: 'Cliente' })).toContainText('Escolha um cliente')
  await page.getByRole('combobox', { name: 'Cliente' }).click()
  await expect(page.getByRole('option')).toHaveCount(allowed.length)
  const options = (await page.getByRole('option').allInnerTexts()).map((t) => t.replace(/ \(demonstração\)$/, '').trim())
  expect(options.sort()).toEqual([...allowed].sort())
  await page.keyboard.press('Escape')

  await page.goto(`/service-review?cliente=${clientId}`)
  await page.getByRole('button', { name: /de \d{4}$/ }).click()
  const pop = page.locator('[data-radix-popper-content-wrapper]')
  for (let y = new Date().getFullYear(); y > 2019; y--) await pop.getByRole('button').first().click()
  await pop.getByRole('button', { name: 'Dez' }).click()
  try {
    await page.getByRole('button', { name: 'Novo ciclo' }).click()
    await expect(page.getByTestId('request-prints-message')).toContainText('Clínica Bella Estética, para a revisão do roteiro de atendimento')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('cycle-status')).toHaveText('Coletando conversas')
    await page.getByRole('button', { name: 'Classificando' }).click()
    await expect(page.getByTestId('cycle-status')).toHaveText('Classificando')
    const { data: cycle } = await admin.from('service_review_cycles').select('id, status').eq('client_id', clientId).eq('reference_month', '2019-12-01').single()
    expect(cycle!.status).toBe('classificando')
    const { data: hist } = await admin.from('service_review_history').select('event').eq('cycle_id', cycle!.id)
    expect(hist!.map((h) => h.event).sort()).toEqual(['ciclo_criado', 'status'])
  } finally {
    await admin.from('service_review_cycles').delete().eq('client_id', clientId).eq('reference_month', '2019-12-01')
  }
})

test('Parte 2: cadastro rápido com print, resumo (top 5) e RLS do cliente', async ({ page }) => {
  const { admin, clientId } = await demoClientId()
  const { data: cycle } = await admin.from('service_review_cycles').insert({ client_id: clientId, reference_month: '2019-11-01', status: 'classificando' }).select('id').single()
  const cycleId = cycle!.id as string
  try {
    const seed = [
      ...Array(3).fill('so_preco'),
      ...Array(2).fill('sem_resposta'),
      'preco_alto',
      'faltou',
      'sumiu_meio',
      'horario_distancia',
    ].map((p, i) => ({ cycle_id: cycleId, position: i + 1, loss_point: p, first_response_minutes: i === 0 ? 10 : i === 1 ? 30 : null }))
    expect((await admin.from('service_review_conversations').insert(seed)).error).toBeNull()

    await loginAs(page, 'admin')
    await page.goto(`/service-review?cliente=${clientId}&ciclo=${cycleId}`)
    await page.getByRole('button', { name: 'Cadastrar conversas' }).click()
    await page.getByRole('combobox', { name: 'Ponto de perda' }).click()
    await page.getByRole('option', { name: '2. Só queria preço' }).click()
    await page.getByLabel('Pergunta ou objeção do lead').fill('Quanto custa o clareamento?')
    await page.locator('input[type="file"]').setInputFiles({ name: 'print.png', mimeType: 'image/png', buffer: PNG })
    await expect(page.getByRole('img', { name: 'Print 1 da conversa' })).toBeVisible()
    await page.getByRole('button', { name: 'Salvar e próxima' }).click()
    await expect(page.getByRole('heading', { name: /Conversa 11 \(nova\)/ })).toBeVisible()
    await page.keyboard.press('Escape')

    await page.getByRole('tab', { name: 'Resumo' }).click()
    const summary = page.getByTestId('loss-summary')
    await expect(summary.locator('[data-point="so_preco"]')).toContainText('4 · 40%')
    // Empate em 1: vale a ordem da lista fixa (horário/distância antes de "sumiu no meio").
    await expect(summary.locator('[data-point="horario_distancia"]')).toContainText('top 5')
    await expect(summary.locator('[data-point="sumiu_meio"]')).not.toContainText('top 5')
    await expect(page.locator('[data-metric="review-firstResponse"]')).toContainText('20 min')

    const { count: prints } = await admin.from('service_review_prints').select('id', { count: 'exact', head: true }).eq('cycle_id', cycleId)
    expect(prints).toBe(1)

    // RLS: o cliente não lê nada da revisão (nem prints no storage).
    const demo = await demoClientSession()
    for (const t of ['service_review_cycles', 'service_review_conversations', 'service_review_prints', 'service_review_history', 'service_review_responses']) {
      const { data, error } = await demo.from(t).select('id')
      expect(error, t).toBeNull()
      expect(data, t).toEqual([])
    }
    const { data: files } = await demo.storage.from('service-review-prints').list(`${clientId}/${cycleId}`)
    expect(files ?? []).toEqual([])
  } finally {
    const { data: p } = await admin.from('service_review_prints').select('storage_path').eq('cycle_id', cycleId)
    if (p?.length) await admin.storage.from('service-review-prints').remove(p.map((x) => x.storage_path))
    await admin.from('service_review_cycles').delete().eq('id', cycleId)
  }
})

test('LGPD: prints apagados 90 dias depois de encerrar, textos mantidos e registro no histórico', async () => {
  const { admin, clientId } = await demoClientId()
  const closedAt = new Date(Date.now() - 91 * 86_400_000).toISOString()
  const { data: cycle } = await admin
    .from('service_review_cycles')
    .insert({ client_id: clientId, reference_month: '2019-10-01', status: 'encerrado', closed_at: closedAt })
    .select('id')
    .single()
  const cycleId = cycle!.id as string
  try {
    const { data: conv } = await admin.from('service_review_conversations').insert({ cycle_id: cycleId, loss_point: 'so_preco', lead_question: 'Quanto custa?' }).select('id').single()
    const path = `${clientId}/${cycleId}/${conv!.id}-lgpd.png`
    expect((await admin.storage.from('service-review-prints').upload(path, PNG, { contentType: 'image/png' })).error).toBeNull()
    await admin.from('service_review_prints').insert({ cycle_id: cycleId, conversation_id: conv!.id, storage_path: path })

    // Mesma rotina da função `metrics`/daily (aqui com a sessão de admin).
    const r = await runServiceReviewJobs(admin)
    expect(r.purgedPrints).toBeGreaterThanOrEqual(1)

    const { count } = await admin.from('service_review_prints').select('id', { count: 'exact', head: true }).eq('cycle_id', cycleId)
    expect(count).toBe(0)
    const { data: files } = await admin.storage.from('service-review-prints').list(`${clientId}/${cycleId}`)
    expect(files ?? []).toEqual([])
    const { data: kept } = await admin.from('service_review_conversations').select('lead_question').eq('cycle_id', cycleId).single()
    expect(kept!.lead_question).toBe('Quanto custa?')
    const { data: c } = await admin.from('service_review_cycles').select('prints_deleted_at').eq('id', cycleId).single()
    expect(c!.prints_deleted_at).not.toBeNull()
    const { data: hist } = await admin.from('service_review_history').select('event, details').eq('cycle_id', cycleId).eq('event', 'prints_apagados')
    expect(hist).toHaveLength(1)
  } finally {
    await admin.from('service_review_cycles').delete().eq('id', cycleId)
  }
})

test('Parte 3: entrada da C.A.S.S.I.E. sem imagem, telefone, e-mail nem observação; revisão manual', async ({ page }) => {
  const { admin, clientId } = await demoClientId()
  const { data: cycle } = await admin
    .from('service_review_cycles')
    .insert({ client_id: clientId, reference_month: '2019-09-01', status: 'classificando', current_quick_replies: '/oi Olá! ligue 11 3333-4444' })
    .select('id')
    .single()
  const cycleId = cycle!.id as string
  try {
    const { data: conv } = await admin
      .from('service_review_conversations')
      .insert([
        { cycle_id: cycleId, loss_point: 'so_preco', lead_question: 'Quanto custa? meu cel 11 98888-7777', clinic_answer: 'Depende', notes: 'OBS SECRETA E2E' },
        { cycle_id: cycleId, loss_point: 'sem_resposta', lead_question: 'Oi, ana.e2e@gmail.com', notes: 'OUTRA OBS' },
      ])
      .select('id')
    const path = `${clientId}/${cycleId}/${conv![0].id}-segredo.png`
    await admin.from('service_review_prints').insert({ cycle_id: cycleId, conversation_id: conv![0].id, storage_path: path })

    const token = (await admin.auth.getSession()).data.session!.access_token
    const res = await fetch(`${process.env.VITE_SUPABASE_URL}/functions/v1/CASSIE/service-review-responses`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, apikey: process.env.VITE_SUPABASE_ANON_KEY!, 'Content-Type': 'application/json' },
      body: JSON.stringify({ cycle_id: cycleId, dry_run: true }),
    })
    const body = (await res.json()) as { payload: string; points: string[]; error?: string }
    expect(res.status, body.error).toBe(200)
    expect(body.points).toEqual(['sem_resposta', 'so_preco']) // empate: ordem da lista fixa
    expect(body.payload).toContain('Clínica: Clínica Bella Estética')
    expect(body.payload).toContain('lead: "Quanto custa? meu cel [telefone removido]"')
    for (const secret of ['98888', '7777', 'ana.e2e@', '3333-4444', 'OBS SECRETA', 'OUTRA OBS', 'segredo.png', path, 'data:image', 'storage']) {
      expect(body.payload, secret).not.toContain(secret)
    }

    // Revisão manual (resposta já gerada como rascunho): aprovar, editar, descartar.
    await admin.from('service_review_responses').insert([
      { cycle_id: cycleId, loss_point: 'so_preco', shortcut: '/preco', message: 'Oi, [nome]! Que bom…', why: 'acolhe' },
      { cycle_id: cycleId, loss_point: 'so_preco', shortcut: '/preco2', message: 'Versão 2' },
    ])
    await loginAs(page, 'admin')
    await page.goto(`/service-review?cliente=${clientId}&ciclo=${cycleId}`)
    await page.getByRole('tab', { name: 'Respostas' }).click()
    const group = page.getByTestId('responses-so_preco')
    await group.getByRole('button', { name: 'Aprovar' }).first().click()
    await group.getByRole('button', { name: 'Descartar' }).last().click()
    await expect.poll(async () => (await admin.from('service_review_responses').select('shortcut, status').eq('cycle_id', cycleId).order('shortcut')).data).toEqual([
      { shortcut: '/preco', status: 'aprovada' },
      { shortcut: '/preco2', status: 'descartada' },
    ])
  } finally {
    await admin.from('service_review_cycles').delete().eq('id', cycleId)
  }
})

test('Parte 4/5: Roteiro v2 só com aprovada; publicar → Arquivos, Análise do Gestor, status; cliente vê só o roteiro', async ({ page }) => {
  const { admin, clientId } = await demoClientId()
  const { data: cycle } = await admin.from('service_review_cycles').insert({ client_id: clientId, reference_month: '2019-07-01', status: 'respostas_em_revisao' }).select('id').single()
  const cycleId = cycle!.id as string
  let fileId: string | null = null
  let analysisId: string | null = null
  let createdAnalysis = false
  try {
    await admin.from('service_review_conversations').insert([
      { cycle_id: cycleId, loss_point: 'so_preco', lead_question: 'Quanto custa?' },
      { cycle_id: cycleId, loss_point: 'sem_resposta' },
    ])
    const { data: resp } = await admin
      .from('service_review_responses')
      .insert({ cycle_id: cycleId, loss_point: 'so_preco', shortcut: '/avaliacao', message: 'Oi, [nome]! Prefere [dia/horário 1] ou [dia/horário 2]?', process_recommendation: 'Responder em até 15 min' })
      .select('id')
      .single()

    await loginAs(page, 'admin')
    await page.goto(`/service-review?cliente=${clientId}&ciclo=${cycleId}`)
    await page.getByRole('tab', { name: 'Roteiro v2' }).click()
    await expect(page.getByRole('button', { name: 'Publicar para o cliente' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Gerar Roteiro v2 (PDF)' })).toBeDisabled()

    await admin.from('service_review_responses').update({ status: 'aprovada' }).eq('id', resp!.id)
    await page.reload()
    await page.getByRole('tab', { name: 'Roteiro v2' }).click()
    await expect(page.getByTestId('script-preview')).toContainText('/avaliacao')
    await page.getByLabel('Meta para o próximo mês').fill('Lead → agendamento de 30% para 40%.')
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Gerar Roteiro v2 (PDF)' }).click()
    expect((await download).suggestedFilename()).toMatch(/^roteiro-atendimento-v2-clinica-bella-estetica-2019-07\.pdf$/)

    // Existe análise do período de hoje? (o teste não pode apagar uma real)
    const today = new Date().toISOString().slice(0, 10)
    const { data: pre } = await admin.from('manager_analyses').select('id').eq('client_id', clientId).lte('period_start', today).gte('period_end', today)
    createdAnalysis = (pre ?? []).length === 0

    await page.getByRole('button', { name: 'Publicar para o cliente' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click()
    await expect(page.getByTestId('client-script-message')).toContainText('/avaliacao')
    await expect(page.getByTestId('cycle-status')).toHaveText('Roteiro publicado')

    const { data: c } = await admin.from('service_review_cycles').select('status, roteiro_file_id, manager_analysis_id, measure_month, next_month_goal').eq('id', cycleId).single()
    fileId = c!.roteiro_file_id
    analysisId = c!.manager_analysis_id
    expect(c!.status).toBe('roteiro_publicado')
    expect(c!.next_month_goal).toBe('Lead → agendamento de 30% para 40%.')
    const { data: file } = await admin.from('file_items').select('folder, file_url, status').eq('id', fileId!).single()
    expect(file).toMatchObject({ folder: 'Roteiro de atendimento', status: 'approved' })
    const { data: ma } = await admin.from('manager_analyses').select('extra_fields').eq('id', analysisId!).single()
    expect((ma!.extra_fields as Record<string, string>).roteiro_atendimento).toContain('Respostas novas: /avaliacao')

    // Cliente: vê o PDF em Arquivos, mas nada do ciclo.
    const demo = await demoClientSession()
    const { data: files } = await demo.from('file_items').select('id').eq('id', fileId!)
    expect(files).toHaveLength(1)
    const { data: cycles } = await demo.from('service_review_cycles').select('id')
    expect(cycles).toEqual([])
  } finally {
    if (fileId) {
      const { data: f } = await admin.from('file_items').select('file_url').eq('id', fileId).single()
      if (f) await admin.storage.from('client-files').remove([f.file_url])
      await admin.from('file_items').delete().eq('id', fileId)
    }
    if (analysisId && createdAnalysis) await admin.from('manager_analyses').delete().eq('id', analysisId)
    else if (analysisId) {
      const { data: ma } = await admin.from('manager_analyses').select('extra_fields').eq('id', analysisId).single()
      const ef = { ...((ma?.extra_fields as Record<string, unknown>) ?? {}) }
      delete ef.roteiro_atendimento
      await admin.from('manager_analyses').update({ extra_fields: ef }).eq('id', analysisId)
    }
    await admin.from('push_notification_log').delete().eq('kind', 'service_script_published').eq('entity_id', cycleId)
    await admin.from('service_review_cycles').delete().eq('id', cycleId)
  }
})

test('Parte 5: antes × depois quando o mês de medição fecha', async ({ page }) => {
  const { admin, clientId } = await demoClientId()
  const { data: cycle } = await admin
    .from('service_review_cycles')
    .insert({ client_id: clientId, reference_month: '2019-05-01', status: 'encerrado', published_at: '2019-05-25T12:00:00Z', measure_month: '2019-06-01', closed_at: '2019-07-01T12:00:00Z' })
    .select('id')
    .single()
  try {
    await admin.from('service_review_conversations').insert({ cycle_id: cycle!.id, loss_point: 'so_preco', first_response_minutes: 40 })
    await loginAs(page, 'admin')
    await page.goto(`/service-review?cliente=${clientId}&ciclo=${cycle!.id}`)
    await page.getByRole('tab', { name: 'Resumo' }).click()
    const t = page.getByTestId('before-after')
    await expect(t).toContainText('Lead → agendamento')
    await expect(t).toContainText('Agendamento → venda')
    await expect(t).toContainText('Lead → venda')
    await expect(t).toContainText('40 min')
  } finally {
    await admin.from('service_review_cycles').delete().eq('id', cycle!.id)
  }
})

test('Parte 6: lembrete da revisão de atendimento nas Configurações', async ({ page }) => {
  const admin = await getAuthenticatedClient('admin')
  const { data: before } = await admin.from('manager_reminder_settings').select('enabled, day_of_month, second_day_of_month, frequency').eq('kind', 'service_review').single()
  expect(before).toMatchObject({ day_of_month: 20, second_day_of_month: 25, frequency: 'mensal' })
  try {
    await loginAs(page, 'admin')
    await page.goto('/settings')
    await page.getByRole('tab', { name: 'Agência' }).click()
    await page.getByRole('combobox', { name: 'Frequência do lembrete de revisão de atendimento' }).click()
    await page.getByRole('option', { name: 'Só no 1º mês do cliente' }).click()
    await expect.poll(async () => (await admin.from('manager_reminder_settings').select('frequency').eq('kind', 'service_review').single()).data?.frequency).toBe('primeiro_mes')
    await page.getByRole('combobox', { name: 'Dia de revisar o roteiro' }).click()
    await page.getByRole('option', { name: '26', exact: true }).click()
    await expect.poll(async () => (await admin.from('manager_reminder_settings').select('second_day_of_month').eq('kind', 'service_review').single()).data?.second_day_of_month).toBe(26)
  } finally {
    await admin.from('manager_reminder_settings').update(before!).eq('kind', 'service_review')
  }
})
