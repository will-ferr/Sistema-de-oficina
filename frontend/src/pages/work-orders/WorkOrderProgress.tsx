import { Check, Pause } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { WorkOrderStatus } from '@/types/workOrders'

const steps: { status: WorkOrderStatus; label: string }[] = [
  { status: 'AwaitingApproval', label: 'Orçamento' },
  { status: 'Approved', label: 'Aprovada' },
  { status: 'InProgress', label: 'Em execução' },
  { status: 'Completed', label: 'Concluída' },
  { status: 'Delivered', label: 'Entregue' },
]

/** Where the order is in its life cycle. Waiting for parts is a pause inside the execution step. */
export function WorkOrderProgress({ status }: { status: WorkOrderStatus }) {
  if (status === 'Canceled') return null
  const paused = status === 'WaitingParts'
  const current = paused ? 2 : steps.findIndex((s) => s.status === status)
  const finished = status === 'Delivered'

  return (
    <nav aria-label="Etapas da ordem de serviço" className="mb-6">
      <ol className="flex items-start">
        {steps.map((step, index) => {
          const done = index < current || (finished && index === current)
          const active = index === current && !finished
          const label = active && paused ? 'Aguardando peças' : step.label
          return (
            <li
              key={step.status}
              aria-current={active ? 'step' : undefined}
              className="relative flex flex-1 flex-col items-center text-center"
            >
              {index > 0 && (
                <span aria-hidden className={cn('absolute top-3 right-1/2 h-0.5 w-full', index <= current ? 'bg-primary' : 'bg-border')} />
              )}
              <span
                aria-hidden
                className={cn(
                  'relative z-10 flex size-6 items-center justify-center rounded-full border-2 text-[11px] font-semibold',
                  done && 'border-primary bg-primary text-primary-foreground',
                  active && !paused && 'border-primary bg-background text-primary ring-4 ring-primary/15',
                  active && paused && 'border-violet-500 bg-background text-violet-600 ring-4 ring-violet-500/15 dark:text-violet-300',
                  !done && !active && 'border-border bg-background text-muted-foreground',
                )}
              >
                {done ? <Check className="size-3.5" strokeWidth={3} /> : active && paused ? <Pause className="size-3" /> : index + 1}
              </span>
              <span
                className={cn(
                  'mt-1.5 px-0.5 text-[11px] leading-tight sm:text-xs',
                  active ? 'font-medium text-foreground' : 'text-muted-foreground',
                )}
              >
                {label}
                <span className="sr-only">{done ? ' (concluída)' : active ? ' (etapa atual)' : ''}</span>
              </span>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
