import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { Inspection } from '@/services/intake'
import { adminUser, renderApp } from '@/test/render'
import { server } from '@/test/server'
import type { WorkOrderDetails } from '@/types/workOrders'

const order: WorkOrderDetails = {
  id: 'o1',
  number: 42,
  status: 'InProgress',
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
  subtotal: 0,
  discount: 0,
  total: 0,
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
  items: [],
  history: [],
}

const empty: Inspection = {
  fuelLevel: null,
  presentItems: [],
  damages: null,
  belongings: null,
  inspectedBy: null,
  updatedAt: null,
  checklistItems: ['Estepe', 'Macaco', 'Triângulo'],
}

function mock(o: WorkOrderDetails = order) {
  server.use(
    http.get('/api/work-orders/o1', () => HttpResponse.json(o)),
    http.get('/api/work-orders/o1/inspection', () => HttpResponse.json(empty)),
    http.get('/api/work-orders/o1/photos', () => HttpResponse.json([])),
  )
}

describe('vehicle intake', () => {
  it('saves the entry checklist', async () => {
    let sent: { fuelLevel: string; presentItems: string[]; damages: string } | undefined
    mock()
    server.use(
      http.put('/api/work-orders/o1/inspection', async ({ request }) => {
        sent = (await request.json()) as typeof sent
        return HttpResponse.json({ ...empty, ...sent, inspectedBy: 'Ana Admin', updatedAt: '2026-11-19T12:00:00Z' })
      }),
    )
    renderApp('/ordens-servico/o1', adminUser)

    expect(await screen.findByText('Checklist de entrada ainda não preenchido.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Checklist/ }))
    await userEvent.selectOptions(screen.getByLabelText('Nível de combustível'), 'Half')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Estepe' }))
    await userEvent.type(screen.getByLabelText(/Avarias/), 'Risco na porta')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar checklist' }))

    expect(await screen.findByText('Vistoria por Ana Admin', { exact: false })).toBeInTheDocument()
    expect(sent).toMatchObject({ fuelLevel: 'Half', presentItems: ['Estepe'], damages: 'Risco na porta' })
  })

  it('does not allow changes after delivery', async () => {
    mock({ ...order, status: 'Delivered' })
    renderApp('/ordens-servico/o1', adminUser)

    expect(await screen.findByText('Entrada do veículo')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Checklist/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Fotos/ })).not.toBeInTheDocument()
  })
})
