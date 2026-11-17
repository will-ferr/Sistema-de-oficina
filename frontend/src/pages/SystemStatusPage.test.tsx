import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { server } from '@/test/server'
import { SystemStatusPage } from './SystemStatusPage'

describe('SystemStatusPage', () => {
  it('shows API and database as healthy', async () => {
    server.use(
      http.get('/health/ready', () =>
        HttpResponse.json({ status: 'Healthy', durationMs: 3, checks: { database: 'Healthy' } }),
      ),
    )

    renderWithProviders(<SystemStatusPage />)

    expect(await screen.findByText('Operacional')).toBeInTheDocument()
    expect(screen.getByText('Banco de dados')).toBeInTheDocument()
    expect(screen.getByText('Conectado')).toBeInTheDocument()
  })

  it('shows the database failure reported by a 503', async () => {
    server.use(
      http.get('/health/ready', () =>
        HttpResponse.json({ status: 'Unhealthy', durationMs: 5, checks: { database: 'Unhealthy' } }, { status: 503 }),
      ),
    )

    renderWithProviders(<SystemStatusPage />)

    expect(await screen.findByText('Indisponível')).toBeInTheDocument()
    expect(screen.getByText('Falha')).toBeInTheDocument()
  })

  it('shows the error with its trace id and lets the user retry', async () => {
    let calls = 0
    server.use(
      http.get('/health/ready', () => {
        calls += 1
        return calls === 1
          ? HttpResponse.json({ detail: 'Ocorreu um erro inesperado.', traceId: 'trace-42' }, { status: 500 })
          : HttpResponse.json({ status: 'Healthy', durationMs: 1, checks: { database: 'Healthy' } })
      }),
    )

    renderWithProviders(<SystemStatusPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Ocorreu um erro inesperado.')
    expect(screen.getByText('trace-42')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Verificar novamente' }))

    expect(await screen.findByText('Operacional')).toBeInTheDocument()
  })
})
