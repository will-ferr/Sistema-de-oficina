import type { VehicleType } from './registry'

export type WorkOrderStatus = 'AwaitingApproval' | 'Approved' | 'InProgress' | 'WaitingParts' | 'Completed' | 'Delivered' | 'Canceled'
export type WorkOrderItemType = 'Service' | 'Product' | 'Labor'
export type ItemStockStatus = 'NotApplicable' | 'Pending' | 'Applied' | 'Returned'

export interface WorkOrderListItem {
  id: string
  number: number
  status: WorkOrderStatus
  customerId: string
  customerName: string
  vehicleId: string
  vehiclePlate: string
  vehicleBrand: string
  vehicleModel: string
  total: number
  expectedDeliveryAt: string | null
  createdAt: string
}

export interface WorkOrderItem {
  id: string
  type: WorkOrderItemType
  serviceOfferingId: string | null
  productId: string | null
  mechanicId: string | null
  mechanicName: string | null
  description: string
  quantity: number
  unit: string | null
  unitPrice: number
  discount: number
  total: number
  stockStatus: ItemStockStatus
  availableStock: number | null
}

export interface WorkOrderHistoryEntry {
  id: string
  type: string
  description: string
  fromStatus: WorkOrderStatus | null
  toStatus: WorkOrderStatus | null
  userName: string | null
  createdAt: string
}

export interface WorkOrderDetails {
  id: string
  number: number
  status: WorkOrderStatus
  customerId: string
  customerName: string
  customerPhone: string
  customerWhatsApp: string | null
  vehicleId: string
  vehiclePlate: string
  vehicleBrand: string
  vehicleModel: string
  vehicleModelYear: number
  vehicleType: VehicleType
  entryMileage: number
  reportedProblem: string
  diagnosis: string | null
  expectedDeliveryAt: string | null
  internalNotes: string | null
  subtotal: number
  discount: number
  total: number
  approvedTotal: number
  createdAt: string
  approvedAt: string | null
  startedAt: string | null
  completedAt: string | null
  deliveredAt: string | null
  canceledAt: string | null
  cancelReason: string | null
  invoicedAt: string | null
  quoteExpiresAt: string | null
  customerRespondedAt: string | null
  customerRejectionReason: string | null
  items: WorkOrderItem[]
  history: WorkOrderHistoryEntry[]
}

export interface AddItemInput {
  type: WorkOrderItemType
  serviceOfferingId: string | null
  productId: string | null
  description: string | null
  quantity: number
  unitPrice: number | null
  discount: number
  mechanicId: string | null
}

export interface UpdateItemInput {
  description: string
  quantity: number
  unitPrice: number
  discount: number
  mechanicId: string | null
}

export interface MaintenanceReminder {
  vehicleId: string
  plate: string
  brand: string
  model: string
  currentMileage: number
  customerId: string
  customerName: string
  contactPhone: string
  serviceOfferingId: string
  serviceName: string
  lastDate: string
  lastMileage: number
  dueMileage: number | null
  dueDate: string | null
  status: 'Due' | 'Soon'
}

export interface MaintenanceRecord {
  id: string
  date: string
  mileage: number
  summary: string
  workOrderId: string | null
  workOrderNumber: number | null
  total: number | null
}
