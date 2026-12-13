import { expect, test } from '@playwright/test'
import { getAuthenticatedClient, loginAs } from './fixtures.ts'

// Reunião atrasada em vermelho e arquivo abrindo pelo endereço do app.
// Só com a conta de demonstração "Clínica Sorriso (demo)"; tudo apagado no fim.
const DEMO_NAME = 'Clínica Sorriso (demo)'
// PNG: o Chromium dos testes não tem visor de PDF (baixaria o arquivo).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

test('reunião agendada há mais de 24 h aparece como Atrasada (vermelho)', async ({ page }) => {
  const admin = await getAuthenticatedClient('admin')
  const { data: client } = await admin.from('clients').select('id').eq('name', DEMO_NAME).single()
  const { data: m } = await admin
    .from('meetings')
    .insert({ client_id: client!.id, title: 'Reunião atrasada E2E', date: new Date(Date.now() - 30 * 3600_000).toISOString(), status: 'scheduled' })
    .select('id')
    .single()
  try {
    await loginAs(page, 'admin')
    await page.goto('/client-meetings')
    const row = page.locator('[data-overdue="true"]', { hasText: 'Reunião atrasada E2E' })
    await expect(row).toBeVisible()
    await expect(row).toContainText('Atrasada')
  } finally {
    await admin.from('meetings').delete().eq('id', m!.id)
  }
})

test('arquivo abre pelo endereço do app (blob:), sem o link do Supabase', async ({ page, context }) => {
  const admin = await getAuthenticatedClient('admin')
  const { data: client } = await admin.from('clients').select('id').eq('name', DEMO_NAME).single()
  const path = `${client!.id}/${Date.now()}-arquivo-e2e.png`
  expect((await admin.storage.from('client-files').upload(path, PNG, { contentType: 'image/png' })).error).toBeNull()
  const { data: f } = await admin.from('file_items').insert({ name: 'Arquivo E2E.png', client_id: client!.id, folder: 'Teste', file_url: path, file_type: 'image/png' }).select('id').single()
  try {
    await loginAs(page, 'admin')
    await page.goto('/client-files')
    await page.getByRole('combobox').first().click()
    await page.getByRole('option', { name: DEMO_NAME }).click()
    const row = page.locator('div', { hasText: 'Arquivo E2E.png' }).filter({ has: page.getByRole('button', { name: 'Abrir' }) }).last()
    const [tab] = await Promise.all([context.waitForEvent('page'), row.getByRole('button', { name: 'Abrir' }).click()])
    await expect.poll(() => tab.url()).toMatch(/^blob:http/)
    expect(tab.url()).not.toContain('supabase')
  } finally {
    await admin.from('file_items').delete().eq('id', f!.id)
    await admin.storage.from('client-files').remove([path])
  }
})
