import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { EmptyState } from '@/components/shared/PageStates'
import { useAuth } from '@/contexts/AuthContext'
import { visibleNavigation } from '@/layouts/navigation'

function FullPageLoading() {
  return (
    <div className="flex min-h-svh items-center justify-center" role="status">
      <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden />
      <span className="sr-only">Carregando…</span>
    </div>
  )
}

/** Only authenticated users; others go to /login and come back afterwards. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <FullPageLoading />
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}

/** On /login: once authenticated, go back to the page the user originally tried to open. */
export function RedirectIfAuthenticated({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <FullPageLoading />
  if (status === 'authenticated') {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from !== '/login' ? from : '/'} replace />
  }
  return children
}

export function RequirePermission({ permission, children }: { permission: string; children: ReactNode }) {
  const { can } = useAuth()
  if (!can(permission)) {
    return (
      <EmptyState
        title="Acesso negado"
        description="Você não tem permissão para acessar esta página. Fale com o administrador do sistema."
      />
    )
  }
  return children
}

/** "/" goes to the first page the user can open. */
export function HomeRedirect() {
  const { can } = useAuth()
  const first = visibleNavigation(can)[0]?.items[0]
  if (first) return <Navigate to={first.to} replace />
  return <EmptyState title="Nenhum módulo disponível" description="Seu perfil ainda não tem acesso a nenhum módulo." />
}
