import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'

/**
 * Error returned by the API in RFC 7807 format (see GlobalExceptionHandler on the backend).
 * `traceId` is shown to the user on error screens so support can find the exact request.
 */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly traceId?: string
  readonly fieldErrors: Record<string, string[]>

  constructor(params: {
    status: number
    message: string
    code: string
    traceId?: string
    fieldErrors?: Record<string, string[]>
  }) {
    super(params.message)
    this.name = 'ApiError'
    this.status = params.status
    this.code = params.code
    this.traceId = params.traceId
    this.fieldErrors = params.fieldErrors ?? {}
  }
}

interface ProblemDetails {
  title?: string
  detail?: string
  code?: string
  traceId?: string
  errors?: Record<string, string[]>
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error

  if (error instanceof AxiosError) {
    if (!error.response) {
      return new ApiError({
        status: 0,
        code: 'network_error',
        message: 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
      })
    }

    const data = error.response.data
    const problem = (data && typeof data === 'object' && !(data instanceof Blob) ? data : {}) as ProblemDetails
    return new ApiError({
      status: error.response.status,
      code: problem.code ?? 'http_error',
      message: problem.detail ?? problem.title ?? 'Ocorreu um erro ao processar a solicitação.',
      traceId: problem.traceId ?? error.response.headers['x-trace-id'],
      fieldErrors: problem.errors,
    })
  }

  return new ApiError({ status: 0, code: 'unknown_error', message: 'Ocorreu um erro inesperado.' })
}

// ---- Access token (memory only: never in localStorage, so an XSS cannot read a persisted token) ----

let accessToken: string | null = null

export const tokenStore = {
  get: () => accessToken,
  set: (token: string | null) => {
    accessToken = token
  },
}

interface AuthHandlers {
  /** Gets a new access token using the httpOnly refresh cookie; null when the session is over. */
  refresh: () => Promise<string | null>
  onSessionExpired: () => void
}

let authHandlers: AuthHandlers | null = null
let refreshInFlight: Promise<string | null> | null = null

export function configureAuth(handlers: AuthHandlers) {
  authHandlers = handlers
}

/** Concurrent 401s share a single refresh call (single flight). */
export function refreshAccessToken(): Promise<string | null> {
  if (!authHandlers) return Promise.resolve(null)
  refreshInFlight ??= authHandlers.refresh().finally(() => {
    refreshInFlight = null
  })
  return refreshInFlight
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '',
  timeout: 30_000,
  withCredentials: true,
})

api.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean }

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = (error as AxiosError).config as RetriableConfig | undefined
    const status = (error as AxiosError).response?.status
    const isAuthCall = config?.url?.startsWith('/api/auth/')

    if (status === 401 && config && !config._retried && !isAuthCall && authHandlers) {
      config._retried = true
      const token = await refreshAccessToken()
      if (token) {
        config.headers.Authorization = `Bearer ${token}`
        return api.request(config)
      }
      authHandlers.onSessionExpired()
    }

    return Promise.reject(toApiError(error))
  },
)
