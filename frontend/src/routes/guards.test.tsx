import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { adminUser, renderApp } from '@/test/render'
import { server } from '@/test/server'
import { Permissions } from '@/utils/permissions'

const mechanic = {
  ...adminUser,
  name: 'Mário Mecânico',
  roles: ['Mechanic'],
  permissions: [Permissions.workOrdersView, Permissions.workOrdersExecute],
}

describe('permissions in the UI', () => {
  it('blocks pages the user has no permission for', async () => {
    renderApp('/usuarios', mechanic)

    expect(await screen.findByText('Acesso negado')).toBeInTheDocument()
  })

  it('hides menu entries the user has no permission for', async () => {
    server.use(http.get('/api/users', () => HttpResponse.json([])))

    renderApp('/usuarios', adminUser)
    expect(await screen.findAllByRole('link', { name: 'Usuários' })).not.toHaveLength(0)
  })

  it('does not show the users menu to a mechanic', async () => {
    renderApp('/', mechanic)

    await screen.findByText(/Nenhum módulo disponível|Acesso negado|Ordens de serviço/)
    expect(screen.queryByRole('link', { name: 'Usuários' })).not.toBeInTheDocument()
  })
})
