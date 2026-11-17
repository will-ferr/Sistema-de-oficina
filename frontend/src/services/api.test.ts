import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { server } from '@/test/server'
import { api, ApiError, configureAuth, tokenStore } from './api'

async function captureError(request: Promise<unknown>): Promise<ApiError> {
  try {
    await request
  } catch (error) {
    return error as ApiError
  }
  throw new Error('A requisição deveria ter falhado')
}

afterEach(() => tokenStore.set(null))

describe('api client', () => {
  it('converts validation problems into ApiError with field errors', async () => {
    server.use(
      http.post('/api/customers', () =>
        HttpResponse.json(
          {
            title: 'Dados inválidos',
            detail: 'Um ou mais campos possuem erros de validação.',
            code: 'validation_error',
            traceId: 'abc123',
            errors: { document: ['CPF inválido.'] },
          },
          { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    )

    const error = await captureError(api.post('/api/customers', {}))

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(400)
    expect(error.code).toBe('validation_error')
    expect(error.traceId).toBe('abc123')
    expect(error.fieldErrors.document).toEqual(['CPF inválido.'])
  })

  it('falls back to the X-Trace-Id header when the body has no trace id', async () => {
    server.use(
      http.get('/api/anything', () =>
        HttpResponse.text('boom', { status: 502, headers: { 'X-Trace-Id': 'from-header' } }),
      ),
    )

    const error = await captureError(api.get('/api/anything'))

    expect(error.status).toBe(502)
    expect(error.traceId).toBe('from-header')
    expect(error.message).toBe('Ocorreu um erro ao processar a solicitação.')
  })

  it('reports network failures with a friendly message', async () => {
    server.use(http.get('/api/offline', () => HttpResponse.error()))

    const error = await captureError(api.get('/api/offline'))

    expect(error.code).toBe('network_error')
    expect(error.message).toMatch(/Não foi possível conectar/)
  })

  it('sends the access token and, on 401, refreshes once and retries the request', async () => {
    tokenStore.set('expired')
    const refresh = vi.fn(async () => {
      tokenStore.set('fresh')
      return 'fresh'
    })
    configureAuth({ refresh, onSessionExpired: vi.fn() })
    server.use(
      http.get('/api/protected', ({ request }) =>
        request.headers.get('Authorization') === 'Bearer fresh'
          ? HttpResponse.json({ ok: true })
          : new HttpResponse(null, { status: 401 }),
      ),
    )

    const [a, b] = await Promise.all([api.get('/api/protected'), api.get('/api/protected')])

    expect(a.data).toEqual({ ok: true })
    expect(b.data).toEqual({ ok: true })
    expect(refresh).toHaveBeenCalledTimes(1) // concurrent 401s share one refresh
  })

  it('ends the session when the refresh fails', async () => {
    const onSessionExpired = vi.fn()
    configureAuth({ refresh: async () => null, onSessionExpired })
    server.use(http.get('/api/protected', () => new HttpResponse(null, { status: 401 })))

    const error = await captureError(api.get('/api/protected'))

    expect(error.status).toBe(401)
    expect(onSessionExpired).toHaveBeenCalledOnce()
  })
})
