import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ErrorState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/useAuth'
import { cn } from '@/lib/utils'
import {
  addDays,
  appointmentsService,
  appointmentStatusLabels,
  localDay,
  localTime,
  startOfWeek,
  type Appointment,
} from '@/services/appointments'
import { formatPlate, todayIso } from '@/utils/format'
import { Permissions } from '@/utils/permissions'
import { AppointmentDetailsDialog, AppointmentFormDialog } from './AppointmentDialogs'

const weekdayNames = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
/** Hours available per mechanic in a week, used for the occupancy bar. */
const WEEKLY_HOURS = 44

const statusStyle: Record<Appointment['status'], string> = {
  Scheduled: 'border-l-primary',
  CheckedIn: 'border-l-emerald-600 bg-muted/50',
  Canceled: 'border-l-muted-foreground bg-muted/50 line-through',
  NoShow: 'border-l-destructive bg-muted/50',
}

export function AgendaPage() {
  const { can } = useAuth()
  const today = todayIso()
  const [weekStart, setWeekStart] = useState(() => startOfWeek(today))
  const [creatingOn, setCreatingOn] = useState<string | null>(null)
  const [selected, setSelected] = useState<Appointment | null>(null)
  const [editing, setEditing] = useState<Appointment | null>(null)
  const weekEnd = addDays(weekStart, 6)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  const query = useQuery({ queryKey: ['appointments', weekStart], queryFn: () => appointmentsService.list(weekStart, weekEnd) })

  const byDay = useMemo(() => {
    const map = new Map<string, Appointment[]>()
    for (const a of query.data ?? []) map.set(localDay(a.startsAt), [...(map.get(localDay(a.startsAt)) ?? []), a])
    return map
  }, [query.data])

  const occupancy = useMemo(() => {
    const map = new Map<string, number>()
    for (const a of query.data ?? [])
      if (a.mechanicName && (a.status === 'Scheduled' || a.status === 'CheckedIn'))
        map.set(a.mechanicName, (map.get(a.mechanicName) ?? 0) + a.durationMinutes)
    return [...map.entries()].sort((a, b) => b[1] - a[1])
  }, [query.data])

  const label = `${weekStart.slice(8, 10)}/${weekStart.slice(5, 7)} a ${weekEnd.slice(8, 10)}/${weekEnd.slice(5, 7)}/${weekEnd.slice(0, 4)}`

  return (
    <>
      <PageHeader
        title="Agenda"
        description="Horários de entrada dos veículos e ocupação dos mecânicos."
        actions={
          can(Permissions.workOrdersManage) && (
            <Button onClick={() => setCreatingOn(today < weekStart || today > weekEnd ? weekStart : today)}>
              <Plus aria-hidden /> Agendar
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon-sm" aria-label="Semana anterior" onClick={() => setWeekStart(addDays(weekStart, -7))}>
          <ChevronLeft />
        </Button>
        <span className="min-w-44 text-center text-sm font-medium">{label}</span>
        <Button variant="outline" size="icon-sm" aria-label="Próxima semana" onClick={() => setWeekStart(addDays(weekStart, 7))}>
          <ChevronRight />
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setWeekStart(startOfWeek(today))}>
          Hoje
        </Button>
      </div>

      {occupancy.length > 0 && (
        <section
          aria-label="Ocupação dos mecânicos"
          className="mb-4 grid gap-2 rounded-lg border bg-card p-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {occupancy.map(([name, minutes]) => {
            const percent = Math.min(100, Math.round((minutes / 60 / WEEKLY_HOURS) * 100))
            return (
              <div key={name} className="text-sm">
                <div className="flex justify-between">
                  <span>{name}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {(minutes / 60).toLocaleString('pt-BR')} h · {percent}%
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-muted" role="presentation">
                  <div className="h-1.5 rounded-full bg-primary" style={{ width: `${percent}%` }} />
                </div>
              </div>
            )
          })}
        </section>
      )}

      {query.isPending && <LoadingRows rows={6} />}
      {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
      {query.data && (
        <div className="grid gap-3 md:grid-cols-7">
          {days.map((day, i) => {
            const items = byDay.get(day) ?? []
            return (
              <section
                key={day}
                aria-label={`${weekdayNames[i]} ${day.slice(8, 10)}/${day.slice(5, 7)}`}
                className={cn('min-h-24 rounded-lg border bg-card p-2', day === today && 'ring-2 ring-primary/40')}
              >
                <header className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground uppercase">
                    {weekdayNames[i]} <span className="text-foreground">{day.slice(8, 10)}</span>
                  </span>
                  {can(Permissions.workOrdersManage) && day >= today && (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Agendar em ${day.slice(8, 10)}/${day.slice(5, 7)}`}
                      onClick={() => setCreatingOn(day)}
                    >
                      <Plus />
                    </Button>
                  )}
                </header>
                <ul className="grid gap-1.5">
                  {items.map((a) => (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => setSelected(a)}
                        className={cn(
                          'w-full rounded-md border border-l-4 bg-background px-2 py-1.5 text-left text-xs hover:bg-muted/60',
                          statusStyle[a.status],
                        )}
                      >
                        <span className="font-semibold tabular-nums">{localTime(a.startsAt)}</span>{' '}
                        <span className="font-mono">{formatPlate(a.vehiclePlate)}</span>
                        <span className="block truncate text-muted-foreground">{a.description}</span>
                        <span className="block truncate text-muted-foreground">{a.mechanicName ?? 'Mecânico a definir'}</span>
                        {a.status !== 'Scheduled' && <span className="block font-medium">{appointmentStatusLabels[a.status]}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}

      {creatingOn && <AppointmentFormDialog appointment={null} initialDay={creatingOn} onClose={() => setCreatingOn(null)} />}
      {editing && <AppointmentFormDialog appointment={editing} initialDay={localDay(editing.startsAt)} onClose={() => setEditing(null)} />}
      {selected && (
        <AppointmentDetailsDialog
          appointment={selected}
          onClose={() => setSelected(null)}
          onEdit={() => {
            setEditing(selected)
            setSelected(null)
          }}
        />
      )}
    </>
  )
}
