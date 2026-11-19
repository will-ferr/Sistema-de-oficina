import { api } from './api'

export type QuoteState = 'Pending' | 'Approved' | 'Rejected' | 'Expired' | 'Changed' | 'Unavailable'

export interface PublicQuote {
  workshopName: string
  workshopPhone: string | null
  number: number
  customerFirstName: string
  vehicle: string
  plate: string
  reportedProblem: string
  diagnosis: string | null
  items: { description: string; quantity: number; unitPrice: number; discount: number; total: number }[]
  subtotal: number
  discount: number
  total: number
  expiresAt: string
  state: QuoteState
}

/** Saves a file returned by the API (authenticated download). */
export async function downloadFile(url: string, fallbackName: string) {
  const response = await api.get<Blob>(url, { responseType: 'blob' })
  const disposition = String(response.headers['content-disposition'] ?? '')
  const fileName = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? fallbackName
  const objectUrl = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = fileName
  link.click()
  URL.revokeObjectURL(objectUrl)
}

export const quotesService = {
  downloadPdf: (workOrderId: string, number: number) =>
    downloadFile(`/api/work-orders/${workOrderId}/quote/pdf`, `orcamento-OS-${String(number).padStart(6, '0')}.pdf`),
  issueLink: (workOrderId: string) =>
    api.post<{ path: string; expiresAt: string }>(`/api/work-orders/${workOrderId}/quote/link`).then((r) => r.data),

  // Customer side (no login)
  get: (token: string) => api.get<PublicQuote>(`/api/public/quotes/${encodeURIComponent(token)}`).then((r) => r.data),
  publicPdfUrl: (token: string) => `${api.defaults.baseURL ?? ''}/api/public/quotes/${encodeURIComponent(token)}/pdf`,
  approve: (token: string) => api.post<PublicQuote>(`/api/public/quotes/${encodeURIComponent(token)}/approve`).then((r) => r.data),
  reject: (token: string, reason: string) =>
    api.post<PublicQuote>(`/api/public/quotes/${encodeURIComponent(token)}/reject`, { reason }).then((r) => r.data),
}
