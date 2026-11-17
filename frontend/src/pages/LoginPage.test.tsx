import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { adminUser, renderApp, session } from '@/test/render'
import { server } from '@/test/server'

describe('login', () => {
  it('redirects anonymous visitors to the login page', async () => {
    renderApp('/usuarios', null)

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('validates the form before calling the API', async () => {
    renderApp('/login', null)

    await userEvent.click(await screen.findByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText('Informe o e-mail.')).toBeInTheDocument()
    expect(screen.getByText('Informe a senha.')).toBeInTheDocument()
  })

  it('shows the API message when credentials are wrong', async () => {
    server.use(
      http.post('/api/auth/login', () =>
        HttpResponse.json({ detail: 'E-mail ou senha inválidos.', code: 'authentication_failed' }, { status: 401 }),
      ),
    )
    renderApp('/login', null)

    await userEvent.type(await screen.findByLabelText('E-mail'), 'admin@oficina.local')
    await userEvent.type(screen.getByLabelText('Senha'), 'errada')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha inválidos.')
  })

  it('logs in and goes back to the page the user tried to open', async () => {
    server.use(
      http.post('/api/auth/login', () => HttpResponse.json(session())),
      http.get('/api/users', () => HttpResponse.json([])),
    )
    renderApp('/usuarios', null)

    await userEvent.type(await screen.findByLabelText('E-mail'), adminUser.email)
    await userEvent.type(screen.getByLabelText('Senha'), 'Admin@123456')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('heading', { name: 'Usuários' })).toBeInTheDocument()
  })

  it('restores the session after a reload using the refresh cookie', async () => {
    server.use(http.get('/api/users', () => HttpResponse.json([])))

    renderApp('/usuarios', adminUser)

    expect(await screen.findByRole('heading', { name: 'Usuários' })).toBeInTheDocument()
  })
})
