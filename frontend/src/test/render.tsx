import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { ReactElement } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { Toaster } from '@/components/ui/sonner'
import { AuthProvider } from '@/contexts/AuthContext'
import { AppRoutes } from '@/routes/AppRoutes'
import type { AuthResponse, CurrentUser } from '@/types/auth'
import { Permissions } from '@/utils/permissions'
import { server } from './server'

function newQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
}

/** Renders a component with a fresh QueryClient (no retries, no shared cache between tests). */
export function renderWithProviders(ui: ReactElement) {
  return render(<QueryClientProvider client={newQueryClient()}>{ui}</QueryClientProvider>)
}

export const adminUser: CurrentUser = {
  id: '00000000-0000-7000-8000-000000000001',
  name: 'Ana Admin',
  email: 'admin@oficina.local',
  roles: ['Admin'],
  permissions: Object.values(Permissions),
}

export function session(user: CurrentUser = adminUser): AuthResponse {
  return { accessToken: 'token-de-teste', expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(), user }
}

/**
 * Renders the whole app (routes + auth) at a path. With `user`, the session is restored through
 * /api/auth/refresh as it happens after a page reload; without it, the visitor is anonymous.
 */
export function renderApp(path: string, user?: CurrentUser | null) {
  server.use(
    http.post('/api/auth/refresh', () =>
      user ? HttpResponse.json(session(user)) : HttpResponse.json({ detail: 'Sessão expirada. Faça login novamente.' }, { status: 401 }),
    ),
  )
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: (
          <AuthProvider>
            <AppRoutes />
            <Toaster />
          </AuthProvider>
        ),
      },
    ],
    { initialEntries: [path] },
  )
  return render(
    <QueryClientProvider client={newQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}
