import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { adminUser, renderApp } from '@/test/render'
import { server } from '@/test/server'
import type { Product } from '@/types/inventory'
import { Permissions } from '@/utils/permissions'

const page = <T,>(items: T[]) => ({ items, page: 1, pageSize: 20, totalCount: items.length, totalPages: 1 })

const product: Product = {
  id: 'p1',
  sku: 'FIL-001',
  name: 'Filtro de óleo',
  description: null,
  categoryId: 'cat',
  categoryName: 'Filtros',
  brand: 'Tecfil',
  supplierId: null,
  supplierName: null,
  unit: 'UN',
  quantityOnHand: 1,
  minimumStock: 2,
  costPrice: 20,
  salePrice: 45,
  isActive: true,
  isLowStock: true,
}

function mockDetails() {
  server.use(
    http.get('/api/products/p1', () => HttpResponse.json(product)),
    http.get('/api/stock/movements', () => HttpResponse.json(page([]))),
  )
}

describe('stock', () => {
  it('warns about low stock and marks the product', async () => {
    server.use(
      http.get('/api/categories', () => HttpResponse.json([])),
      http.get('/api/products', () => HttpResponse.json(page([product]))),
    )
    renderApp('/estoque', adminUser)

    expect(await screen.findByText('Filtro de óleo')).toBeInTheDocument()
    expect(screen.getByText('Estoque baixo', { selector: 'span' })).toBeInTheDocument()
    expect(await screen.findByText(/1 produto está no estoque mínimo/)).toBeInTheDocument()
  })

  it('shows the insufficient stock message returned by the API', async () => {
    mockDetails()
    server.use(
      http.post('/api/products/p1/stock/exit', () =>
        HttpResponse.json(
          { detail: 'Estoque insuficiente de Filtro de óleo: disponível 1 UN, necessário 5 UN.', code: 'insufficient_stock' },
          { status: 422 },
        ),
      ),
    )
    renderApp('/estoque/p1', adminUser)

    await userEvent.click(await screen.findByRole('button', { name: 'Saída' }))
    const quantity = await screen.findByLabelText(/Quantidade/)
    await userEvent.clear(quantity)
    await userEvent.type(quantity, '5')
    await userEvent.type(screen.getByLabelText(/Motivo/), 'Perda')
    await userEvent.click(screen.getByRole('button', { name: 'Registrar' }))

    expect(await screen.findByText(/Estoque insuficiente de Filtro de óleo/)).toBeInTheDocument()
  })

  it('requires a reason for manual exits', async () => {
    mockDetails()
    renderApp('/estoque/p1', adminUser)

    await userEvent.click(await screen.findByRole('button', { name: 'Saída' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar' }))

    expect(await screen.findByText('Informe o motivo.')).toBeInTheDocument()
  })

  it('hides stock actions from users who can only view', async () => {
    mockDetails()
    renderApp('/estoque/p1', { ...adminUser, permissions: [Permissions.stockView] })

    expect(await screen.findByRole('heading', { name: 'Filtro de óleo' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Entrada' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ajustar' })).not.toBeInTheDocument()
  })
})
