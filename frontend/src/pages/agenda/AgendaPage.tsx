import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ErrorState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/contexts/useAuth'
import { useTabParam } from '@/hooks/useListState'
import { useIsPhone } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/utils'
import { employeesService } from '@/services/registry'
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
import { TimeGrid, type GridColumn } from './TimeGrid'

const weekdayNames = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const weekdayLong = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
/** Hours available per mechanic in a week, used for the occupancy bar. */
const WEEKLY_HOURS = 44
const UNASSIGNED = 'sem-mecanico'

const listStatusStyle: Record<Appointment['status'], string> = {
  Scheduled: 'border-l-primary',
  CheckedIn: 'border-l-emerald-600 bg-muted/50',
  Canceled: 'border-l-muted-foreground bg-muted/50 line-through',
  NoShow: 'border-l-destructive bg-muted/50',
}

const ddmm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`
const weekdayIndex = (day: string) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7
const active = (a: Appointment) => a.status === 'Scheduled' || a.status === 'CheckedIn'

interface NewAppointment {
  day: string
  time?: string
  mechanicId?: string
}

export function AgendaPage() {
  const { can } = useAuth()
  const isPhone = useIsPhone()
  const canSchedule = can(Permissions.workOrdersManage)
  const today = todayIso()
  const [view, setView] = useTabParam('semana', 'visao')
  const dayView = view === 'dia' && !isPhone
  const [anchor, setAnchor] = useState(today)
  const [creating, setCreating] = useState<NewAppointment | null>(null)
  const [selected, setSelected] = useState<Appointment | null>(null)
  const [editing, setEditing] = useState<Appointment | null>(null)

  const weekStart = startOfWeek(anchor)
  const from = dayView ? anchor : weekStart
  const to = dayView ? anchor : addDays(weekStart, 6)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  const query = useQuery({ queryKey: ['appointments', from, to], queryFn: () => appointmentsService.list(from, to) })
  // Day view: one column per mechanic. Without access to the staff list, the agenda's own mechanics are used.
  const staff = useQuery({
    queryKey: ['employees', 'options'],
    queryFn: () => employeesService.list({ status: 'Active', pageSize: 100 }),
    enabled: dayView && can(Permissions.employeesView),
  })

  const byDay = useMemo(() => {
    const map = new Map<string, Appointment[]>()
    for (const a of query.data ?? []) map.set(localDay(a.startsAt), [...(map.get(localDay(a.startsAt)) ?? []), a])
    return map
  }, [query.data])

  const occupancy = useMemo(() => {
    const map = new Map<string, number>()
    for (const a of query.data ?? [])
      if (a.mechanicName && active(a)) map.set(a.mechanicName, (map.get(a.mechanicName) ?? 0) + a.durationMinutes)
    return [...map.entries()].sort((a, b) => b[1] - a[1])
  }, [query.data])

  const canCreateOn = (day: string) => canSchedule && day >= today
  const step = dayView ? 1 : 7
  const label = dayView
    ? `${weekdayLong[weekdayIndex(anchor)]}, ${ddmm(anchor)}/${anchor.slice(0, 4)}`
    : `${ddmm(weekStart)} a ${ddmm(addDays(weekStart, 6))}/${addDays(weekStart, 6).slice(0, 4)}`

  const columns = ((): GridColumn[] => {
    const items = query.data ?? []
    if (!dayView)
      return days.map((day, i) => ({
        key: day,
        label: `${weekdayNames[i]} ${ddmm(day)}`,
        title: weekdayNames[i],
        subtitle: day.slice(8, 10),
        highlight: day === today,
        items: byDay.get(day) ?? [],
        onCreate: canCreateOn(day) ? (time: string) => setCreating({ day, time }) : undefined,
      }))

    const mechanics = new Map<string, string>()
    for (const e of staff.data?.items ?? []) if (/mec/i.test(`${e.position} ${e.specialty ?? ''}`)) mechanics.set(e.id, e.name)
    for (const a of items) if (a.mechanicId && a.mechanicName) mechanics.set(a.mechanicId, a.mechanicName)
    const unassigned = items.filter((a) => !a.mechanicId)
    const mechanicColumns: GridColumn[] = [...mechanics.entries()]
      .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
      .map(([id, name]) => {
        const own = items.filter((a) => a.mechanicId === id)
        const minutes = own.filter(active).reduce((sum, a) => sum + a.durationMinutes, 0)
        return {
          key: id,
          label: name,
          title: name,
          subtitle: minutes ? `${(minutes / 60).toLocaleString('pt-BR')} h agendadas` : 'Livre',
          items: own,
          onCreate: canCreateOn(anchor) ? (time: string) => setCreating({ day: anchor, time, mechanicId: id }) : undefined,
        }
      })
    return [
      ...mechanicColumns,
      ...(unassigned.length > 0 || mechanicColumns.length === 0
        ? [
            {
              key: UNASSIGNED,
              label: 'Mecânico a definir',
              title: 'A definir',
              subtitle: `${unassigned.length} ${unassigned.length === 1 ? 'agendamento' : 'agendamentos'}`,
              items: unassigned,
              onCreate: canCreateOn(anchor) ? (time: string) => setCreating({ day: anchor, time }) : undefined,
            },
          ]
        : []),
    ]
  })()

  return (
    <>
      <PageHeader
        title="Agenda"
        description="Horários de entrada dos veículos e ocupação dos mecânicos."
        actions={
          canSchedule && (
            <Button aria-keyshortcuts="n" onClick={() => setCreating({ day: anchor < today ? today : anchor })}>
              <Plus aria-hidden /> Agendar
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={dayView ? 'Dia anterior' : 'Semana anterior'}
          onClick={() => setAnchor(addDays(anchor, -step))}
        >
          <ChevronLeft />
        </Button>
        <span className="min-w-44 text-center text-sm font-medium" aria-live="polite">
          {label}
        </span>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={dayView ? 'Próximo dia' : 'Próxima semana'}
          onClick={() => setAnchor(addDays(anchor, step))}
        >
          <ChevronRight />
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setAnchor(today)}>
          Hoje
        </Button>
        {!isPhone && (
          <Tabs value={dayView ? 'dia' : 'semana'} onValueChange={(value) => setView(String(value))} className="ml-auto">
            <TabsList aria-label="Visualização da agenda">
              <TabsTrigger value="semana">Semana</TabsTrigger>
              <TabsTrigger value="dia">Dia por mecânico</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
      </div>

      {!dayView && occupancy.length > 0 && (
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
      {query.data &&
        (isPhone ? (
          <WeekList
            days={days}
            today={today}
            byDay={byDay}
            canCreateOn={canCreateOn}
            onCreate={(day) => setCreating({ day })}
            onSelect={setSelected}
          />
        ) : (
          <TimeGrid
            columns={columns}
            onSelect={setSelected}
            showMechanic={!dayView}
            isToday={(key) => (dayView ? anchor === today : key === today)}
          />
        ))}

      {creating && (
        <AppointmentFormDialog
          appointment={null}
          initialDay={creating.day}
          initialTime={creating.time}
          initialMechanicId={creating.mechanicId}
          onClose={() => setCreating(null)}
        />
      )}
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

/** Phone: the week as a list of days (a time grid does not fit a narrow screen). */
function WeekList({
  days,
  today,
  byDay,
  canCreateOn,
  onCreate,
  onSelect,
}: {
  days: string[]
  today: string
  byDay: Map<string, Appointment[]>
  canCreateOn: (day: string) => boolean
  onCreate: (day: string) => void
  onSelect: (appointment: Appointment) => void
}) {
  return (
    <div className="grid gap-3">
      {days.map((day, i) => {
        const items = byDay.get(day) ?? []
        return (
          <section
            key={day}
            aria-label={`${weekdayNames[i]} ${ddmm(day)}`}
            className={cn('rounded-lg border bg-card p-2', day === today && 'ring-2 ring-primary/40')}
          >
            <header className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground uppercase">
                {weekdayNames[i]} <span className="text-foreground">{day.slice(8, 10)}</span>
              </span>
              {canCreateOn(day) && (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Agendar: ${weekdayNames[i]} ${ddmm(day)}`}
                  onClick={() => onCreate(day)}
                >
                  <Plus />
                </Button>
              )}
            </header>
            {items.length === 0 ? (
              <p className="px-1 pb-1 text-xs text-muted-foreground">Nenhum horário marcado.</p>
            ) : (
              <ul className="grid gap-1.5">
                {items.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(a)}
                      className={cn(
                        'w-full rounded-md border border-l-4 bg-background px-2 py-1.5 text-left text-xs hover:bg-muted/60',
                        listStatusStyle[a.status],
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
            )}
          </section>
        )
      })}
    </div>
  )
}
