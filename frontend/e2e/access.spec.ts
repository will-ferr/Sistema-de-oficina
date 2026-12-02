import { expect, test } from '@playwright/test'
import { createUser, login } from './helpers'

test('wrong password shows a clear message and keeps the user out', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel(/^E-mail/).fill('admin@oficina.local')
  await page.getByLabel(/^Senha/).fill('SenhaErrada1')
  await page.getByRole('button', { name: 'Entrar' }).click()

  await expect(page.getByRole('alert')).toHaveText('E-mail ou senha inválidos.')
  await expect(page).toHaveURL(/\/login$/)
})

test('the session survives a reload and ends on logout', async ({ page }) => {
  await login(page)
  await page.goto('/clientes')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Clientes' })).toBeVisible()

  await page.getByRole('button', { name: 'Menu do usuário' }).click()
  await page.getByRole('menuitem', { name: 'Sair' }).click()
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()

  await page.goto('/clientes')
  await expect(page).toHaveURL(/\/login$/)
})

test('a mechanic only sees what the role allows', async ({ page, request }) => {
  const mechanic = await createUser(request, 'Mechanic')
  await login(page, mechanic.email, mechanic.password)

  const menu = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(menu.getByRole('link', { name: 'Ordens de serviço' })).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Financeiro' })).toHaveCount(0)
  await expect(menu.getByRole('link', { name: 'Relatórios' })).toHaveCount(0)
  await expect(menu.getByRole('link', { name: 'Usuários' })).toHaveCount(0)

  await page.goto('/financeiro')
  await expect(page.getByText('Acesso negado')).toBeVisible()
})

test('the layout works on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page)

  await page.goto('/painel')
  await expect(page.getByText('OS abertas')).toBeVisible()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)

  await page.getByRole('button', { name: 'Abrir menu' }).click()
  await page.getByRole('link', { name: 'Clientes' }).click()
  await expect(page.getByRole('heading', { name: 'Clientes' })).toBeVisible()

  // Lists become cards on a phone, without sideways scrolling.
  await page.goto('/ordens-servico')
  await expect(page.getByRole('heading', { name: 'Ordens de serviço' })).toBeVisible()
  await expect(page.getByRole('table')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})
