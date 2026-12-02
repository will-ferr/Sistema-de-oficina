import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { asPhone } from '@/test/phone'
import { adminUser, renderApp } from '@/test/render'
import { server } from '@/test/server'
import type { FinancialSummary, Transaction } from '@/types/finance'
import { Permissions } from '@/utils/permissions'
import { fillCashFlowDays } from './cashFlow'

const summary: FinancialSummary = {
  from: '2026-11-01',
  to: '2026-11-18',
  forecast: 1000,
  approved: 2000,
  receivableOpen: 3000,
  receivableOverdue: 500,
  payableOpen: 400,
  payableOverdue: 0,
  received: 5000,
  paid: 1500,
  operatingExpenses: 1000,
  partsCost: 800,
  estimatedProfit: 3200,
}

const account: Transaction = {
  id: 't1',
  type: 'Receivable',
  status: 'Open',
  isOverdue: true,
  description: 'OS-000042 (1/2)',
  categoryId: 'c',
  categoryName: 'Serviços',
  customerId: 'c1',
  customerName: 'Maria Oliveira',
  supplierId: null,
  supplierName: null,
  workOrderId: null,
  workOrderNumber: null,
  amount: 150,
  paidAmount: 0,
  remaining: 150,
  dueDate: '2026-11-01',
  installmentNumber: 1,
  installmentCount: 2,
}

function mockOverview() {
  server.use(
    http.get('/api/finance/summary', () => HttpResponse.json(summary)),
    http.get('/api/finance/cash-flow', () =>
      HttpResponse.json({ from: '2026-11-01', to: '2026-11-18', openingBalance: 0, closingBalance: 3500, days: [] }),
    ),
  )
}

describe('finance', () => {
  it('keeps forecast, approved and received values apart', async () => {
    mockOverview()
    renderApp('/financeiro', adminUser)

    expect(await screen.findByText('Previsto')).toBeInTheDocument()
    expect(screen.getByText('R$ 1.000,00')).toBeInTheDocument()
    expect(screen.getByText('R$ 2.000,00')).toBeInTheDocument()
    expect(screen.getByText('R$ 5.000,00')).toBeInTheDocument()
    expect(screen.getByText('R$ 3.200,00')).toBeInTheDocument()
  })

  it('registers a payment for an overdue account', async () => {
    let paid: { amount: number; method: string } | undefined
    mockOverview()
    server.use(
      http.get('/api/finance/transactions', () =>
        HttpResponse.json({ items: [account], page: 1, pageSize: 20, totalCount: 1, totalPages: 1 }),
      ),
      http.get('/api/finance/transactions/t1', () => HttpResponse.json({ transaction: account, cancelReason: null, payments: [] })),
      http.post('/api/finance/transactions/t1/payments', async ({ request }) => {
        paid = (await request.json()) as typeof paid
        return HttpResponse.json({
          transaction: { ...account, status: 'Paid', isOverdue: false, paidAmount: 150, remaining: 0 },
          cancelReason: null,
          payments: [],
        })
      }),
    )
    renderApp('/financeiro', adminUser)

    await userEvent.click(await screen.findByRole('tab', { name: 'A receber' }))
    expect(await screen.findByText('Vencida')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'OS-000042 (1/2)' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Receber' }))

    expect(await screen.findByText('Pagamento registrado.')).toBeInTheDocument()
    expect(paid).toMatchObject({ amount: 150, method: 'Pix' })
  })

  it('does not offer payment actions to read-only users', async () => {
    mockOverview()
    server.use(
      http.get('/api/finance/transactions', () =>
        HttpResponse.json({ items: [account], page: 1, pageSize: 20, totalCount: 1, totalPages: 1 }),
      ),
      http.get('/api/finance/transactions/t1', () => HttpResponse.json({ transaction: account, cancelReason: null, payments: [] })),
    )
    renderApp('/financeiro', { ...adminUser, permissions: [Permissions.financeView] })

    await userEvent.click(await screen.findByRole('tab', { name: 'A receber' }))
    await userEvent.click(await screen.findByRole('button', { name: 'OS-000042 (1/2)' }))

    expect(await screen.findByText('Nenhum pagamento registrado.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Receber' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Nova conta/ })).not.toBeInTheDocument()
  })
})

describe('cash flow chart data', () => {
  it('fills the days without movement so the time axis stays proportional', () => {
    const rows = fillCashFlowDays('2026-11-29', '2026-12-01', [{ date: '2026-11-30', inflow: 100, outflow: 40, net: 60, balance: 60 }])

    expect(rows).toEqual([
      { label: '29/11', inflow: 0, outflow: 0 },
      { label: '30/11', inflow: 100, outflow: 40 },
      { label: '01/12', inflow: 0, outflow: 0 },
    ])
  })
})

describe('finance on a phone', () => {
  it('shows accounts as cards that open the details', async () => {
    asPhone()
    mockOverview()
    server.use(
      http.get('/api/finance/transactions', () =>
        HttpResponse.json({ items: [account], page: 1, pageSize: 20, totalCount: 1, totalPages: 1 }),
      ),
      http.get('/api/finance/transactions/t1', () => HttpResponse.json({ transaction: account, cancelReason: null, payments: [] })),
    )
    renderApp('/financeiro?aba=receber', adminUser)

    const list = await screen.findByRole('list', { name: 'Contas a receber' })
    const card = within(list).getByRole('button', { name: /OS-000042 \(1\/2\)/ })
    expect(card).toHaveTextContent('Maria Oliveira')
    expect(card).toHaveTextContent('Vence em 01/11/2026')
    expect(card).toHaveTextContent('R$ 150,00')

    await userEvent.click(card)
    expect(await screen.findByText('Nenhum pagamento registrado.')).toBeInTheDocument()
  })
})
