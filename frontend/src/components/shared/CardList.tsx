import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'

export interface CardListRow {
  id: string
  /** Page the card opens. */
  to?: string
  /** Or what tapping the card does (e.g. opens a dialog). */
  onSelect?: () => void
  /** Main line (number, plate, name). */
  title: ReactNode
  /** Right side of the main line, usually an amount or a quantity. */
  aside?: ReactNode
  /** Status badge or similar, shown under the title. */
  badge?: ReactNode
  /** Secondary information, one per line. */
  details?: ReactNode[]
  /** Buttons kept outside the tappable area (edit, delete, WhatsApp). */
  actions?: ReactNode
  muted?: boolean
}

const mainClass = 'flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3 text-left'
const interactiveClass =
  'transition-colors hover:bg-muted/40 active:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'

function CardBody({ row, interactive }: { row: CardListRow; interactive: boolean }) {
  return (
    <>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="truncate font-medium">{row.title}</span>
          {row.aside && <span className="shrink-0 text-sm font-medium tabular-nums">{row.aside}</span>}
        </div>
        {row.details?.filter(Boolean).map((detail, index) => (
          <span key={index} className="mt-0.5 block truncate text-xs text-muted-foreground">
            {detail}
          </span>
        ))}
        {row.badge && <span className="mt-2 flex flex-wrap gap-1">{row.badge}</span>}
      </div>
      {interactive && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
    </>
  )
}

/**
 * Phone version of a list table: each row becomes a card with the essentials,
 * instead of a table squeezed into a narrow screen with most columns hidden.
 */
export function CardList({ rows, label }: { rows: CardListRow[]; label: string }) {
  return (
    <ul aria-label={label} className="grid gap-2">
      {rows.map((row) => (
        <li key={row.id} className={cn('flex items-stretch overflow-hidden rounded-lg border bg-card', row.muted && 'opacity-60')}>
          {row.to ? (
            <Link to={row.to} className={cn(mainClass, interactiveClass)}>
              <CardBody row={row} interactive />
            </Link>
          ) : row.onSelect ? (
            <button type="button" onClick={row.onSelect} className={cn(mainClass, interactiveClass)}>
              <CardBody row={row} interactive />
            </button>
          ) : (
            <div className={mainClass}>
              <CardBody row={row} interactive={false} />
            </div>
          )}
          {row.actions && <div className="flex shrink-0 items-center gap-0.5 border-l px-1.5">{row.actions}</div>}
        </li>
      ))}
    </ul>
  )
}
