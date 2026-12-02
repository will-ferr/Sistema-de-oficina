import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { asPhone } from '@/test/phone'
import { adminUser, renderApp } from '@/test/render'
import { server } from '@/test/server'
import type { WorkOrderDetails, WorkOrderItem } from '@/types/workOrders'
import { Permissions } from '@/utils/permissions'

const part: WorkOrderItem = {
  id: 'i1',
  type: 'Product',
  serviceOfferingId: null,
  productId: 'p1',
  mechanicId: null,
  mechanicName: null,
  description: 'Pastilha de freio',
  quantity: 2,
  unit: 'JG',
  unitPrice: 150,
  discount: 0,
  total: 300,
  stockStatus: 'Pending',
  availableStock: 1,
}

const order: WorkOrderDetails = {
  id: 'o1',
  number: 42,
  status: 'AwaitingApproval',
  customerId: 'c1',
  customerName: 'Maria Oliveira',
  customerPhone: '11987654321',
  customerWhatsApp: null,
  vehicleId: 'v1',
  vehiclePlate: 'ABC1D23',
  vehicleBrand: 'Fiat',
  vehicleModel: 'Uno',
  vehicleModelYear: 2020,
  vehicleType: 'Car',
  entryMileage: 51000,
  reportedProblem: 'Barulho ao frear',
  diagnosis: null,
  expectedDeliveryAt: null,
  internalNotes: null,
  subtotal: 300,
  discount: 0,
  total: 300,
  approvedTotal: 0,
  createdAt: '2026-11-17T12:00:00Z',
  approvedAt: null,
  startedAt: null,
  completedAt: null,
  deliveredAt: null,
  canceledAt: null,
  cancelReason: null,
  invoicedAt: null,
  quoteExpiresAt: null,
  customerRespondedAt: null,
  customerRejectionReason: null,
  items: [part],
  history: [
    {
      id: 'h1',
      type: 'Created',
      description: 'Ordem de serviço aberta.',
      fromStatus: null,
      toStatus: null,
      userName: 'Ana Admin',
      createdAt: '2026-11-17T12:00:00Z',
    },
  ],
}

const mockOrder = (o: WorkOrderDetails) => server.use(http.get('/api/work-orders/o1', () => HttpResponse.json(o)))

