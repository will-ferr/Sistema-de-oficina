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
  // First-run guide on the dashboard counts records with pageSize=1: by default the workshop is already set up.
  ...['/api/services', '/api/employees', '/api/products', '/api/vehicles', '/api/work-orders'].map((path) =>
    http.get(path, ({ request }) =>
      new URL(request.url).searchParams.get('pageSize') === '1'
        ? HttpResponse.json({ items: [], page: 1, pageSize: 1, totalCount: 1, totalPages: 1 })
        : undefined,
    ),
  ),
)
