import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { PublicQuote } from '@/services/quotes'
import { renderApp } from '@/test/render'
import { server } from '@/test/server'

const quote: PublicQuote = {
  workshopName: 'Oficina do João',
  workshopPhone: '1133334444',
  number: 42,
  customerFirstName: 'Joana',
  vehicle: 'Fiat Argo 2022',
  plate: 'ABC1D23',
  reportedProblem: 'Ruído no motor',
  diagnosis: null,
  items: [{ description: 'Regulagem', quantity: 1, unitPrice: 300, discount: 0, total: 300 }],
  subtotal: 300,
  discount: 0,
  total: 300,
  expiresAt: '2026-11-26T12:00:00Z',
  state: 'Pending',
}

describe('customer quote page', () => {
  it('opens without login and lets the customer approve', async () => {
    server.use(
      http.get('/api/public/quotes/tok123', () => HttpResponse.json(quote)),
      http.post('/api/public/quotes/tok123/approve', () => HttpResponse.json({ ...quote, state: 'Approved' })),
    )
    renderApp('/orcamento/tok123', null)

    expect(await screen.findByRole('heading', { name: 'Olá, Joana!' })).toBeInTheDocument()
    expect(screen.getAllByText('R$ 300,00').length).toBeGreaterThan(0)

    await userEvent.click(screen.getByRole('button', { name: /Aprovar orçamento/ }))

    expect(await screen.findByText('Orçamento aprovado')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Aprovar orçamento/ })).not.toBeInTheDocument()
  })

  it('requires a reason to reject', async () => {
    let reason: string | undefined
    server.use(
      http.get('/api/public/quotes/tok123', () => HttpResponse.json(quote)),
      http.post('/api/public/quotes/tok123/reject', async ({ request }) => {
        reason = ((await request.json()) as { reason: string }).reason
        return HttpResponse.json({ ...quote, state: 'Rejected' })
      }),
    )
    renderApp('/orcamento/tok123', null)

    await userEvent.click(await screen.findByRole('button', { name: /Recusar/ }))
    const confirm = screen.getByRole('button', { name: 'Confirmar recusa' })
    expect(confirm).toBeDisabled()

    await userEvent.type(screen.getByLabelText(/motivo/), 'Vou fazer depois')
    await userEvent.click(confirm)

    expect(await screen.findByText('Orçamento recusado')).toBeInTheDocument()
    expect(reason).toBe('Vou fazer depois')
  })

  it('explains when the quote changed after it was sent', async () => {
    server.use(http.get('/api/public/quotes/tok123', () => HttpResponse.json({ ...quote, state: 'Changed' })))
    renderApp('/orcamento/tok123', null)

    expect(await screen.findByText('Orçamento atualizado')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Aprovar orçamento/ })).not.toBeInTheDocument()
  })

  it('handles unknown links', async () => {
    server.use(http.get('/api/public/quotes/nada', () => HttpResponse.json({ detail: 'Orçamento não encontrado(a).' }, { status: 404 })))
    renderApp('/orcamento/nada', null)

    expect(await screen.findByText('Orçamento não encontrado')).toBeInTheDocument()
  })
})
