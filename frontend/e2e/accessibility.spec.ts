import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { login } from './helpers'

// Main screens, checked against WCAG 2.1 AA (contrast, names, structure) in both themes.
const pages = [
  '/painel',
  '/agenda',
  '/ordens-servico',
  '/revisoes',
  '/clientes',
  '/clientes/novo',
  '/veiculos',
  '/servicos',
  '/funcionarios',
  '/fornecedores',
  '/estoque',
  '/compras',
  '/financeiro',
  '/financeiro?aba=receber',
  '/relatorios',
  '/usuarios',
]

async function violations(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  // Readable on failure: rule, element and why.
  return result.violations.flatMap((v) =>
    v.nodes.map(
      (n) =>
        `${page.url().replace(/^https?:\/\/[^/]+/, '')} · ${v.id} · ${n.target.join(' ')} · ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`,
    ),
  )
}

for (const theme of ['light', 'dark'] as const) {
  test(`main screens meet WCAG AA in the ${theme} theme`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.goto('/login')
    await page.evaluate((t) => localStorage.setItem('oficina-theme', t), theme)
    await page.goto('/login')
    const found = await violations(page)

    await login(page)
    for (const path of pages) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      found.push(...(await violations(page)))
    }

    expect(found).toEqual([])
  })
}
