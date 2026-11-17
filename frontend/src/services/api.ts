import axios, { AxiosError } from 'axios'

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

    const problem = (error.response.data ?? {}) as ProblemDetails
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

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '',
  timeout: 30_000,
})

api.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(toApiError(error)),
)
