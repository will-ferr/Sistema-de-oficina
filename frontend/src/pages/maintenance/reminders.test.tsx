import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { adminUser, renderApp } from '@/test/render'
import { server } from '@/test/server'
import type { MaintenanceReminder } from '@/types/workOrders'
import { whatsAppUrl } from '@/utils/whatsapp'

const reminder: MaintenanceReminder = {
  vehicleId: 'v1', plate: 'ABC1D23', brand: 'Fiat', model: 'Argo', currentMileage: 60200, customerId: 'c1',
  customerName: 'Maria Oliveira', contactPhone: '11987654321', serviceOfferingId: 's1', serviceName: 'Troca de óleo',
  lastDate: '2026-03-10', lastMileage: 50100, dueMileage: 60100, dueDate: '2026-09-10', status: 'Due',
}

describe('maintenance reminders', () => {
  it('lists due services with a ready WhatsApp message', async () => {
    server.use(
      http.get('/api/maintenance/reminders', () => HttpResponse.json([reminder])),
      http.get('/api/workshop', () => HttpResponse.json({ name: 'Oficina do João', document: null, phone: null, address: null })),
    )
    renderApp('/revisoes', adminUser)

    expect(await screen.findByText('Troca de óleo')).toBeInTheDocument()
    expect(screen.getByText('Vencida')).toBeInTheDocument()
    expect(screen.getByText('60.100 km ou 10/09/2026')).toBeInTheDocument()

    const link = await screen.findByRole('link', { name: /Lembrar cliente/ })
    const url = new URL(link.getAttribute('href')!)
    expect(url.origin + url.pathname).toBe('https://wa.me/5511987654321')
    expect(url.searchParams.get('text')).toBe(
      'Olá, Maria! Aqui é da Oficina do João. Pelo histórico do seu Fiat Argo (placa ABC1D23), está na hora de: Troca de óleo. Quer agendar um horário?',
    )
    expect(link).toHaveAttribute('target', '_blank')
  })
})

describe('whatsapp links', () => {
  it('adds the Brazilian country code only when missing', () => {
    expect(whatsAppUrl('(11) 98765-4321', 'oi')).toBe('https://wa.me/5511987654321?text=oi')
    expect(whatsAppUrl('5511987654321', 'oi')).toBe('https://wa.me/5511987654321?text=oi')
  })
})
