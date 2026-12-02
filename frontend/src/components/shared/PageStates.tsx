import { AlertTriangle, Inbox, RotateCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { toApiError } from '@/services/api'

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const apiError = toApiError(error)
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-8 text-center">
      <AlertTriangle className="size-8 text-destructive" aria-hidden />
      <p className="font-medium">{apiError.message}</p>
      {apiError.traceId && (
        <p className="text-xs text-muted-foreground">
          Código de rastreamento: <code className="select-all">{apiError.traceId}</code>
        </p>
      )}
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RotateCw aria-hidden /> Tentar novamente
        </Button>
      )}
    </div>
  )
}

export function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2" role="status" aria-label="Carregando">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  )
}

/** Placeholder with the shape of a page (title + toolbar + list) while its code or data loads. */
export function PageSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Carregando página">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-9 w-full" />
      <div className="space-y-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    </div>
  )
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
      <Inbox className="size-8 text-muted-foreground" aria-hidden />
      <p className="font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

/**
 * Empty list, worded by cause: nothing registered yet (with the next step) or nothing matching the
 * current search and filters (with a way out).
 */
export function ListEmptyState({
  filtered,
  emptyTitle,
  emptyDescription,
  notFoundTitle,
  onClear,
}: {
  filtered: boolean
  emptyTitle: string
  emptyDescription?: string
  notFoundTitle: string
  onClear: () => void
}) {
  return filtered ? (
    <EmptyState
      title={notFoundTitle}
      description="Nada corresponde à busca e aos filtros atuais."
      action={
        <Button variant="outline" size="sm" onClick={onClear}>
          Limpar busca e filtros
        </Button>
      }
    />
  ) : (
    <EmptyState title={emptyTitle} description={emptyDescription} />
  )
}
