import { useQueries } from '@tanstack/react-query'
import { ArrowRight, Check, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/contexts/useAuth'
import { cn } from '@/lib/utils'
import { productsService } from '@/services/inventory'
import { employeesService, serviceOfferingsService, vehiclesService } from '@/services/registry'
import { workOrdersService } from '@/services/workOrders'
import { Permissions } from '@/utils/permissions'

const DISMISS_KEY = 'oficina-guia-oculto'

interface Step {
  key: string
  title: string
  description: string
  to: string
  action: string
  permission: string
  /** Counts the records that prove the step is done (only the total is used). */
  count: () => Promise<{ totalCount: number }>
}

const steps: Step[] = [
  {
    key: 'services',
    title: 'Monte o catálogo de serviços',
    description: 'Preço e tempo de cada serviço agilizam o orçamento e alimentam os lembretes de revisão.',
    to: '/servicos',
    action: 'Cadastrar serviços',
    permission: Permissions.catalogManage,
    count: () => serviceOfferingsService.list({ pageSize: 1 }),
  },
  {
    key: 'employees',
    title: 'Cadastre a equipe',
    description: 'Mecânicos podem ser atribuídos aos itens da OS e à agenda, e entram no cálculo de comissão.',
    to: '/funcionarios',
    action: 'Cadastrar funcionários',
    permission: Permissions.employeesManage,
    count: () => employeesService.list({ pageSize: 1 }),
  },
  {
    key: 'products',
    title: 'Registre as peças em estoque',
    description: 'Com o saldo e o mínimo de cada peça, o sistema baixa o estoque na OS e avisa quando repor.',
    to: '/estoque',
    action: 'Cadastrar peças',
    permission: Permissions.stockManage,
    count: () => productsService.list({ pageSize: 1 }),
  },
  {
    key: 'vehicles',
    title: 'Cadastre um cliente e o veículo',
    description: 'O histórico de cada veículo começa aqui. Dá para cadastrar o veículo direto na ficha do cliente.',
    to: '/clientes/novo',
    action: 'Novo cliente',
    permission: Permissions.customersManage,
    count: () => vehiclesService.list({ pageSize: 1 }),
  },
  {
    key: 'orders',
    title: 'Abra a primeira ordem de serviço',
    description: 'Registre a entrada do veículo, monte o orçamento e envie ao cliente para aprovação pelo WhatsApp.',
    to: '/ordens-servico/nova',
    action: 'Nova OS',
    permission: Permissions.workOrdersManage,
    count: () => workOrdersService.list({ pageSize: 1 }),
  },
]

function readDismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * First-run guide on the dashboard: what to set up, in order, with each step checked from the real data.
 * Only lists what the user is allowed to do, and disappears once everything exists (or when hidden).
 */
export function GettingStarted() {
  const { can } = useAuth()
  const [dismissed, setDismissed] = useState(readDismissed)
  const visible = steps.filter((s) => can(s.permission))
  const results = useQueries({
    queries: visible.map((s) => ({ queryKey: ['getting-started', s.key], queryFn: s.count, enabled: !dismissed, staleTime: 60_000 })),
  })

  if (dismissed || visible.length === 0 || results.some((r) => !r.isSuccess)) return null
  const done = results.map((r) => (r.data?.totalCount ?? 0) > 0)
  const completed = done.filter(Boolean).length
  if (completed === visible.length) return null
  const next = done.indexOf(false)

  const hide = () => {
    try {
      localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // not remembered; hidden for this visit only
    }
    setDismissed(true)
  }

  return (
    <Card className="mb-4">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Primeiros passos</CardTitle>
          <CardDescription>
            {completed} de {visible.length} concluídos. Deixe a oficina pronta para o dia a dia.
          </CardDescription>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Ocultar primeiros passos" onClick={hide}>
          <X />
        </Button>
      </CardHeader>
      <CardContent>
        <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(completed / visible.length) * 100}%` }} />
        </div>
        <ol className="grid gap-1">
          {visible.map((step, index) => {
            const isDone = done[index]
            const isNext = index === next
            return (
              <li key={step.key} className={cn('flex flex-wrap items-start gap-x-3 gap-y-2 rounded-lg p-2.5', isNext && 'bg-muted/60')}>
                <span
                  className={cn(
                    'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-semibold',
                    isDone ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground',
                  )}
                  aria-hidden
                >
                  {isDone ? <Check className="size-3.5" strokeWidth={3} /> : index + 1}
                </span>
                <div className="min-w-0 flex-1 basis-60">
                  <p className={cn('text-sm font-medium', isDone && 'text-muted-foreground line-through')}>
                    {step.title}
                    <span className="sr-only">{isDone ? ' (concluído)' : ''}</span>
                  </p>
                  {!isDone && <p className="mt-0.5 text-xs text-muted-foreground">{step.description}</p>}
                </div>
                {!isDone && (
                  <Button size="sm" variant={isNext ? 'default' : 'outline'} className="ml-9 sm:ml-0" render={<Link to={step.to} />}>
                    {step.action} <ArrowRight aria-hidden />
                  </Button>
                )}
              </li>
            )
          })}
        </ol>
      </CardContent>
    </Card>
  )
}
