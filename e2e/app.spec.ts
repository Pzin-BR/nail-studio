import { expect, test, type Page } from '@playwright/test'

// Requer projeto Supabase de TESTES com migrations aplicadas e uma profissional de teste (com ao menos 1 serviço ativo). Veja docs/ROTEIRO_PRODUCAO.md.
const EMAIL = process.env.E2E_EMAIL ?? '', PASSWORD = process.env.E2E_PASSWORD ?? ''
const run = Date.now(), errors: string[] = []
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
const hour = (n: number) => `${String(8 + (n % 10)).padStart(2, '0')}:00`

test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('dialog', (d) => d.accept())
})
test.afterEach(() => { expect(errors, 'erros de console/navegação').toEqual([]) })

async function login(page: Page) {
  await page.goto('/entrar')
  await page.getByPlaceholder('E-mail').fill(EMAIL); await page.getByPlaceholder(/Senha/).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click(); await expect(page).toHaveURL('/')
}
const go = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).click()

test('rota privada redireciona para o login e o login funciona', async ({ page }) => {
  test.skip(!EMAIL, 'defina E2E_EMAIL/E2E_PASSWORD')
  await page.goto('/agenda'); await expect(page).toHaveURL(/\/entrar/)
  await login(page)
})
test('recuperação de senha: pedido do link', async ({ page }) => {
  await page.goto('/entrar'); await page.getByRole('button', { name: 'Esqueci a senha' }).click()
  await page.getByPlaceholder('E-mail').fill(`e2e-${run}@example.test`); await page.getByRole('button', { name: 'Enviar link' }).click()
  await expect(page.getByRole('status')).toContainText('receberá o link')
})
test('redefinição de senha: link inválido é tratado', async ({ page }) => {
  await page.goto('/redefinir-senha'); await expect(page.getByText(/inválido ou expirou/)).toBeVisible()
})
test('serviços: cadastrar e editar', async ({ page }) => {
  test.skip(!EMAIL, 'defina E2E_EMAIL/E2E_PASSWORD'); await login(page)
  const name = `Serviço E2E ${run}`
  await page.getByRole('button', { name: 'Novo' }).click()
  await page.getByLabel('Nome').fill(name); await page.getByLabel('Preço (R$)').fill('100'); await page.getByRole('button', { name: 'Salvar' }).click()
  const row = page.getByRole('listitem').filter({ hasText: name }); await expect(row).toContainText('100,00')
  await row.getByRole('button', { name: 'Editar' }).click(); await page.getByLabel('Preço (R$)').fill('130'); await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(row).toContainText('130,00')
})
test('agenda: calendário mensal, criar, remarcar e cancelar', async ({ page }) => {
  test.skip(!EMAIL, 'defina E2E_EMAIL/E2E_PASSWORD'); await login(page)
  const client = `Cliente E2E ${run}`
  await go(page, 'Clientes'); await page.getByRole('button', { name: 'Nova cliente' }).click()
  await page.getByLabel('Nome completo').fill(client); await page.getByLabel('Telefone (com DDD)').fill(`53${String(run).slice(-9)}`); await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText(client)).toBeVisible()
  await go(page, 'Agenda'); await page.getByRole('button', { name: 'Mês' }).click()
  expect(await page.getByRole('button', { name: /atendimentos$/ }).count()).toBeGreaterThanOrEqual(28)
  await page.getByRole('button', { name: 'Semana' }).click(); await page.getByRole('button', { name: 'Agendar' }).first().click()
  const dlg = page.getByRole('dialog')
  await dlg.getByLabel('Cliente').selectOption({ label: client }); await dlg.getByLabel('Serviço').selectOption({ index: 1 })
  await dlg.getByLabel('Data').fill(today); await dlg.getByLabel('Horário').fill(hour(run))
  await dlg.getByRole('button', { name: 'Agendar' }).click(); await expect(page.getByText(client)).toBeVisible()
  await page.getByRole('button', { name: 'Editar / remarcar' }).first().click()
  await page.getByRole('dialog').getByLabel('Horário').fill(hour(run + 1)); await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByText(`${hour(run + 1)}–`).first()).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar' }).first().click(); await expect(page.getByText('Cancelado').first()).toBeVisible()
})
test('finanças: receita avulsa e despesa', async ({ page }) => {
  test.skip(!EMAIL, 'defina E2E_EMAIL/E2E_PASSWORD'); await login(page); await go(page, 'Finanças')
  await page.getByRole('button', { name: 'Receita' }).click()
  await page.getByLabel(/Descrição/).fill(`Venda E2E ${run}`); await page.getByLabel('Valor (R$)').fill('55'); await page.getByRole('button', { name: 'Salvar receita' }).click()
  await expect(page.getByText(`Venda E2E ${run}`)).toBeVisible()
  await page.getByRole('button', { name: 'Despesa' }).click()
  await page.getByLabel('Descrição').fill(`Despesa E2E ${run}`); await page.getByLabel('Valor (R$)').fill('20'); await page.getByRole('button', { name: 'Salvar despesa' }).click()
  await expect(page.getByText(`Despesa E2E ${run}`)).toBeVisible()
})
test('portfólio: upload de imagem', async ({ page }) => {
  test.skip(!EMAIL, 'defina E2E_EMAIL/E2E_PASSWORD'); await login(page); await go(page, 'Portfólio')
  const before = await page.getByRole('img').count()
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  await page.locator('input[type=file]').setInputFiles({ name: 'e2e.png', mimeType: 'image/png', buffer: png })
  await expect(page.getByRole('img')).toHaveCount(before + 1)
})
test('mobile: navegação inferior e sem rolagem horizontal', async ({ page }) => {
  test.skip(!EMAIL, 'defina E2E_EMAIL/E2E_PASSWORD'); await login(page)
  for (const n of ['Agenda', 'Clientes', 'Finanças', 'Horários', 'Portfólio', 'Ajustes']) {
    await go(page, n); expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `rolagem horizontal em ${n}`).toBe(true)
  }
})
