// Gera os PDFs dos manuais (cliente e gestor) a partir do HTML em
// docs/manuais, com o Chromium do Playwright.
// Uso: node scripts/gerar-manuais-pdf.mjs [pasta-saida]
// (padrão: Documents/01-Ametista-Conversoes/Manuais do usuário)
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const htmlDir = resolve('docs/manuais')
const outDir = resolve(process.argv[2] ?? join(homedir(), 'Documents', '01-Ametista-Conversoes', 'Manuais'))
const logo = `data:image/png;base64,${readFileSync(resolve('public/logo.png')).toString('base64')}`
mkdirSync(outDir, { recursive: true })

const browser = await chromium.launch()
const page = await browser.newPage()
for (const [file, out] of [
  ['manual-cliente.html', 'Manual do Cliente - App Ametista Conversões.pdf'],
  ['manual-gestor.html', 'Manual do Gestor - App Ametista Conversões.pdf'],
]) {
  // Abre o arquivo (pro CSS relativo carregar) e troca a logo pela imagem embutida.
  await page.goto(pathToFileURL(join(htmlDir, file)).href)
  await page.evaluate((src) => {
    for (const img of document.querySelectorAll('img[src="LOGO"]')) img.setAttribute('src', src)
  }, logo)
  await page.waitForLoadState('networkidle')
  await page.pdf({
    path: join(outDir, out),
    format: 'A4',
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate:
      '<div style="width:100%;font-size:8px;color:#9ca3af;text-align:center;font-family:Arial">Ametista Conversões · <span class="pageNumber"></span>/<span class="totalPages"></span></div>',
  })
  console.log('ok', join(outDir, out))
}
await browser.close()
