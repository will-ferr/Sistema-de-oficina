import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { TableHead } from '@/components/ui/table'
import { cn } from '@/lib/utils'

export interface SortState {
  /** Current order from the URL ("" = the list's default). */
  sort: string
  setSort: (value: string) => void
  /** The API's default order for this list, shown as active when nothing was chosen (e.g. "-number"). */
  defaultSort: string
}

/**
 * Column header that sorts the list on the server: a click sorts by the column, the next one inverts it.
 * Numbers and dates start from the largest/most recent (`descendingFirst`), text from A.
 */
export function SortableHead({
  column,
  state,
  children,
  className,
  descendingFirst = false,
}: {
  column: string
  state?: SortState
  children: ReactNode
  className?: string
  descendingFirst?: boolean
}) {
  if (!state) return <TableHead className={className}>{children}</TableHead>

  const current = state.sort || state.defaultSort
  const direction = current === column ? 'ascending' : current === `-${column}` ? 'descending' : undefined
  const next = direction === 'ascending' ? `-${column}` : direction === 'descending' ? column : descendingFirst ? `-${column}` : column
  const Icon = direction === 'ascending' ? ArrowUp : direction === 'descending' ? ArrowDown : ArrowUpDown
  const alignRight = className?.includes('text-right')

  return (
    <TableHead aria-sort={direction ?? 'none'} className={className}>
      <button
        type="button"
        onClick={() => state.setSort(next === state.defaultSort ? '' : next)}
        className={cn(
          'group/sort -mx-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-medium hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring',
          alignRight && 'flex-row-reverse',
        )}
      >
        {children}
        <Icon
          className={cn(
            'size-3.5 shrink-0',
            direction ? 'text-foreground' : 'text-muted-foreground/50 group-hover/sort:text-muted-foreground',
          )}
          aria-hidden
        />
      </button>
    </TableHead>
  )
}
