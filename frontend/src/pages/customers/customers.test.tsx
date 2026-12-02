import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { adminUser, renderApp } from '@/test/render'
import { server } from '@/test/server'
import type { CustomerDetails, CustomerInput } from '@/types/registry'
import { Permissions } from '@/utils/permissions'

const page = <T,>(items: T[]) => ({ items, page: 1, pageSize: 20, totalCount: items.length, totalPages: 1 })

const listItem = {
  id: 'c1',
  type: 'Individual',
  name: 'Maria Oliveira',
  tradeName: null,
  documentMasked: '529.***.***-25',
  phone: '11987654321',
  email: 'maria@email.com',
  vehicleCount: 2,
  createdAt: '2026-11-01T10:00:00Z',
}

describe('customers', () => {
  it('lists customers with masked documents and searches by term', async () => {
    const searches: string[] = []
    server.use(
      http.get('/api/customers', ({ request }) => {
        searches.push(new URL(request.url).searchParams.get('search') ?? '')
        return HttpResponse.json(page([listItem]))
      }),
    )
    renderApp('/clientes', adminUser)

    expect(await screen.findByText('Maria Oliveira')).toBeInTheDocument()
    expect(screen.getByText('529.***.***-25')).toBeInTheDocument()
    expect(screen.getByText('(11) 98765-4321')).toBeInTheDocument()

    await userEvent.type(screen.getByRole('searchbox'), 'maria')
    await waitFor(() => expect(searches).toContain('maria'))
  })

  it('hides the create button from users who can only view', async () => {
    server.use(http.get('/api/customers', () => HttpResponse.json(page([listItem]))))
    renderApp('/clientes', { ...adminUser, permissions: [Permissions.customersView] })

    expect(await screen.findByText('Maria Oliveira')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Novo cliente/ })).not.toBeInTheDocument()
  })

  it('validates CPF and incomplete addresses before saving', async () => {
    renderApp('/clientes/novo', adminUser)

    await userEvent.type(await screen.findByLabelText(/CPF/), '123.456.789-00')
    await userEvent.type(screen.getByLabelText(/Nome completo/), 'João')
    await userEvent.type(screen.getByLabelText(/Telefone/), '11987654321')
    await userEvent.type(screen.getByLabelText('Rua'), 'Rua A')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar cliente' }))

    expect(await screen.findByText('CPF inválido.')).toBeInTheDocument()
    expect(screen.getAllByText('Obrigatório para completar o endereço.').length).toBeGreaterThan(0)
  })

  it('sends only digits for documents and phones and opens the created customer', async () => {
    let sent: CustomerInput | undefined
    server.use(
      http.post('/api/customers', async ({ request }) => {
        sent = (await request.json()) as CustomerInput
        const created: CustomerDetails = { ...sent, id: 'new-id', createdAt: '2026-11-17T10:00:00Z', updatedAt: null, vehicles: [] }
        return HttpResponse.json(created, { status: 201 })
      }),
      http.get('/api/customers/new-id', () =>
        HttpResponse.json({ ...sent, id: 'new-id', createdAt: '2026-11-17T10:00:00Z', updatedAt: null, vehicles: [] }),
      ),
    )
    renderApp('/clientes/novo', adminUser)

    await userEvent.type(await screen.findByLabelText(/CPF/), '529.982.247-25')
    await userEvent.type(screen.getByLabelText(/Nome completo/), 'João da Silva')
    await userEvent.type(screen.getByLabelText(/Telefone/), '(11) 98765-4321')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar cliente' }))

    expect(await screen.findByRole('heading', { name: 'João da Silva' })).toBeInTheDocument()
    expect(sent).toMatchObject({ document: '52998224725', phone: '11987654321', address: null, email: null })
  })

  it('shows the API conflict next to the form', async () => {
    server.use(
      http.post('/api/customers', () =>
        HttpResponse.json(
          { detail: 'Já existe um cliente cadastrado com este CPF/CNPJ.', code: 'conflict', traceId: 't-1' },
          { status: 409 },
        ),
      ),
    )
    renderApp('/clientes/novo', adminUser)

    await userEvent.type(await screen.findByLabelText(/CPF/), '529.982.247-25')
    await userEvent.type(screen.getByLabelText(/Nome completo/), 'João da Silva')
    await userEvent.type(screen.getByLabelText(/Telefone/), '11987654321')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar cliente' }))

    expect(await screen.findByText('Já existe um cliente cadastrado com este CPF/CNPJ.')).toBeInTheDocument()
  })
})

describe('unsaved changes', () => {
  it('asks before leaving a form with changes and stays when the user regrets it', async () => {
    server.use(http.get('/api/customers', () => HttpResponse.json(page([listItem]))))
    renderApp('/clientes/novo', adminUser)

    await userEvent.type(await screen.findByLabelText(/^Nome/), 'João')
    await userEvent.click(screen.getByRole('link', { name: 'Cancelar' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Descartar alterações?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(screen.getByLabelText(/^Nome/)).toHaveValue('João')

    await userEvent.click(screen.getByRole('link', { name: 'Cancelar' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Descartar e sair' }))
    expect(await screen.findByText('Maria Oliveira')).toBeInTheDocument()
  })

  it('leaves an untouched form without asking', async () => {
    server.use(http.get('/api/customers', () => HttpResponse.json(page([listItem]))))
    renderApp('/clientes/novo', adminUser)

    await userEvent.click(await screen.findByRole('link', { name: 'Cancelar' }))

    expect(await screen.findByText('Maria Oliveira')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
})
