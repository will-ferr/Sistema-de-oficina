import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'

export interface CardListRow {
  id: string
  to: string
  /** Main line (number, plate, name). */
  title: ReactNode
  /** Right side of the main line, usually an amount or a quantity. */
  aside?: ReactNode
  /** Status badge or similar, shown under the title. */
  badge?: ReactNode
  /** Secondary information, one per line. */
  details?: ReactNode[]
  muted?: boolean
}

/**
 * Phone version of a list table: each row becomes a tappable card with the essentials,
 * instead of a table squeezed into a narrow screen with most columns hidden.
 */
export function CardList({ rows, label }: { rows: CardListRow[]; label: string }) {
  return (
    <ul aria-label={label} className="grid gap-2">
      {rows.map((row) => (
        <li key={row.id}>
          <Link
            to={row.to}
            className={cn(
              'flex items-center gap-3 rounded-lg border bg-card px-3.5 py-3 transition-colors hover:bg-muted/40 active:bg-muted/60',
              row.muted && 'opacity-60',
            )}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate font-medium">{row.title}</span>
                {row.aside && <span className="shrink-0 text-sm font-medium tabular-nums">{row.aside}</span>}
              </div>
              {row.details?.filter(Boolean).map((detail, index) => (
                <p key={index} className="mt-0.5 truncate text-xs text-muted-foreground">{detail}</p>
              ))}
              {row.badge && <div className="mt-2">{row.badge}</div>}
            </div>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  )
}
