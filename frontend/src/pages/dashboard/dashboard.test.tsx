import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import type { Dashboard, ReportTable } from '@/services/reports'
import { adminUser, renderApp } from '@/test/render'
import { server } from '@/test/server'
import { Permissions } from '@/utils/permissions'

const dashboard: Dashboard = {
  servicesPerformed: 37,
  vehiclesRegistered: 12,
  openOrders: 4,
  inProgressOrders: 3,
  completedOrders: 20,
  lowStockProducts: 2,
  monthRevenue: 15400,
  monthlyResults: [{ month: '2026-11', revenue: 15400, expenses: 6200 }],
  topServices: [{ name: 'Troca de óleo', quantity: 15 }],
  recentActivity: [
    {
      workOrderId: 'o1',
      workOrderNumber: 42,
      description: 'Ordem de serviço aberta.',
      userName: 'Ana Admin',
      createdAt: '2026-11-17T12:00:00Z',
    },
  ],
}

const report: ReportTable = {
  title: 'Faturamento por período',
  from: '2026-11-01',
  to: '2026-11-18',
  columns: [
    { label: 'Mês', type: 'Text' },
    { label: 'Recebimentos', type: 'Number' },
    { label: 'Valor recebido', type: 'Money' },
  ],
  rows: [['11/2026', 8, 15400]],
}

describe('dashboard', () => {
  it('shows the indicators, the low stock alert and the recent activity', async () => {
    server.use(http.get('/api/dashboard', () => HttpResponse.json(dashboard)))
    renderApp('/painel', adminUser)

    expect(await screen.findByText('R$ 15.400,00')).toBeInTheDocument()
    expect(screen.getByText('37')).toBeInTheDocument()
    expect(screen.getByText('2 produtos com estoque baixo')).toBeInTheDocument()
    expect(screen.getByText('OS-000042')).toBeInTheDocument()
  })

  it('offers the charts as a table', async () => {
    server.use(http.get('/api/dashboard', () => HttpResponse.json(dashboard)))
    renderApp('/painel', adminUser)

    const [toggle] = await screen.findAllByRole('button', { name: 'Ver tabela' })
    await userEvent.click(toggle)

    expect(await screen.findByRole('columnheader', { name: 'Receitas' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'nov/26' })).toBeInTheDocument()
  })

  it('hides financial data from users without permission', async () => {
    server.use(http.get('/api/dashboard', () => HttpResponse.json({ ...dashboard, monthRevenue: null, monthlyResults: null })))
    renderApp('/painel', { ...adminUser, permissions: [Permissions.dashboardView] })

    expect(await screen.findByText('OS abertas')).toBeInTheDocument()
    expect(screen.queryByText('Faturamento do mês')).not.toBeInTheDocument()
    expect(screen.queryByText('Faturamento e despesas')).not.toBeInTheDocument()
  })
})

describe('reports', () => {
  it('formats the report and asks for the selected report', async () => {
    const requested: string[] = []
    server.use(
      http.get('/api/reports/:kind', ({ params }) => {
        requested.push(String(params.kind))
        return HttpResponse.json(report)
      }),
    )
    renderApp('/relatorios', adminUser)

    expect(await screen.findByText('R$ 15.400,00')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Relatório'), 'mechanics')

    await screen.findByText('R$ 15.400,00')
    expect(requested).toContain('mechanics')
  })

  it('disables exports when there is no data', async () => {
    server.use(http.get('/api/reports/:kind', () => HttpResponse.json({ ...report, rows: [] })))
    renderApp('/relatorios', adminUser)

    expect(await screen.findByText('Sem dados no período')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Exportar PDF/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Exportar Excel/ })).toBeDisabled()
  })
})

describe('first steps guide', () => {
  afterEach(() => localStorage.clear())

  /** A new workshop: nothing registered except what `existing` lists. */
  function newWorkshop(existing: string[] = []) {
    const count = (path: string) =>
      http.get(path, ({ request }) =>
        new URL(request.url).searchParams.get('pageSize') === '1'
          ? HttpResponse.json({ items: [], page: 1, pageSize: 1, totalCount: existing.includes(path) ? 3 : 0, totalPages: 1 })
          : undefined,
      )
    server.use(
      http.get('/api/dashboard', () => HttpResponse.json({ ...dashboard, recentActivity: [], topServices: [] })),
      ...['/api/services', '/api/employees', '/api/products', '/api/vehicles', '/api/work-orders'].map(count),
    )
  }

  it('shows what is left to set up, in order, with the next step highlighted', async () => {
    newWorkshop(['/api/services'])
    renderApp('/painel', adminUser)

    const guide = (await screen.findByText('Primeiros passos')).closest('[data-slot="card"]') as HTMLElement
    expect(within(guide).getByText('1 de 5 concluídos. Deixe a oficina pronta para o dia a dia.')).toBeInTheDocument()
    expect(within(guide).getByText(/Monte o catálogo de serviços/)).toHaveTextContent('(concluído)')
    expect(within(guide).queryByRole('link', { name: /Cadastrar serviços/ })).not.toBeInTheDocument()
    expect(within(guide).getByRole('link', { name: /Cadastrar funcionários/ })).toHaveAttribute('href', '/funcionarios')
    expect(within(guide).getByRole('link', { name: /Nova OS/ })).toHaveAttribute('href', '/ordens-servico/nova')
  })

  it('is not shown once the workshop is set up', async () => {
    server.use(http.get('/api/dashboard', () => HttpResponse.json(dashboard)))
    renderApp('/painel', adminUser)

    expect(await screen.findByText('OS abertas')).toBeInTheDocument()
    expect(screen.queryByText('Primeiros passos')).not.toBeInTheDocument()
  })

  it('can be hidden and stays hidden', async () => {
    newWorkshop()
    const first = renderApp('/painel', adminUser)
    await userEvent.click(await screen.findByRole('button', { name: 'Ocultar primeiros passos' }))
    await waitFor(() => expect(screen.queryByText('Primeiros passos')).not.toBeInTheDocument())
    first.unmount()

    newWorkshop()
    renderApp('/painel', adminUser)
    expect(await screen.findByText('OS abertas')).toBeInTheDocument()
    expect(screen.queryByText('Primeiros passos')).not.toBeInTheDocument()
  })

  it('only lists the steps the user can do', async () => {
    newWorkshop()
    renderApp('/painel', {
      ...adminUser,
      permissions: [Permissions.dashboardView, Permissions.customersManage, Permissions.workOrdersManage, Permissions.workOrdersView],
    })

    expect(await screen.findByText(/0 de 2 concluídos/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Novo cliente/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Cadastrar serviços/ })).not.toBeInTheDocument()
  })
})
