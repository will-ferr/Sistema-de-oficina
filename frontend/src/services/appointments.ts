import type { WorkOrderDetails } from '@/types/workOrders'
import { api } from './api'
import { cleanParams } from './registry'

export type AppointmentStatus = 'Scheduled' | 'CheckedIn' | 'Canceled' | 'NoShow'

export interface Appointment {
  id: string
  customerId: string
  customerName: string
  customerPhone: string
  customerWhatsApp: string | null
  vehicleId: string
  vehiclePlate: string
  vehicleDescription: string
  mechanicId: string | null
  mechanicName: string | null
  startsAt: string
  endsAt: string
  durationMinutes: number
  description: string
  status: AppointmentStatus
  workOrderId: string | null
  cancelReason: string | null
}

export interface AppointmentInput {
  customerId: string
  vehicleId: string
  mechanicId: string | null
  startsAt: string
  durationMinutes: number
  description: string
}

export const appointmentStatusLabels: Record<AppointmentStatus, string> = {
  Scheduled: 'Agendado',
  CheckedIn: 'Chegou',
  Canceled: 'Cancelado',
  NoShow: 'Não compareceu',
}

const base = '/api/appointments'
const data = <T,>(r: { data: T }) => r.data

export const appointmentsService = {
  list: (from: string, to: string, mechanicId?: string) =>
    api.get<Appointment[]>(base, { params: cleanParams({ from, to, mechanicId }) }).then(data),
  create: (input: AppointmentInput) => api.post<Appointment>(base, input).then(data),
  update: (id: string, input: AppointmentInput) => api.put<Appointment>(`${base}/${id}`, input).then(data),
  cancel: (id: string, reason: string) => api.post<Appointment>(`${base}/${id}/cancel`, { reason }).then(data),
  noShow: (id: string) => api.post<Appointment>(`${base}/${id}/no-show`).then(data),
  checkIn: (id: string, entryMileage: number, reportedProblem: string | null) =>
    api.post<WorkOrderDetails>(`${base}/${id}/check-in`, { entryMileage, reportedProblem }).then(data),
}

// ---- Dates (the workshop runs on Brasília time; Brazil has no daylight saving time since 2019) ----

const BRAZIL_OFFSET = '-03:00'
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' })
const timeFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })

/** yyyy-mm-dd of an instant, in Brasília time. */
export const localDay = (iso: string) => dayFormat.format(new Date(iso))
export const localTime = (iso: string) => timeFormat.format(new Date(iso))
/** Instant of a local date + time typed in the form. */
export const toInstant = (date: string, time: string) => `${date}T${time}:00${BRAZIL_OFFSET}`

export function addDays(day: string, days: number) {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Monday of the week of the given day. */
export function startOfWeek(day: string) {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay() // 0 = Sunday
  return addDays(day, weekday === 0 ? -6 : 1 - weekday)
}
