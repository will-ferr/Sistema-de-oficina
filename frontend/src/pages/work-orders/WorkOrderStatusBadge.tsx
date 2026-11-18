import { cn } from '@/lib/utils'
import type { WorkOrderStatus } from '@/types/workOrders'

export const statusLabels: Record<WorkOrderStatus, string> = {
  AwaitingApproval: 'Aguardando aprovação',
  Approved: 'Aprovada',
  InProgress: 'Em execução',
  WaitingParts: 'Aguardando peças',
  Completed: 'Concluída',
  Delivered: 'Entregue',
  Canceled: 'Cancelada',
}

const statusStyles: Record<WorkOrderStatus, string> = {
  AwaitingApproval: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200',
  Approved: 'bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200',
  InProgress: 'bg-orange-100 text-orange-900 dark:bg-orange-500/20 dark:text-orange-200',
  WaitingParts: 'bg-violet-100 text-violet-900 dark:bg-violet-500/20 dark:text-violet-200',
  Completed: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200',
  Delivered: 'bg-slate-200 text-slate-800 dark:bg-slate-500/25 dark:text-slate-200',
  Canceled: 'bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200',
}

export function WorkOrderStatusBadge({ status, className }: { status: WorkOrderStatus; className?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap', statusStyles[status], className)}>
      {statusLabels[status]}
    </span>
  )
}

export const formatOrderNumber = (number: number) => `OS-${String(number).padStart(6, '0')}`
