import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

/**
 * Shared MSW server; each test registers the handlers it needs with server.use(...).
 * The defaults below answer requests every page may make in the background.
 */
export const server = setupServer(
  http.get('/api/workshop', () => HttpResponse.json({ name: 'Oficina Teste', document: null, phone: null, address: null })),
  http.get('/api/maintenance/reminders', () => HttpResponse.json([])),
  http.get('/api/work-orders/:id/inspection', () =>
    HttpResponse.json({
      fuelLevel: null,
      presentItems: [],
      damages: null,
      belongings: null,
      inspectedBy: null,
      updatedAt: null,
      checklistItems: [],
    }),
  ),
  http.get('/api/work-orders/:id/photos', () => HttpResponse.json([])),
)
