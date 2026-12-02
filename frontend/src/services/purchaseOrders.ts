import type { Paged } from '@/types/registry'
import { api } from './api'
import { downloadFile } from './quotes'
import { cleanParams, type ListParams } from './registry'

export type PurchaseOrderStatus = 'Draft' | 'Sent' | 'Received' | 'Canceled'

export interface PurchaseOrderItemInput {
  productId: string
  quantity: number
  unitCost: number
}

export interface PurchaseSuggestion {
  productId: string
  sku: string
  name: string
  unit: string
  quantityOnHand: number
  minimumStock: number
  suggestedQuantity: number
  unitCost: number
}

export interface PurchaseOrderListItem {
  id: string
  number: number
  status: PurchaseOrderStatus
  supplierId: string
  supplierName: string
  itemCount: number
  total: number
  expectedAt: string | null
  createdAt: string
}

export interface PurchaseOrderDetails {
  id: string
  number: number
  status: PurchaseOrderStatus
  supplierId: string
  supplierName: string
  supplierContact: string | null
  supplierPhone: string | null
  expectedAt: string | null
  notes: string | null
  total: number
  createdAt: string
  sentAt: string | null
  receivedAt: string | null
  canceledAt: string | null
  items: {
    productId: string
    description: string
    unit: string
    quantity: number
    unitCost: number
    total: number
    receivedQuantity: number | null
  }[]
}

export const purchaseStatusLabels: Record<PurchaseOrderStatus, string> = {
  Draft: 'Rascunho',
  Sent: 'Enviado',
  Received: 'Recebido',
  Canceled: 'Cancelado',
}

export const formatPurchaseNumber = (n: number) => `PC-${String(n).padStart(6, '0')}`

const base = '/api/purchase-orders'
const data = <T>(r: { data: T }) => r.data

export const purchaseOrdersService = {
  list: (params: ListParams) => api.get<Paged<PurchaseOrderListItem>>(base, { params: cleanParams(params) }).then(data),
  suggestions: (supplierId?: string) =>
    api.get<PurchaseSuggestion[]>(`${base}/suggestions`, { params: cleanParams({ supplierId }) }).then(data),
  get: (id: string) => api.get<PurchaseOrderDetails>(`${base}/${id}`).then(data),
  create: (input: { supplierId: string; expectedAt: string | null; notes: string | null; items: PurchaseOrderItemInput[] }) =>
    api.post<PurchaseOrderDetails>(base, input).then(data),
  send: (id: string) => api.post<PurchaseOrderDetails>(`${base}/${id}/send`).then(data),
  cancel: (id: string) => api.post<PurchaseOrderDetails>(`${base}/${id}/cancel`).then(data),
  receive: (
    id: string,
    input: { items: PurchaseOrderItemInput[]; expenseCategoryId: string | null; dueDate: string | null; installments: number },
  ) => api.post<PurchaseOrderDetails>(`${base}/${id}/receive`, input).then(data),
  downloadPdf: (id: string, number: number) => downloadFile(`${base}/${id}/pdf`, `${formatPurchaseNumber(number)}.pdf`),
}
