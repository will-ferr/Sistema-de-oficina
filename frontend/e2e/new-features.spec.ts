import { expect, test, type Page } from '@playwright/test'
import { login, randomCpf, randomPlate } from './helpers'

/** A real 1x1 PNG. */
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

async function customerWithVehicle(page: Page, name: string) {
  const plate = randomPlate()
  await page.goto('/clientes/novo')
  await page.getByLabel(/^CPF/).fill(randomCpf())
  await page.getByLabel(/^Nome completo/).fill(name)
  await page.getByLabel(/^Telefone/).fill('11987654321')
  await page.getByRole('button', { name: 'Salvar cliente' }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
  await page.getByRole('button', { name: 'Adicionar veículo' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/^Placa/).fill(plate)
  await dialog.getByLabel(/^Marca/).fill('Honda')
  await dialog.getByLabel(/^Modelo/).fill('Civic')
  await dialog.getByRole('button', { name: 'Salvar veículo' }).click()
  await expect(page.getByRole('link', { name: /Honda Civic/ })).toBeVisible()
  return plate
}

test('booking, check-in, entry photos and customer approval by link', async ({ page, browser }) => {
  const customer = `Agenda E2E ${Date.now()}`
  await login(page)
  const plate = await customerWithVehicle(page, customer)

  await test.step('book a time and check the vehicle in', async () => {
    await page.goto('/agenda')
    await page.getByRole('button', { name: 'Agendar', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.locator('#apptCustomer').fill(customer)
    await page.getByRole('option', { name: new RegExp(customer) }).click()
    await expect(dialog.getByLabel(/^Veículo/).locator('option')).toHaveCount(2)
    await dialog.getByLabel(/^Veículo/).selectOption({ index: 1 })
    await dialog.getByLabel(/^Horário/).fill('23:00')
    await dialog.getByLabel(/^Serviço/).fill('Barulho na suspensão')
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(dialog).toBeHidden()

    await page.getByRole('button', { name: new RegExp(`23:00 ${plate}`) }).click()
    await page.getByRole('button', { name: /Chegou: abrir OS/ }).click()
    await page.getByLabel(/Quilometragem de entrada/).fill('1000')
    await page.getByRole('button', { name: 'Abrir ordem de serviço' }).click()
    await expect(page.getByRole('heading', { name: /^OS-\d{6}$/ })).toBeVisible()
    await expect(page.getByText('Barulho na suspensão')).toBeVisible()
  })

  await test.step('record the entry checklist and a photo', async () => {
    await page.getByRole('button', { name: /Checklist/ }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Nível de combustível').selectOption('Half')
    await dialog.getByRole('checkbox', { name: 'Estepe' }).check()
    await dialog.getByRole('button', { name: 'Salvar checklist' }).click()
    await expect(page.getByText(/Vistoria por/)).toBeVisible()

    await page.getByLabel('Enviar fotos do veículo').setInputFiles({ name: 'porta.png', mimeType: 'image/png', buffer: png })
    await expect(page.getByRole('img', { name: 'Foto do veículo' })).toBeVisible()
  })

  let quoteUrl = ''
  await test.step('send the quote link', async () => {
    await page.getByRole('button', { name: 'Adicionar item' }).click()
    const item = page.getByRole('dialog')
    await item.getByLabel(/^Tipo/).selectOption('Labor')
    await item.getByLabel(/^Descrição/).fill('Revisão da suspensão')
    await item.getByLabel(/^Valor unitário/).fill('350')
    await item.getByRole('button', { name: 'Adicionar', exact: true }).click()
    await expect(item).toBeHidden()

    await page.getByRole('button', { name: 'Enviar para aprovação' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Gerar link' }).click()
    quoteUrl = await dialog.getByLabel('Link do orçamento').inputValue()
    expect(quoteUrl).toMatch(/\/orcamento\/[\w-]{40,}$/)
    await expect(dialog.getByRole('link', { name: /Enviar pelo WhatsApp/ })).toHaveAttribute('href', /wa\.me\/5511987654321/)
    await dialog.getByRole('button', { name: 'Fechar' }).click()
  })

  await test.step('the customer approves on the phone, without login', async () => {
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR' })
    const customerPage = await phone.newPage()
    await customerPage.goto(quoteUrl)
    await expect(customerPage.getByRole('heading', { name: /^Olá, Agenda!/ })).toBeVisible()
    await expect(customerPage.getByText('R$ 350,00').first()).toBeVisible()
    await customerPage.getByRole('button', { name: /Aprovar orçamento/ }).click()
    await expect(customerPage.getByText('Orçamento aprovado')).toBeVisible()
    await phone.close()

    await page.reload()
    await expect(page.locator('header').getByText('Aprovada', { exact: true })).toBeVisible()
    await expect(page.getByText(/Cliente \(link de aprovação\)/).first()).toBeVisible()
  })
})
