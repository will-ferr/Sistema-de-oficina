import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, ClipboardCheck, Pencil, UserX } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { CustomerPicker, type PickedCustomer } from '@/components/shared/CustomerPicker'
import { FormField } from '@/components/shared/FormField'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { WhatsAppButton } from '@/components/shared/WhatsAppButton'
import { useWorkshop } from '@/hooks/useWorkshop'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/contexts/useAuth'
import { appointmentsService, appointmentStatusLabels, localDay, localTime, toInstant, type Appointment } from '@/services/appointments'
import { customersService, employeesService } from '@/services/registry'
import { formatDate, formatPlate, todayIso } from '@/utils/format'
import { notifyError } from '@/utils/form'
import { Permissions } from '@/utils/permissions'

const durations = [30, 60, 90, 120, 180, 240, 360, 480]
const durationLabel = (m: number) => (m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60} min`)

function useInvalidateAgenda() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: ['appointments'] })
}

/** New appointment, or rescheduling of an existing one (customer and vehicle stay fixed). */
export function AppointmentFormDialog({
  appointment,
  initialDay,
  initialTime = '08:00',
  initialMechanicId = '',
  onClose,
}: {
  appointment: Appointment | null
  initialDay: string
  /** Slot clicked on the agenda grid. */
  initialTime?: string
  initialMechanicId?: string
  onClose: () => void
}) {
  const invalidate = useInvalidateAgenda()
  const [customer, setCustomer] = useState<PickedCustomer | null>(
    appointment ? { id: appointment.customerId, name: appointment.customerName } : null,
  )
  const [vehicleId, setVehicleId] = useState(appointment?.vehicleId ?? '')
  const [mechanicId, setMechanicId] = useState(appointment?.mechanicId ?? initialMechanicId)
  const [date, setDate] = useState(appointment ? localDay(appointment.startsAt) : initialDay)
  const [time, setTime] = useState(appointment ? localTime(appointment.startsAt) : initialTime)
  const [duration, setDuration] = useState(appointment?.durationMinutes ?? 60)
  const [description, setDescription] = useState(appointment?.description ?? '')

  const details = useQuery({
    queryKey: ['customer', customer?.id],
    queryFn: () => customersService.get(customer!.id),
    enabled: !!customer && !appointment,
  })
  const mechanics = useQuery({
    queryKey: ['employees', 'options'],
    queryFn: () => employeesService.list({ status: 'Active', pageSize: 100 }),
  })

  const valid = customer && vehicleId && date && time && description.trim()
  const save = useMutation({
    mutationFn: () => {
      const input = {
        customerId: customer!.id,
        vehicleId,
        mechanicId: mechanicId || null,
        startsAt: toInstant(date, time),
        durationMinutes: duration,
        description,
      }
      return appointment ? appointmentsService.update(appointment.id, input) : appointmentsService.create(input)
    },
    onSuccess: () => {
      toast.success(appointment ? 'Agendamento atualizado.' : 'Horário agendado.')
      void invalidate()
      onClose()
    },
    onError: notifyError,
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{appointment ? 'Remarcar' : 'Novo agendamento'}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Cliente" htmlFor="apptCustomer" required className="sm:col-span-2">
            <CustomerPicker
              id="apptCustomer"
              value={customer}
              disabled={!!appointment}
              onChange={(c) => {
                setCustomer(c)
                setVehicleId('')
              }}
            />
          </FormField>
          {appointment ? (
            <p className="text-sm sm:col-span-2">
              Veículo: <strong>{formatPlate(appointment.vehiclePlate)}</strong> · {appointment.vehicleDescription}
            </p>
          ) : (
            <FormField label="Veículo" htmlFor="apptVehicle" required className="sm:col-span-2">
              <NativeSelect id="apptVehicle" value={vehicleId} disabled={!customer} onChange={(e) => setVehicleId(e.target.value)}>
                <option value="">{customer ? 'Selecione…' : 'Selecione o cliente primeiro'}</option>
                {details.data?.vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {formatPlate(v.plate)} · {v.brand} {v.model}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          )}
          <FormField label="Data" htmlFor="apptDate" required>
            <Input id="apptDate" type="date" min={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} />
          </FormField>
          <FormField label="Horário" htmlFor="apptTime" required>
            <Input id="apptTime" type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} />
          </FormField>
          <FormField label="Duração" htmlFor="apptDuration" required>
            <NativeSelect id="apptDuration" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              {durations.map((d) => (
                <option key={d} value={d}>
                  {durationLabel(d)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Mecânico" htmlFor="apptMechanic">
            <NativeSelect id="apptMechanic" value={mechanicId} onChange={(e) => setMechanicId(e.target.value)}>
              <option value="">A definir</option>
              {mechanics.data?.items.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Serviço" htmlFor="apptDescription" required className="sm:col-span-2">
            <Textarea
              id="apptDescription"
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: revisão dos 30 mil km"
            />
          </FormField>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!valid || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function AppointmentDetailsDialog({
  appointment,
  onEdit,
  onClose,
}: {
  appointment: Appointment
  onEdit: () => void
  onClose: () => void
}) {
  const { can } = useAuth()
  const workshop = useWorkshop()
  const navigate = useNavigate()
  const invalidate = useInvalidateAgenda()
  const [mode, setMode] = useState<'view' | 'check-in' | 'cancel'>('view')
  const [mileage, setMileage] = useState('')
  const [reason, setReason] = useState('')
  const canManage = can(Permissions.workOrdersManage)
  const scheduled = appointment.status === 'Scheduled'

  const done = (message: string) => {
    toast.success(message)
    void invalidate()
    onClose()
  }
  const checkIn = useMutation({
    mutationFn: () => appointmentsService.checkIn(appointment.id, Number(mileage), null),
    onSuccess: (order) => {
      void invalidate()
      toast.success('Ordem de serviço aberta.')
      navigate(`/ordens-servico/${order.id}`)
    },
    onError: notifyError,
  })
  const cancel = useMutation({
    mutationFn: () => appointmentsService.cancel(appointment.id, reason),
    onSuccess: () => done('Agendamento cancelado.'),
    onError: notifyError,
  })
  const noShow = useMutation({
    mutationFn: () => appointmentsService.noShow(appointment.id),
    onSuccess: () => done('Falta registrada.'),
    onError: notifyError,
  })
  const [openedAt] = useState(Date.now)
  const started = Date.parse(appointment.startsAt) <= openedAt

  const confirmation =
    `Olá, ${appointment.customerName.split(' ')[0]}! Aqui é da ${workshop.name}. Confirmando o horário do seu ${appointment.vehicleDescription} ` +
    `(placa ${formatPlate(appointment.vehiclePlate)}) em ${formatDate(localDay(appointment.startsAt))} às ${localTime(appointment.startsAt)}: ${appointment.description}. ` +
    `Podemos confirmar?`

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {localTime(appointment.startsAt)} · {formatPlate(appointment.vehiclePlate)}
          </DialogTitle>
          <DialogDescription>
            {formatDate(localDay(appointment.startsAt))}, {durationLabel(appointment.durationMinutes)} ·{' '}
            {appointmentStatusLabels[appointment.status]}
          </DialogDescription>
        </DialogHeader>
        <dl className="grid gap-2 text-sm">
          <div>
            <dt className="inline text-muted-foreground">Cliente: </dt>
            <dd className="inline">
              <Link to={`/clientes/${appointment.customerId}`} className="hover:underline">
                {appointment.customerName}
              </Link>
            </dd>
          </div>
          <div>
            <dt className="inline text-muted-foreground">Veículo: </dt>
            <dd className="inline">{appointment.vehicleDescription}</dd>
          </div>
          <div>
            <dt className="inline text-muted-foreground">Mecânico: </dt>
            <dd className="inline">{appointment.mechanicName ?? 'A definir'}</dd>
          </div>
          <div>
            <dt className="inline text-muted-foreground">Serviço: </dt>
            <dd className="inline">{appointment.description}</dd>
          </div>
          {appointment.cancelReason && (
            <div>
              <dt className="inline text-muted-foreground">Motivo: </dt>
              <dd className="inline">{appointment.cancelReason}</dd>
            </div>
          )}
          {appointment.workOrderId && (
            <div>
              <Link to={`/ordens-servico/${appointment.workOrderId}`} className="font-medium text-primary hover:underline">
                Abrir ordem de serviço
              </Link>
            </div>
          )}
        </dl>

        {mode === 'check-in' && (
          <FormField label="Quilometragem de entrada" htmlFor="checkInKm" required>
            <Input id="checkInKm" type="number" min={0} autoFocus value={mileage} onChange={(e) => setMileage(e.target.value)} />
          </FormField>
        )}
        {mode === 'cancel' && (
          <FormField label="Motivo do cancelamento" htmlFor="cancelReason" required>
            <Input id="cancelReason" autoFocus maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>
        )}

        <DialogFooter className="flex-wrap gap-2">
          {mode === 'view' && scheduled && canManage && (
            <>
              <WhatsAppButton
                size="sm"
                phone={appointment.customerWhatsApp ?? appointment.customerPhone}
                label="Confirmar"
                message={confirmation}
              />
              <Button size="sm" variant="outline" onClick={onEdit}>
                <Pencil aria-hidden /> Remarcar
              </Button>
              {started && (
                <Button size="sm" variant="outline" disabled={noShow.isPending} onClick={() => noShow.mutate()}>
                  <UserX aria-hidden /> Faltou
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setMode('cancel')}>
                <Ban aria-hidden /> Cancelar
              </Button>
              <Button size="sm" onClick={() => setMode('check-in')}>
                <ClipboardCheck aria-hidden /> Chegou: abrir OS
              </Button>
            </>
          )}
          {mode === 'check-in' && (
            <>
              <Button variant="outline" onClick={() => setMode('view')}>
                Voltar
              </Button>
              <Button disabled={mileage === '' || Number(mileage) < 0 || checkIn.isPending} onClick={() => checkIn.mutate()}>
                Abrir ordem de serviço
              </Button>
            </>
          )}
          {mode === 'cancel' && (
            <>
              <Button variant="outline" onClick={() => setMode('view')}>
                Voltar
              </Button>
              <Button variant="destructive" disabled={!reason.trim() || cancel.isPending} onClick={() => cancel.mutate()}>
                Cancelar agendamento
              </Button>
            </>
          )}
          {mode === 'view' && (!scheduled || !canManage) && (
            <Button variant="outline" onClick={onClose}>
              Fechar
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
