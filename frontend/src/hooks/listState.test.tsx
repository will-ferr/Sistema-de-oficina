import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { adminUser, renderApp } from '@/test/render'
import { server } from '@/test/server'

const empty = { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 }

describe('lists kept in the URL', () => {
  it('rebuilds search, filter and page from the address (reload, back button, shared link)', async () => {
    const requests: URLSearchParams[] = []
    server.use(
      http.get('/api/customers', ({ request }) => {
        requests.push(new URL(request.url).searchParams)
        return HttpResponse.json(empty)
      }),
    )

    renderApp('/clientes?busca=maria&type=Company&pagina=3', adminUser)

    expect(await screen.findByRole('searchbox')).toHaveValue('maria')
    expect(screen.getByRole('combobox', { name: 'Tipo de pessoa' })).toHaveValue('Company')
    await waitFor(() => expect(requests.at(-1)?.toString()).toContain('search=maria'))
    const last = requests.at(-1)!
    expect(last.get('type')).toBe('Company')
    expect(last.get('page')).toBe('3')
  })

  it('goes back to the first page when the filter changes', async () => {
    const pages: (string | null)[] = []
    server.use(
      http.get('/api/customers', ({ request }) => {
        pages.push(new URL(request.url).searchParams.get('page'))
        return HttpResponse.json(empty)
      }),
    )

    renderApp('/clientes?pagina=4', adminUser)
    await waitFor(() => expect(pages).toContain('4'))

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Tipo de pessoa' }), 'Individual')

    await waitFor(() => expect(pages.at(-1)).toBe('1'))
  })
})
