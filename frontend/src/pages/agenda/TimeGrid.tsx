import { Plus } from 'lucide-react'
import { useEffect, useState, type MouseEvent } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { appointmentStatusLabels, localTime, type Appointment } from '@/services/appointments'
import { formatPlate } from '@/utils/format'

export interface GridColumn {
  key: string
  /** Accessible name of the column (e.g. "Qua 02/12" or the mechanic's name). */
  label: string
  title: string
  subtitle?: string
  highlight?: boolean
  items: Appointment[]
  /** Creating on this column: receives the clicked time (HH:MM). Absent when it is not allowed. */
  onCreate?: (time: string) => void
}

/** Height of one minute on the grid: 1 hour = 56px, enough for time, plate and description. */
const PX_PER_MINUTE = 56 / 60
const DEFAULT_START = 7 * 60
const DEFAULT_END = 19 * 60

const minutesOf = (iso: string) => {
  const [h, m] = localTime(iso).split(':').map(Number)
  return h * 60 + m
}
const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

const statusStyle: Record<Appointment['status'], string> = {
  Scheduled: 'border-l-primary bg-primary/10 hover:bg-primary/15',
  CheckedIn: 'border-l-emerald-600 bg-emerald-600/10 hover:bg-emerald-600/15',
  Canceled: 'border-l-muted-foreground bg-muted line-through',
  NoShow: 'border-l-destructive bg-muted',
}

interface Placed {
  appointment: Appointment
  top: number
  height: number
  lane: number
  lanes: number
}

/** Side-by-side lanes for appointments that overlap in the same column. */
function place(items: Appointment[], start: number): Placed[] {
  const sorted = [...items].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const placed: Placed[] = []
  let cluster: Placed[] = []
  let clusterEnd = -1
  let laneEnds: number[] = []

  const closeCluster = () => {
    for (const p of cluster) p.lanes = laneEnds.length
    cluster = []
    laneEnds = []
  }

  for (const appointment of sorted) {
    const from = minutesOf(appointment.startsAt)
    const to = from + appointment.durationMinutes
    if (from >= clusterEnd) closeCluster()
    let lane = laneEnds.findIndex((end) => end <= from)
    if (lane === -1) lane = laneEnds.push(to) - 1
    else laneEnds[lane] = to
    clusterEnd = Math.max(clusterEnd, to)
    const p = {
      appointment,
      top: (from - start) * PX_PER_MINUTE,
      height: Math.max(appointment.durationMinutes * PX_PER_MINUTE, 26),
      lane,
      lanes: 1,
    }
    cluster.push(p)
    placed.push(p)
  }
  closeCluster()
  return placed
}

/** Current minute of the day in Brasília, refreshed every minute (for the "now" line). */
function useNowMinutes() {
  const [now, setNow] = useState(() => new Date().toISOString())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date().toISOString()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return minutesOf(now)
}

/**
 * Agenda as a time grid: one column per day (week view) or per mechanic (day view), blocks sized by duration,
 * so free slots are visible at a glance. Clicking an empty slot starts an appointment at that time.
 */
