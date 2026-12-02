import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { PurchaseOrderDetails } from '@/services/purchaseOrders'
import { adminUser, renderApp } from '@/test/render'
import { server } from '@/test/server'

const page = <T,>(items: T[]) => ({ items, page: 1, pageSize: 100, totalCount: items.length, totalPages: 1 })

describe('purchase orders', () => {
  it('fills the order with the low stock suggestion and creates it', async () => {
    let sent: { supplierId: string; items: { productId: string; quantity: number; unitCost: number }[] } | undefined
    server.use(
      http.get('/api/suppliers', () =>
        HttpResponse.json(
          page([
            { id: 's1', name: 'Distribuidora Sul', document: null, contactName: 'Carlos', phone: '1133334444', email: null, notes: null },
          ]),
        ),
      ),
      http.get('/api/products', () => HttpResponse.json(page([]))),
      http.get('/api/purchase-orders/suggestions', () =>
        HttpResponse.json([
          {
            productId: 'p1',
            sku: 'FIL-1',
            name: 'Filtro de óleo',
            unit: 'UN',
            quantityOnHand: 1,
            minimumStock: 3,
            suggestedQuantity: 5,
            unitCost: 20,
          },
        ]),
      ),
      http.post('/api/purchase-orders', async ({ request }) => {
        sent = (await request.json()) as typeof sent
        return HttpResponse.json({ id: 'po1' }, { status: 201 })
      }),
      http.get('/api/purchase-orders/po1', () =>
        HttpResponse.json({
          id: 'po1',
          number: 7,
          status: 'Draft',
          supplierId: 's1',
          supplierName: 'Distribuidora Sul',
          supplierContact: 'Carlos',
          supplierPhone: '1133334444',
          expectedAt: null,
          notes: null,
          total: 100,
          createdAt: '2026-11-19T12:00:00Z',
          sentAt: null,
          receivedAt: null,
          canceledAt: null,
          items: [
            {
              productId: 'p1',
              description: 'Filtro de óleo (FIL-1)',
              unit: 'UN',
              quantity: 5,
              unitCost: 20,
              total: 100,
              receivedQuantity: null,
            },
          ],
        } satisfies PurchaseOrderDetails),
      ),
    )
    renderApp('/compras/novo', adminUser)

    await screen.findByRole('option', { name: 'Distribuidora Sul' })
    await userEvent.selectOptions(screen.getByLabelText(/^Fornecedor/), 's1')
    await userEvent.click(screen.getByRole('button', { name: /Sugerir itens/ }))
    expect(await screen.findByText('Filtro de óleo (FIL-1)')).toBeInTheDocument()
    expect(screen.getByLabelText('Quantidade de Filtro de óleo (FIL-1)')).toHaveValue(5)

    await userEvent.click(screen.getByRole('button', { name: 'Criar pedido' }))

    expect(await screen.findByRole('heading', { name: 'PC-000007' })).toBeInTheDocument()
    expect(sent).toMatchObject({ supplierId: 's1', items: [{ productId: 'p1', quantity: 5, unitCost: 20 }] })
    const whatsapp = screen.getByRole('link', { name: /Enviar ao fornecedor/ })
    expect(decodeURIComponent(whatsapp.getAttribute('href')!)).toContain('- 5 UN Filtro de óleo (FIL-1)')
  })
})
