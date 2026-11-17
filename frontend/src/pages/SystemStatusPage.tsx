import { useQuery } from '@tanstack/react-query'
import { Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/services/api'
import { getReadiness } from '@/services/system'

/**
 * Temporary home page of the foundation (E0): proves the frontend reaches the API and the
 * API reaches the database. Replaced by login + dashboard in E1.
 */
export function SystemStatusPage() {
  const { data, error, isPending, refetch, isFetching } = useQuery({
    queryKey: ['system', 'readiness'],
    queryFn: getReadiness,
    retry: false,
  })

  const apiError = error ? toApiError(error) : null
  const healthy = data?.status === 'Healthy'

  return (
    <main className="flex min-h-svh items-center justify-center bg-background p-4">
      <section className="w-full max-w-md rounded-lg border bg-card p-6 shadow-sm">
        <header className="mb-6 flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-md bg-sidebar text-sidebar-primary">
            <Wrench className="size-5" aria-hidden />
          </span>
          <div>
            <h1 className="text-lg font-semibold">Oficina</h1>
            <p className="text-sm text-muted-foreground">Status do sistema</p>
          </div>
        </header>

        {isPending && <p role="status">Verificando conexão com o servidor…</p>}

        {apiError && (
          <div role="alert" className="space-y-1 text-sm">
            <p className="font-medium text-destructive">{apiError.message}</p>
            {apiError.traceId && (
              <p className="text-muted-foreground">
                Código de rastreamento: <code>{apiError.traceId}</code>
              </p>
            )}
          </div>
        )}

        {data && (
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt>API</dt>
              <dd className={healthy ? 'text-emerald-600' : 'text-destructive'}>
                {healthy ? 'Operacional' : 'Indisponível'}
              </dd>
            </div>
            {Object.entries(data.checks).map(([name, status]) => (
              <div key={name} className="flex justify-between">
                <dt>{name === 'database' ? 'Banco de dados' : name}</dt>
                <dd className={status === 'Healthy' ? 'text-emerald-600' : 'text-destructive'}>
                  {status === 'Healthy' ? 'Conectado' : 'Falha'}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <Button className="mt-6 w-full" onClick={() => refetch()} disabled={isFetching}>
          {isFetching ? 'Verificando…' : 'Verificar novamente'}
        </Button>
      </section>
    </main>
  )
}
