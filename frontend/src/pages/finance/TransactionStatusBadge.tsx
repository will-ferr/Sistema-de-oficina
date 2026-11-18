import { AlertTriangle, CheckCircle2, CircleDashed, CircleSlash, PieChart } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Transaction } from '@/types/finance'

/** Status always has an icon and a label, never color alone. */
export function TransactionStatusBadge({ transaction }: { transaction: Pick<Transaction, 'status' | 'isOverdue'> }) {
  const { status, isOverdue } = transaction
  const [Icon, label, style] = isOverdue
    ? ([AlertTriangle, 'Vencida', 'bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200'] as const)
    : status === 'Paid'
      ? ([CheckCircle2, 'Quitada', 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200'] as const)
      : status === 'PartiallyPaid'
        ? ([PieChart, 'Parcial', 'bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200'] as const)
        : status === 'Canceled'
          ? ([CircleSlash, 'Cancelada', 'bg-muted text-muted-foreground'] as const)
          : ([CircleDashed, 'Em aberto', 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'] as const)

  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', style)}>
      <Icon className="size-3" aria-hidden /> {label}
    </span>
  )
}
