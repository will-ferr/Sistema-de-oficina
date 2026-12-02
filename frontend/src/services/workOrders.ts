import type { Paged } from '@/types/registry'
import type {
  AddItemInput,
  MaintenanceReminder,
  MaintenanceRecord,
  UpdateItemInput,
  WorkOrderDetails,
  WorkOrderListItem,
} from '@/types/workOrders'
import { api } from './api'
import { cleanParams, type ListParams } from './registry'

const base = '/api/work-orders'
const data = <T>(r: { data: T }) => r.data

export type WorkOrderAction = 'approve' | 'start' | 'wait-parts' | 'complete' | 'deliver'

export const workOrdersService = {
  list: (params: ListParams) => api.get<Paged<WorkOrderListItem>>(base, { params: cleanParams(params) }).then(data),
  get: (id: string) => api.get<WorkOrderDetails>(`${base}/${id}`).then(data),
  create: (input: {
    customerId: string
    vehicleId: string
    entryMileage: number
    reportedProblem: string
    expectedDeliveryAt: string | null
    internalNotes: string | null
  }) => api.post<WorkOrderDetails>(base, input).then(data),
  update: (
    id: string,
    input: { reportedProblem: string; expectedDeliveryAt: string | null; internalNotes: string | null; discount: number },
  ) => api.put<WorkOrderDetails>(`${base}/${id}`, input).then(data),
  setDiagnosis: (id: string, diagnosis: string) => api.put<WorkOrderDetails>(`${base}/${id}/diagnosis`, { diagnosis }).then(data),
  addItem: (id: string, input: AddItemInput) => api.post<WorkOrderDetails>(`${base}/${id}/items`, input).then(data),
  updateItem: (id: string, itemId: string, input: UpdateItemInput) =>
    api.put<WorkOrderDetails>(`${base}/${id}/items/${itemId}`, input).then(data),
  removeItem: (id: string, itemId: string) => api.delete<WorkOrderDetails>(`${base}/${id}/items/${itemId}`).then(data),
  applyPart: (id: string, itemId: string) => api.post<WorkOrderDetails>(`${base}/${id}/items/${itemId}/apply`).then(data),
  act: (id: string, action: WorkOrderAction) => api.post<WorkOrderDetails>(`${base}/${id}/${action}`).then(data),
  cancel: (id: string, reason: string) => api.post<WorkOrderDetails>(`${base}/${id}/cancel`, { reason }).then(data),
  reopen: (id: string, reason: string) => api.post<WorkOrderDetails>(`${base}/${id}/reopen`, { reason }).then(data),
  reminders: (vehicleId?: string) =>
    api.get<MaintenanceReminder[]>('/api/maintenance/reminders', { params: cleanParams({ vehicleId }) }).then(data),
  vehicleHistory: (vehicleId: string) => api.get<MaintenanceRecord[]>(`/api/vehicles/${vehicleId}/history`).then(data),
  addVehicleHistory: (vehicleId: string, input: { date: string; mileage: number; summary: string }) =>
    api.post<MaintenanceRecord>(`/api/vehicles/${vehicleId}/history`, input).then(data),
}
