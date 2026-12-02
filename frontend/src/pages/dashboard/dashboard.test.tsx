import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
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
