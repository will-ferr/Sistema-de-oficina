import { screen } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { PublicQuote } from '@/services/quotes'
import { renderApp } from '@/test/render'
import { server } from '@/test/server'

const quote: PublicQuote = {
  workshopName: 'Oficina do João',
  workshopPhone: null,
  number: 42,
  customerFirstName: 'Joana',
  vehicle: 'Fiat Argo 2022',
  plate: 'ABC1D23',
  reportedProblem: 'Ruído',
  diagnosis: null,
  items: [{ description: 'Regulagem', quantity: 1, unitPrice: 300, discount: 0, total: 300 }],
  subtotal: 300,
  discount: 0,
  total: 300,
  expiresAt: '2026-11-26T12:00:00Z',
  state: 'Pending',
}

describe('customer quote page with a slow session check', () => {
  // Regression: when the visitor has no session, ending the (failed) session restore used to wipe the
  // query cache while the quote request was still in flight, leaving the page stuck on "Carregando".
  it('still shows the quote when the anonymous session check finishes after the quote request started', async () => {
    renderApp('/orcamento/tok123', null)
    server.use(
      http.get('/api/public/quotes/tok123', async () => {
        await delay(300)
        return HttpResponse.json(quote)
      }),
      http.post('/api/auth/refresh', async () => {
        await delay(100)
        return HttpResponse.json({ detail: 'Sessão expirada.' }, { status: 401 })
      }),
    )

    expect(await screen.findByRole('heading', { name: 'Olá, Joana!' })).toBeInTheDocument()
  })
})
