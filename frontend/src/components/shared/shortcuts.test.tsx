import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { adminUser, renderApp } from '@/test/render'
import { server } from '@/test/server'
import { Permissions } from '@/utils/permissions'

const empty = { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 }

function mockPages() {
  server.use(
    http.get('/api/dashboard', () =>
      HttpResponse.json({
        servicesPerformed: 0,
        vehiclesRegistered: 0,
        openOrders: 0,
        inProgressOrders: 0,
        completedOrders: 0,
        lowStockProducts: 0,
        monthRevenue: null,
        monthlyResults: null,
        topServices: [],
        recentActivity: [],
      }),
    ),
    http.get('/api/customers', () => HttpResponse.json(empty)),
  )
}

describe('keyboard shortcuts', () => {
  it('goes to a page with G and a letter, and opens the page\'s "new" action with N', async () => {
    mockPages()
    renderApp('/painel', adminUser)
    await screen.findByText('OS abertas')

    await userEvent.keyboard('gc')
    expect(await screen.findByRole('heading', { name: 'Clientes' })).toBeInTheDocument()

    await userEvent.keyboard('n')
    expect(await screen.findByRole('heading', { name: 'Novo cliente' })).toBeInTheDocument()
  })

  it('jumps to the list search with "/" and does not react while typing', async () => {
    mockPages()
    renderApp('/clientes', adminUser)
    const search = await screen.findByRole('searchbox')

    await userEvent.keyboard('/')
    expect(search).toHaveFocus()

    await userEvent.keyboard('gn')
    expect(search).toHaveValue('gn')
    expect(screen.getByRole('heading', { name: 'Clientes' })).toBeInTheDocument()
  })

  it('lists the shortcuts with "?", only with pages the user can open', async () => {
    mockPages()
    renderApp('/painel', { ...adminUser, permissions: [Permissions.dashboardView, Permissions.customersView] })
    await screen.findByText('OS abertas')

    await userEvent.keyboard('?')

    const dialog = await screen.findByRole('dialog', { name: 'Atalhos de teclado' })
    expect(within(dialog).getByText('Clientes')).toBeInTheDocument()
    expect(within(dialog).queryByText('Financeiro')).not.toBeInTheDocument()
  })
})
