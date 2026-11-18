import { expect, test } from '@playwright/test'
import { login, randomCpf, randomPlate } from './helpers'

test('from the customer registration to delivery, billing and reports', async ({ page }) => {
  const stamp = Date.now()
  const customerName = `Cliente E2E ${stamp}`
  const productName = `Pastilha E2E ${stamp}`
  const browserErrors: string[] = []
  page.on('pageerror', (error) => browserErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) browserErrors.push(message.text())
  })

  await login(page)

  await test.step('register the customer', async () => {
    await page.goto('/clientes/novo')
    await page.getByLabel(/^CPF/).fill(randomCpf())
    await page.getByLabel(/^Nome completo/).fill(customerName)
    await page.getByLabel(/^Telefone/).fill('11987654321')
    await page.getByRole('button', { name: 'Salvar cliente' }).click()
    await expect(page.getByRole('heading', { name: customerName })).toBeVisible()
  })

  await test.step('register the vehicle', async () => {
    await page.getByRole('button', { name: 'Adicionar veículo' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Placa/).fill(randomPlate())
    await dialog.getByLabel(/^Marca/).fill('Fiat')
    await dialog.getByLabel(/^Modelo/).fill('Argo')
    await dialog.getByRole('button', { name: 'Salvar veículo' }).click()
    await expect(page.getByRole('link', { name: /Fiat Argo/ })).toBeVisible()
  })

  await test.step('register the part with initial stock', async () => {
    await page.goto('/estoque')
    await page.getByRole('button', { name: 'Novo produto' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Código\/SKU/).fill(`E2E-${stamp}`)
    await dialog.getByLabel(/^Nome/).fill(productName)
    await expect(dialog.getByLabel(/^Categoria/).locator('option')).not.toHaveCount(1)
    await dialog.getByLabel(/^Categoria/).selectOption({ index: 1 })
    await dialog.getByLabel(/^Preço de custo/).fill('80')
    await dialog.getByLabel(/^Preço de venda/).fill('150')
    await dialog.getByLabel(/^Quantidade inicial/).fill('5')
    await dialog.getByRole('button', { name: 'Salvar produto' }).click()
    await expect(dialog).toBeHidden()
  })

  await test.step('open the work order', async () => {
    await page.goto('/ordens-servico/nova')
    await page.locator('#customer').fill(customerName)
    await page.getByRole('option', { name: new RegExp(customerName) }).click()
    await expect(page.getByLabel(/^Veículo/).locator('option')).toHaveCount(2)
    await page.getByLabel(/^Veículo/).selectOption({ index: 1 })
    await page.getByLabel(/^Problema relatado/).fill('Barulho ao frear')
    await page.getByRole('button', { name: 'Abrir ordem de serviço' }).click()
    await expect(page.getByRole('heading', { name: /^OS-\d{6}$/ })).toBeVisible()
  })

  await test.step('add the part and labor', async () => {
    await page.getByRole('button', { name: 'Adicionar item' }).click()
    let dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Tipo/).selectOption('Product')
    const option = dialog.locator('#catalogId option', { hasText: productName })
    await expect(option).toHaveCount(1)
    await dialog.locator('#catalogId').selectOption((await option.getAttribute('value'))!)
    await dialog.getByLabel(/^Quantidade/).fill('2')
    await dialog.getByRole('button', { name: 'Adicionar', exact: true }).click()
    await expect(dialog).toBeHidden()

    await page.getByRole('button', { name: 'Adicionar item' }).click()
    dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Tipo/).selectOption('Labor')
    await dialog.getByLabel(/^Descrição/).fill('Troca das pastilhas')
    await dialog.getByLabel(/^Valor unitário/).fill('200')
    await dialog.getByRole('button', { name: 'Adicionar', exact: true }).click()
    await expect(dialog).toBeHidden()

    // 2 x 150 + 200, calculated by the backend
    await expect(page.getByRole('row', { name: /^Total/ })).toContainText('R$ 500,00')
  })

  await test.step('run the order through its statuses', async () => {
    await page.getByRole('button', { name: 'Aprovar' }).click()
    await page.getByRole('button', { name: 'Iniciar execução' }).click()
    await page.getByRole('button', { name: 'Concluir' }).click()
    await expect(page.getByRole('button', { name: 'Entregar veículo' })).toBeVisible()
  })

  await test.step('invoice and deliver', async () => {
    await page.getByRole('button', { name: 'Faturar' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Parcelas/).fill('2')
    await dialog.getByRole('button', { name: 'Faturar' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('Recebido:')).toContainText('R$ 250,00')

    await page.getByRole('button', { name: 'Entregar veículo' }).click()
    await expect(page.locator('header').getByText('Entregue', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Adicionar item' })).toBeHidden()
  })

  await test.step('the part left the stock exactly once', async () => {
    await page.goto('/estoque')
    await page.getByRole('searchbox').fill(productName)
    await expect(page.getByRole('row', { name: new RegExp(productName) })).toContainText('3 UN')
  })

  await test.step('reports export to PDF and Excel', async () => {
    await page.goto('/relatorios')
    await page.getByLabel(/^Relatório/).selectOption('top-parts')
    await expect(page.getByRole('row', { name: new RegExp(productName) })).toBeVisible()

    const pdf = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Exportar PDF' }).click()
    expect((await pdf).suggestedFilename()).toMatch(/\.pdf$/)

    const excel = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Exportar Excel' }).click()
    expect((await excel).suggestedFilename()).toMatch(/\.xlsx$/)
  })

  await test.step('the dashboard reflects the work', async () => {
    await page.goto('/painel')
    await expect(page.getByText('Faturamento do mês')).toBeVisible()
    await expect(page.getByText('Movimentações recentes')).toBeVisible()
  })

  expect(browserErrors).toEqual([])
})
