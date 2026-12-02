import type { Product, ProductInput, StockMovement } from '@/types/inventory'
import type { Paged } from '@/types/registry'
import { api } from './api'
import { cleanParams, type ListParams } from './registry'

export const productsService = {
  list: (params: ListParams) => api.get<Paged<Product>>('/api/products', { params: cleanParams(params) }).then((r) => r.data),
  get: (id: string) => api.get<Product>(`/api/products/${id}`).then((r) => r.data),
  create: (input: ProductInput) => api.post<Product>('/api/products', input).then((r) => r.data),
  update: (id: string, input: ProductInput) => api.put<Product>(`/api/products/${id}`, input).then((r) => r.data),
  remove: (id: string) => api.delete(`/api/products/${id}`),
  entry: (id: string, body: { quantity: number; unitCost: number; supplierId: string | null; reason: string | null }) =>
    api.post<StockMovement>(`/api/products/${id}/stock/entry`, body).then((r) => r.data),
  purchase: (
    id: string,
    body: {
      quantity: number
      unitCost: number
      supplierId: string | null
      reason: string | null
      expenseCategoryId: string
      dueDate: string
      installments: number
    },
  ) => api.post<StockMovement>(`/api/products/${id}/stock/purchase`, body).then((r) => r.data),
  exit: (id: string, body: { quantity: number; reason: string }) =>
    api.post<StockMovement>(`/api/products/${id}/stock/exit`, body).then((r) => r.data),
  adjust: (id: string, body: { newQuantity: number; reason: string }) =>
    api.post<StockMovement>(`/api/products/${id}/stock/adjust`, body).then((r) => r.data),
  movements: (params: ListParams) =>
    api.get<Paged<StockMovement>>('/api/stock/movements', { params: cleanParams(params) }).then((r) => r.data),
}
