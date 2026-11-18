import { expect, type APIRequestContext, type Page } from '@playwright/test'

export const admin = {
  email: process.env.E2E_ADMIN_EMAIL ?? 'admin@oficina.local',
  password: process.env.E2E_ADMIN_PASSWORD ?? 'Admin@123456',
}

export async function login(page: Page, email = admin.email, password = admin.password) {
  await page.goto('/login')
  await page.getByLabel(/^E-mail/).fill(email)
  await page.getByLabel(/^Senha/).fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('button', { name: 'Menu do usuário' })).toBeVisible()
}

/** Creates a user through the API and returns the credentials. */
export async function createUser(request: APIRequestContext, role: string) {
  const session = await request.post('/api/auth/login', { data: admin })
  expect(session.ok()).toBeTruthy()
  const { accessToken } = await session.json()

  const email = `e2e-${role.toLowerCase()}-${Date.now()}@teste.local`
  const password = 'Senha@12345'
  const created = await request.post('/api/users', {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: { name: `E2E ${role}`, email, password, roles: [role] },
  })
  expect(created.ok()).toBeTruthy()
  return { email, password }
}

export function randomCpf() {
  const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10))
  const check = (weight: number) => {
    const rest = digits.reduce((sum, d, i) => sum + d * (weight - i), 0) % 11
    return rest < 2 ? 0 : 11 - rest
  }
  digits.push(check(10))
  digits.push(check(11))
  return digits.join('')
}

/** Random Mercosul plate (ABC1D23). */
export function randomPlate() {
  const letter = () => String.fromCharCode(65 + Math.floor(Math.random() * 26))
  const digit = () => Math.floor(Math.random() * 10)
  return `${letter()}${letter()}${letter()}${digit()}${letter()}${digit()}${digit()}`
}
