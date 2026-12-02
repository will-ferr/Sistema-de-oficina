import { useQuery } from '@tanstack/react-query'
import { CardList } from '@/components/shared/CardList'
import { useIsPhone } from '@/hooks/useMediaQuery'
import { AlertTriangle, Clock } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState, ErrorState, LoadingRows } from '@/components/shared/PageStates'
import { WhatsAppButton } from '@/components/shared/WhatsAppButton'
import { useWorkshop } from '@/hooks/useWorkshop'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { workOrdersService } from '@/services/workOrders'
import type { MaintenanceReminder } from '@/types/workOrders'
import { formatDate, formatNumber, formatPlate } from '@/utils/format'
import { messages } from '@/utils/whatsapp'

function ReminderBadge({ reminder }: { reminder: MaintenanceReminder }) {
  const due = reminder.status === 'Due'
  const Icon = due ? AlertTriangle : Clock
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        due
          ? 'bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200'
          : 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200',
      )}
    >
      <Icon className="size-3" aria-hidden /> {due ? 'Vencida' : 'Próxima'}
    </span>
  )
}

function dueText(r: MaintenanceReminder) {
  const parts = []
  if (r.dueMileage !== null) parts.push(`${formatNumber(r.dueMileage)} km`)
  if (r.dueDate !== null) parts.push(formatDate(r.dueDate))
  return parts.join(' ou ')
}

/** Preventive maintenance due or coming soon: of one vehicle, or of the whole workshop. */
export function RemindersTable({ vehicleId }: { vehicleId?: string }) {
  const workshop = useWorkshop()
  const isPhone = useIsPhone()
  const query = useQuery({
    queryKey: ['maintenance-reminders', vehicleId ?? 'all'],
    queryFn: () => workOrdersService.reminders(vehicleId),
  })

  if (query.isPending) return <LoadingRows rows={3} />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  if (query.data.length === 0)
    return (
      <EmptyState
        title="Nenhuma revisão vencida ou próxima"
        description="Os lembretes usam o intervalo recomendado de cada serviço do catálogo e as ordens de serviço entregues."
      />
    )

  const remind = (r: MaintenanceReminder, iconOnly = false) => (
    <WhatsAppButton
      size="sm"
      iconOnly={iconOnly}
      phone={r.contactPhone}
      label={iconOnly ? `Lembrar ${r.customerName} pelo WhatsApp` : 'Lembrar cliente'}
      message={messages.maintenanceReminder({
        workshop: workshop.name,
        customer: r.customerName,
        brand: r.brand,
        model: r.model,
        plate: r.plate,
        service: r.serviceName,
      })}
    />
  )

  if (isPhone)
    return (
      <CardList
        label="Revisões"
        rows={query.data.map((r) => ({
          id: `${r.vehicleId}-${r.serviceOfferingId}`,
          to: vehicleId ? undefined : `/veiculos/${r.vehicleId}`,
          title: vehicleId ? r.serviceName : <span className="font-mono">{formatPlate(r.plate)}</span>,
          details: vehicleId ? [dueText(r)] : [r.serviceName, `${r.brand} ${r.model} · ${r.customerName}`, dueText(r)],
          badge: <ReminderBadge reminder={r} />,
          actions: r.contactPhone ? remind(r, true) : undefined,
        }))}
      />
    )

  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            {!vehicleId && <TableHead>Veículo</TableHead>}
            <TableHead>Serviço</TableHead>
            <TableHead>Situação</TableHead>
            <TableHead className="hidden md:table-cell">Última vez</TableHead>
            <TableHead className="hidden sm:table-cell">Previsto para</TableHead>
            <TableHead className="text-right">
              <span className="sr-only">Ações</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {query.data.map((r) => (
            <TableRow key={`${r.vehicleId}-${r.serviceOfferingId}`}>
              {!vehicleId && (
                <TableCell>
                  <Link to={`/veiculos/${r.vehicleId}`} className="font-mono text-sm font-semibold hover:underline">
                    {formatPlate(r.plate)}
                  </Link>
                  <span className="block text-xs text-muted-foreground">
                    {r.brand} {r.model} · {r.customerName}
                  </span>
                </TableCell>
              )}
              <TableCell className="font-medium">{r.serviceName}</TableCell>
              <TableCell>
                <ReminderBadge reminder={r} />
              </TableCell>
              <TableCell className="hidden text-muted-foreground md:table-cell">
                {formatDate(r.lastDate)} · {formatNumber(r.lastMileage)} km
              </TableCell>
              <TableCell className="hidden sm:table-cell">{dueText(r)}</TableCell>
              <TableCell className="text-right">{remind(r)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