export function TimeGrid({
  columns,
  onSelect,
  showMechanic,
  isToday,
}: {
  columns: GridColumn[]
  onSelect: (appointment: Appointment) => void
  /** Week view shows who does each job; in the day view the column already says it. */
  showMechanic: boolean
  /** Columns that get the current-time line. */
  isToday: (key: string) => boolean
}) {
  const nowMinutes = useNowMinutes()
  const all = columns.flatMap((c) => c.items)
  const start = Math.min(DEFAULT_START, ...all.map((a) => Math.floor(minutesOf(a.startsAt) / 60) * 60))
  const end = Math.min(24 * 60, Math.max(DEFAULT_END, ...all.map((a) => Math.ceil((minutesOf(a.startsAt) + a.durationMinutes) / 60) * 60)))
  const hours = Array.from({ length: (end - start) / 60 }, (_, i) => start + i * 60)
  const height = (end - start) * PX_PER_MINUTE

  const createAt = (column: GridColumn) => (event: MouseEvent<HTMLDivElement>) => {
    if (!column.onCreate || event.target !== event.currentTarget) return
    const offset = event.clientY - event.currentTarget.getBoundingClientRect().top
    const minutes = start + Math.floor(offset / PX_PER_MINUTE / 30) * 30
    column.onCreate(hhmm(Math.min(Math.max(minutes, start), end - 30)))
  }

  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <div className="grid min-w-[720px]" style={{ gridTemplateColumns: `3.5rem repeat(${columns.length}, minmax(7rem, 1fr))` }}>
        {/* Header */}
        <div className="sticky top-0 z-20 border-b bg-card" />
        {columns.map((column) => (
          <div
            key={column.key}
            className={cn(
              'sticky top-0 z-20 flex items-center justify-between gap-1 border-b border-l bg-card px-2 py-2',
              // Today: a bar in the brand color (a tinted background would drop the orange title below 4.5:1).
              column.highlight && 'shadow-[inset_0_3px_0_var(--primary)]',
            )}
          >
            <div className="min-w-0">
              <p className={cn('truncate text-xs font-medium uppercase', column.highlight ? 'text-primary' : 'text-muted-foreground')}>
                {column.title}
              </p>
              {column.subtitle && <p className="truncate text-sm font-semibold">{column.subtitle}</p>}
            </div>
            {column.onCreate && (
              <Button variant="ghost" size="icon-xs" aria-label={`Agendar: ${column.label}`} onClick={() => column.onCreate!('08:00')}>
                <Plus />
              </Button>
            )}
          </div>
        ))}

        {/* Hour labels */}
        <div className="relative" style={{ height }} aria-hidden>
          {hours.map((h) => (
            <span
              key={h}
              className="absolute right-2 -translate-y-1/2 text-[11px] text-muted-foreground tabular-nums"
              style={{ top: (h - start) * PX_PER_MINUTE }}
            >
              {h === start ? '' : hhmm(h)}
            </span>
          ))}
        </div>

        {/* Columns */}
        {columns.map((column) => (
          <section
            key={column.key}
            aria-label={column.label}
            className={cn('relative border-l', column.highlight && 'bg-primary/[0.03]')}
            style={{ height }}
          >
            {/* Hour lines; clicking an empty area schedules at that half hour */}
            <div
              className={cn('absolute inset-0', column.onCreate && 'cursor-copy')}
              style={{
                backgroundImage: `repeating-linear-gradient(to bottom, var(--border) 0 1px, transparent 1px ${60 * PX_PER_MINUTE}px)`,
              }}
              onClick={createAt(column)}
              title={column.onCreate ? 'Clique para agendar neste horário' : undefined}
            />
            {isToday(column.key) && nowMinutes >= start && nowMinutes <= end && (
              <div
                className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-destructive"
                style={{ top: (nowMinutes - start) * PX_PER_MINUTE }}
                aria-hidden
              >
                <span className="absolute -top-1 -left-1 size-2.5 rounded-full bg-destructive" />
              </div>
            )}
            <ul>
              {place(column.items, start).map(({ appointment: a, top, height: h, lane, lanes }) => (
                <li
                  key={a.id}
                  className="absolute z-10 px-0.5"
                  style={{ top, height: h, left: `${(lane / lanes) * 100}%`, width: `${100 / lanes}%` }}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(a)}
                    className={cn(
                      'h-full w-full overflow-hidden rounded-md border border-l-4 px-1.5 py-1 text-left text-xs leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                      statusStyle[a.status],
                    )}
                  >
                    <span className="font-semibold tabular-nums">{localTime(a.startsAt)}</span>{' '}
                    <span className="font-mono">{formatPlate(a.vehiclePlate)}</span>
                    <span className="block truncate">{a.description}</span>
                    {showMechanic && <span className="block truncate text-muted-foreground">{a.mechanicName ?? 'Mecânico a definir'}</span>}
                    {a.status !== 'Scheduled' && <span className="block font-medium">{appointmentStatusLabels[a.status]}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
