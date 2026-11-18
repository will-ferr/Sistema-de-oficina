export type StockMovementType = 'Entry' | 'Exit' | 'Adjustment' | 'WorkOrderExit' | 'WorkOrderReturn'

export const productUnits = ['UN', 'L', 'KG', 'M', 'PAR', 'JG', 'CX'] as const

export interface ProductInput {
  sku: string
  name: string
  description: string | null
  categoryId: string
  brand: string | null
  supplierId: string | null
  unit: string
  costPrice: number
  salePrice: number
  minimumStock: number
  isActive: boolean
  initialQuantity: number
}

export interface Product extends Omit<ProductInput, 'initialQuantity'> {
  id: string
  categoryName: string
  supplierName: string | null
  quantityOnHand: number
  isLowStock: boolean
}

export interface StockMovement {
  id: string
  productId: string
  productSku: string
  productName: string
  unit: string
  type: StockMovementType
  quantity: number
  balanceAfter: number
  unitCost: number
  reason: string
  userName: string | null
  workOrderItemId: string | null
  createdAt: string
}
