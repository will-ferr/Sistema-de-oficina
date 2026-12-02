import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { adminUser, renderApp } from '@/test/render'
import { server } from '@/test/server'
import { Permissions } from '@/utils/permissions'

const page = <T,>(items: T[]) => ({ items, page: 1, pageSize: 5, totalCount: items.length, totalPages: 1 })
const none = page([])

let openedVehicle = false

function mockSearch() {
  openedVehicle = false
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
    http.get('/api/work-orders', () => HttpResponse.json(none)),
    http.get('/api/customers', () => HttpResponse.json(none)),
    http.get('/api/vehicles', ({ request }) =>
      new URL(request.url).searchParams.get('search') === 'abc1'
        ? HttpResponse.json(
            page([
              {
                id: 'v1',
                type: 'Car',
                brand: 'Fiat',
                model: 'Argo',
                modelYear: 2022,
                plate: 'ABC1D23',
                color: null,
                currentMileage: 1,
                customerId: 'c1',
                customerName: 'Maria',
              },
            ]),
          )
        : HttpResponse.json(none),
    ),
    http.get('/api/vehicles/v1', () => {
      openedVehicle = true
      return HttpResponse.json({ detail: 'x' }, { status: 404 })
    }),
  )
}

describe('global search (Ctrl+K)', () => {
  it('finds a vehicle by plate and opens it with the keyboard', async () => {
    mockSearch()
    renderApp('/painel', adminUser)
    await screen.findByText('OS abertas')

    await userEvent.keyboard('{Control>}k{/Control}')
    await userEvent.type(await screen.findByRole('combobox', { name: /Buscar placa/ }), 'abc1')

    expect(await screen.findByRole('option', { name: /ABC1D23 · Fiat Argo/ })).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Enter}')

    await waitFor(() => expect(openedVehicle).toBe(true))
    expect(screen.queryByRole('combobox', { name: /Buscar placa/ })).not.toBeInTheDocument()
  })

  it('lists only the pages and actions the user can access', async () => {
    mockSearch()
    renderApp('/painel', { ...adminUser, permissions: [Permissions.dashboardView, Permissions.workOrdersView] })
    await screen.findByText('OS abertas')

    await userEvent.click(screen.getByRole('button', { name: /Buscar placa, OS, cliente/ }))

    expect(await screen.findByRole('option', { name: /Ordens de serviço/ })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Financeiro/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Nova ordem de serviço/ })).not.toBeInTheDocument()
  })
})
