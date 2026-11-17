import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { toast } from 'sonner'
import { toApiError } from '@/services/api'

/**
 * Shows a failed mutation to the user: field errors from the API go next to the fields,
 * anything else becomes a toast with the trace id.
 */
export function handleFormError<T extends FieldValues>(error: unknown, setError?: UseFormSetError<T>) {
  const apiError = toApiError(error)
  const fields = Object.entries(apiError.fieldErrors)

  if (setError && fields.length > 0) {
    for (const [field, messages] of fields) setError(field as Path<T>, { message: messages[0] })
    return
  }

  notifyError(error)
}

export function notifyError(error: unknown) {
  const apiError = toApiError(error)
  toast.error(apiError.message, {
    description: apiError.traceId ? `Código de rastreamento: ${apiError.traceId}` : undefined,
  })
}
