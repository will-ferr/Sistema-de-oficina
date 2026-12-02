import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { addDays, startOfWeek, toInstant, type Appointment } from '@/services/appointments'
import { adminUser, renderApp } from '@/test/render'
import { server } from '@/test/server'
import { todayIso } from '@/utils/format'

const monday = startOfWeek(todayIso())

const appointment: Appointment = {
  id: 'a1',
  customerId: 'c1',
  customerName: 'Maria Oliveira',
  customerPhone: '11987654321',
  customerWhatsApp: null,
  vehicleId: 'v1',
  vehiclePlate: 'ABC1D23',
  vehicleDescription: 'Fiat Argo',
  mechanicId: 'm1',
  mechanicName: 'Carlos Souza',
  startsAt: toInstant(addDays(monday, 2), '09:00'),
  endsAt: toInstant(addDays(monday, 2), '11:00'),
  durationMinutes: 120,
  description: 'Revisão dos 30 mil',
  status: 'Scheduled',
  workOrderId: null,
  cancelReason: null,
}

describe('agenda', () => {
  it('shows the week with appointments and mechanic occupancy', async () => {
    server.use(http.get('/api/appointments', () => HttpResponse.json([appointment])))
    renderApp('/agenda', adminUser)

    const day = await screen.findByRole('region', { name: new RegExp(`^Qua ${addDays(monday, 2).slice(8, 10)}`) })
    expect(await within(day).findByText('09:00')).toBeInTheDocument()
    expect(within(day).getByText('Revisão dos 30 mil')).toBeInTheDocument()

    const occupancy = screen.getByRole('region', { name: 'Ocupação dos mecânicos' })
    expect(within(occupancy).getByText('Carlos Souza')).toBeInTheDocument()
    expect(within(occupancy).getByText(/2 h/)).toBeInTheDocument()
  })

  it('checks the vehicle in and opens the work order', async () => {
    let mileage: number | undefined
    server.use(
      http.get('/api/appointments', () => HttpResponse.json([appointment])),
      http.post('/api/appointments/a1/check-in', async ({ request }) => {
        mileage = ((await request.json()) as { entryMileage: number }).entryMileage
        return HttpResponse.json({ id: 'o9' })
      }),
      http.get('/api/work-orders/o9', () => HttpResponse.json({ detail: 'x' }, { status: 404 })),
    )
    renderApp('/agenda', adminUser)

    await userEvent.click(await screen.findByRole('button', { name: /ABC1D23/ }))
    await userEvent.click(await screen.findByRole('button', { name: /Chegou: abrir OS/ }))
    await userEvent.type(screen.getByLabelText(/Quilometragem de entrada/), '31000')
    await userEvent.click(screen.getByRole('button', { name: 'Abrir ordem de serviço' }))

    expect(await screen.findByText('Ordem de serviço aberta.')).toBeInTheDocument()
    expect(mileage).toBe(31000)
  })
})

describe('agenda dates', () => {
  it('starts weeks on Monday and uses Brasília time', () => {
    expect(startOfWeek('2026-11-22')).toBe('2026-11-16') // Sunday -> previous Monday
    expect(startOfWeek('2026-11-16')).toBe('2026-11-16')
    expect(toInstant('2026-11-20', '08:30')).toBe('2026-11-20T08:30:00-03:00')
  })
})