describe('work order details', () => {
  it('shows totals, history and warns about insufficient stock', async () => {
    mockOrder(order)
    renderApp('/ordens-servico/o1', adminUser)

    expect(await screen.findByRole('heading', { name: 'OS-000042' })).toBeInTheDocument()
    expect(screen.getByText('Aguardando aprovação')).toBeInTheDocument()
    expect(screen.getByText('Estoque insuficiente (1)')).toBeInTheDocument()
    expect(screen.getByText(/Ana Admin ·/)).toBeInTheDocument()
  })

  it('approves and reflects the new status returned by the API', async () => {
    mockOrder(order)
    server.use(http.post('/api/work-orders/o1/approve', () => HttpResponse.json({ ...order, status: 'Approved' })))
    renderApp('/ordens-servico/o1', adminUser)

    await userEvent.click(await screen.findByRole('button', { name: 'Aprovar' }))

    expect(await screen.findByRole('button', { name: 'Iniciar execução' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aprovar' })).not.toBeInTheDocument()
  })

  it('offers each action only in the right status', async () => {
    mockOrder({ ...order, status: 'InProgress' })
    renderApp('/ordens-servico/o1', adminUser)

    expect(await screen.findByRole('button', { name: 'Concluir' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Aguardar peças' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Aplicar Pastilha de freio' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Entregar veículo' })).not.toBeInTheDocument()
  })

  it('locks a delivered order', async () => {
    mockOrder({ ...order, status: 'Delivered' })
    renderApp('/ordens-servico/o1', adminUser)

    expect(await screen.findByRole('heading', { name: 'OS-000042' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Adicionar item/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Editar Pastilha/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cancelar OS/ })).not.toBeInTheDocument()
  })

  it('shows mechanics only what they can do', async () => {
    mockOrder({ ...order, status: 'InProgress' })
    renderApp('/ordens-servico/o1', { ...adminUser, permissions: [Permissions.workOrdersView, Permissions.workOrdersExecute] })

    expect(await screen.findByRole('button', { name: 'Concluir' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Adicionar item/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cancelar OS/ })).not.toBeInTheDocument()
  })

  it('requires a reason to cancel', async () => {
    let reason: string | undefined
    mockOrder(order)
    server.use(
      http.post('/api/work-orders/o1/cancel', async ({ request }) => {
        reason = ((await request.json()) as { reason: string }).reason
        return HttpResponse.json({ ...order, status: 'Canceled', cancelReason: reason, canceledAt: '2026-11-17T13:00:00Z' })
      }),
    )
    renderApp('/ordens-servico/o1', adminUser)

    await userEvent.click(await screen.findByRole('button', { name: /Cancelar OS/ }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Cancelar OS' })
    expect(confirm).toBeDisabled()

    await userEvent.type(within(dialog).getByLabelText(/Motivo/), 'Cliente desistiu')
    await userEvent.click(confirm)

    expect(await screen.findByText(/Motivo: Cliente desistiu/)).toBeInTheDocument()
    expect(reason).toBe('Cliente desistiu')
  })

  it('shows the API error when completing without stock', async () => {
    mockOrder({ ...order, status: 'InProgress' })
    server.use(
      http.post('/api/work-orders/o1/complete', () =>
        HttpResponse.json(
          { detail: 'Estoque insuficiente de Pastilha de freio: disponível 1 JG, necessário 2 JG.', code: 'insufficient_stock' },
          { status: 422 },
        ),
      ),
    )
    renderApp('/ordens-servico/o1', adminUser)

    await userEvent.click(await screen.findByRole('button', { name: 'Concluir' }))

    expect(await screen.findByText(/disponível 1 JG, necessário 2 JG/)).toBeInTheDocument()
  })
})

describe('new work order', () => {
  it('requires customer, vehicle and problem', async () => {
    renderApp('/ordens-servico/nova', adminUser)

    await userEvent.click(await screen.findByRole('button', { name: 'Abrir ordem de serviço' }))

    expect(await screen.findByText('Selecione o cliente.')).toBeInTheDocument()
    expect(screen.getByText('Selecione o veículo.')).toBeInTheDocument()
    expect(screen.getByText('Descreva o problema relatado pelo cliente.')).toBeInTheDocument()
  })
})

describe('work order progress', () => {
  it('marks the current step and the finished ones', async () => {
    mockOrder({ ...order, status: 'InProgress' })
    renderApp('/ordens-servico/o1', adminUser)

    const steps = await screen.findByRole('navigation', { name: 'Etapas da ordem de serviço' })
    const current = within(steps).getByRole('listitem', { current: 'step' })
    expect(current).toHaveTextContent('Em execução')
    expect(within(steps).getByText('Aprovada')).toHaveTextContent('(concluída)')
    expect(within(steps).getByText('Entregue')).not.toHaveTextContent('(')
  })

  it('shows waiting for parts as a pause in the execution step', async () => {
    mockOrder({ ...order, status: 'WaitingParts' })
    renderApp('/ordens-servico/o1', adminUser)

    const steps = await screen.findByRole('navigation', { name: 'Etapas da ordem de serviço' })
    expect(within(steps).getByRole('listitem', { current: 'step' })).toHaveTextContent('Aguardando peças')
  })

  it('is not shown for a canceled order', async () => {
    mockOrder({ ...order, status: 'Canceled', canceledAt: '2026-11-18T12:00:00Z', cancelReason: 'Cliente desistiu' })
    renderApp('/ordens-servico/o1', adminUser)

    expect(await screen.findByText(/Cliente desistiu/)).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Etapas da ordem de serviço' })).not.toBeInTheDocument()
  })
})

describe('work order list on a phone', () => {
  it('shows each order as a card that opens the order', async () => {
    asPhone()
    server.use(
      http.get('/api/work-orders', () =>
        HttpResponse.json({
          items: [
            {
              id: 'o1',
              number: 42,
              status: 'InProgress',
              customerId: 'c1',
              customerName: 'Maria Oliveira',
              vehicleId: 'v1',
              vehiclePlate: 'ABC1D23',
              vehicleBrand: 'Fiat',
              vehicleModel: 'Uno',
              total: 300,
              createdAt: '2026-11-17T12:00:00Z',
              expectedDeliveryAt: null,
            },
          ],
          page: 1,
          pageSize: 20,
          totalCount: 1,
          totalPages: 1,
        }),
      ),
    )
    mockOrder(order)
    renderApp('/ordens-servico', adminUser)

    const list = await screen.findByRole('list', { name: 'Ordens de serviço' })
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    const card = within(list).getByRole('link', { name: /OS-000042/ })
    expect(card).toHaveTextContent('ABC1D23 · Fiat Uno')
    expect(card).toHaveTextContent('Maria Oliveira')

    await userEvent.click(card)
    expect(await screen.findByRole('heading', { name: 'OS-000042' })).toBeInTheDocument()
  })
})

describe('work order details on a phone', () => {
  it('keeps the main action in a bottom bar and the others in a menu', async () => {
    asPhone()
    mockOrder({ ...order, status: 'Approved' })
    let started = false
    server.use(
      http.post('/api/work-orders/o1/start', () => {
        started = true
        return HttpResponse.json({ ...order, status: 'InProgress' })
      }),
    )
    renderApp('/ordens-servico/o1', adminUser)

    const bar = await screen.findByRole('toolbar', { name: 'Ações da ordem de serviço' })
    expect(within(bar).queryByRole('button', { name: 'Cancelar OS' })).not.toBeInTheDocument()

    const items = screen.getByRole('list', { name: 'Itens da ordem de serviço' })
    expect(within(items).getByText('Pastilha de freio')).toBeInTheDocument()
    expect(within(items).getByText('2 JG × R$ 150,00')).toBeInTheDocument()

    await userEvent.click(within(bar).getByRole('button', { name: 'Mais ações' }))
    expect(await screen.findByRole('menuitem', { name: 'Cancelar OS' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Orçamento (PDF)' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')

    await userEvent.click(within(bar).getByRole('button', { name: 'Iniciar execução' }))
    await waitFor(() => expect(started).toBe(true))
    expect(await within(bar).findByRole('button', { name: 'Concluir' })).toBeInTheDocument()
  })
})

describe('work order list sorting', () => {
  it('sorts on the server by the clicked column and inverts on the second click', async () => {
    const sorts: (string | null)[] = []
    server.use(
      http.get('/api/work-orders', ({ request }) => {
        const params = new URL(request.url).searchParams
        if (params.get('pageSize') === '1') return undefined
        sorts.push(params.get('sort'))
        return HttpResponse.json({
          items: [
            {
              id: 'o1',
              number: 42,
              status: 'InProgress',
              customerId: 'c1',
              customerName: 'Maria Oliveira',
              vehicleId: 'v1',
              vehiclePlate: 'ABC1D23',
              vehicleBrand: 'Fiat',
              vehicleModel: 'Uno',
              total: 300,
              createdAt: '2026-11-17T12:00:00Z',
              expectedDeliveryAt: null,
            },
          ],
          page: 1,
          pageSize: 20,
          totalCount: 1,
          totalPages: 1,
        })
      }),
    )
    renderApp('/ordens-servico', adminUser)

    const number = await screen.findByRole('columnheader', { name: /Número/ })
    expect(number).toHaveAttribute('aria-sort', 'descending')

    await userEvent.click(screen.getByRole('button', { name: /Total/ }))
    await waitFor(() => expect(sorts.at(-1)).toBe('-total'))
    expect(screen.getByRole('columnheader', { name: /Total/ })).toHaveAttribute('aria-sort', 'descending')
    expect(screen.getByRole('columnheader', { name: /Número/ })).toHaveAttribute('aria-sort', 'none')

    await userEvent.click(screen.getByRole('button', { name: /Total/ }))
    await waitFor(() => expect(sorts.at(-1)).toBe('total'))
    expect(screen.getByRole('columnheader', { name: /Total/ })).toHaveAttribute('aria-sort', 'ascending')
  })
})
