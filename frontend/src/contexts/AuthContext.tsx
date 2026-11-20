import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { configureAuth, refreshAccessToken, tokenStore } from '@/services/api'
import { authService } from '@/services/auth'
import type { AuthResponse, CurrentUser } from '@/types/auth'

type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

interface AuthContextValue {
  status: AuthStatus
  user: CurrentUser | null
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  can: (permission: string) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

/** Renew the access token this long before it expires, so requests rarely hit a 401. */
const REFRESH_MARGIN_MS = 60_000

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<CurrentUser | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const hadSession = useRef(false)

  const clearSession = useCallback(() => {
    clearTimeout(timer.current)
    tokenStore.set(null)
    setUser(null)
    setStatus('anonymous')
    // Only drop cached data that belonged to a session that ended (logout, expiry). A visitor who never
    // logged in (e.g. a customer opening the quote link) has public queries in flight that must survive.
    if (hadSession.current) queryClient.clear()
    hadSession.current = false
  }, [queryClient])

  const applySession = useCallback((session: AuthResponse) => {
    hadSession.current = true
    tokenStore.set(session.accessToken)
    setUser(session.user)
    setStatus('authenticated')

    clearTimeout(timer.current)
    const delay = new Date(session.expiresAt).getTime() - Date.now() - REFRESH_MARGIN_MS
    timer.current = setTimeout(() => void refreshAccessToken(), Math.max(delay, 5_000))
  }, [])

  useEffect(() => {
    configureAuth({
      refresh: async () => {
        try {
          const session = await authService.refresh()
          applySession(session)
          return session.accessToken
        } catch {
          return null
        }
      },
      onSessionExpired: clearSession,
    })

    // Restores the session after a page reload using the httpOnly refresh cookie.
    void refreshAccessToken().then((token) => {
      if (!token) clearSession()
    })

    return () => clearTimeout(timer.current)
  }, [applySession, clearSession])

  const login = useCallback(
    async (email: string, password: string) => applySession(await authService.login(email, password)),
    [applySession],
  )

  const logout = useCallback(async () => {
    try {
      await authService.logout()
    } finally {
      clearSession()
    }
  }, [clearSession])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      login,
      logout,
      can: (permission) => user?.permissions.includes(permission) ?? false,
    }),
    [status, user, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return context
}
