import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { adminUser, renderApp } from '@/test/render'
import { server } from '@/test/server'
import type { VehicleInput } from '@/types/registry'

const customer = {
  id: 'c1',
  type: 'Individual',
  name: 'Maria Oliveira',
  tradeName: null,
  document: '52998224725',
  phone: '11987654321',
  whatsApp: null,
  email: null,
  address: null,
  notes: null,
  createdAt: '2026-11-01T10:00:00Z',
  updatedAt: null,
  vehicles: [],
}

describe('vehicles', () => {
  it('adds a vehicle from the customer page with the customer pre-selected', async () => {
    let sent: VehicleInput | undefined
    server.use(
      http.get('/api/customers/c1', () => HttpResponse.json(customer)),
      http.post('/api/vehicles', async ({ request }) => {
        sent = (await request.json()) as VehicleInput
        return HttpResponse.json(
          { ...sent, id: 'v1', customerName: 'Maria Oliveira', customerPhone: '11987654321', createdAt: '2026-11-17T00:00:00Z' },
          { status: 201 },
        )
      }),
    )
    renderApp('/clientes/c1', adminUser)

    await userEvent.click(await screen.findByRole('button', { name: /Adicionar veículo/ }))
    expect(await screen.findByText('Maria Oliveira', { selector: 'span' })).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText(/Placa/), 'abc1234')
    await userEvent.type(screen.getByLabelText(/Marca/), 'Fiat')
    await userEvent.type(screen.getByLabelText(/Modelo/), 'Uno')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar veículo' }))

    expect(await screen.findByText('Veículo cadastrado.')).toBeInTheDocument()
    expect(sent).toMatchObject({ customerId: 'c1', plate: 'ABC-1234', brand: 'Fiat', fuel: 'Flex' })
  })

  it('rejects invalid plates and a model year two years ahead', async () => {
    server.use(http.get('/api/customers/c1', () => HttpResponse.json(customer)))
    renderApp('/clientes/c1', adminUser)

    await userEvent.click(await screen.findByRole('button', { name: /Adicionar veículo/ }))
    await userEvent.type(screen.getByLabelText(/Placa/), 'AB12')
    const modelYear = screen.getByLabelText(/Ano modelo/)
    await userEvent.clear(modelYear)
    await userEvent.type(modelYear, String(new Date().getFullYear() + 2))
    await userEvent.click(screen.getByRole('button', { name: 'Salvar veículo' }))

    expect(await screen.findByText('Placa inválida. Use ABC1234 ou ABC1D23.')).toBeInTheDocument()
    expect(screen.getByText('Deve ser o ano de fabricação ou o seguinte.')).toBeInTheDocument()
  })
})

describe('empty vehicle list', () => {
  it('tells "nothing registered" from "nothing found" and clears the search', async () => {
    const empty = { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 }
    server.use(http.get('/api/vehicles', () => HttpResponse.json(empty)))
    renderApp('/veiculos?busca=zzz', adminUser)

    expect(await screen.findByText('Nenhum veículo encontrado')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Limpar busca e filtros' }))

    expect(await screen.findByText('Nenhum veículo cadastrado')).toBeInTheDocument()
    expect(screen.getByRole('searchbox')).toHaveValue('')
  })
})
