export interface Paged<T> {
  items: T[]
  page: number
  pageSize: number
  totalCount: number
  totalPages: number
}

export type PersonType = 'Individual' | 'Company'
export type VehicleType = 'Car' | 'Motorcycle'
export type FuelType = 'Gasoline' | 'Ethanol' | 'Flex' | 'Diesel' | 'Cng' | 'Electric' | 'Hybrid'
export type EmployeeStatus = 'Active' | 'OnLeave' | 'Terminated'
export type CategoryKind = 'Service' | 'Product' | 'Revenue' | 'Expense'
export type ServiceApplicability = 'Car' | 'Motorcycle' | 'Both'

export interface Address {
  street: string
  number: string
  complement: string | null
  district: string
  city: string
  state: string
  zipCode: string
}

export interface CustomerInput {
  type: PersonType
  name: string
  tradeName: string | null
  document: string
  phone: string
  whatsApp: string | null
  email: string | null
  address: Address | null
  notes: string | null
}

export interface CustomerListItem {
  id: string
  type: PersonType
  name: string
  tradeName: string | null
  documentMasked: string
  phone: string
  email: string | null
  vehicleCount: number
  createdAt: string
}

export interface CustomerVehicle {
  id: string
  type: VehicleType
  brand: string
  model: string
  modelYear: number
  plate: string
  currentMileage: number
}

export interface CustomerDetails extends CustomerInput {
  id: string
  createdAt: string
  updatedAt: string | null
  vehicles: CustomerVehicle[]
}

export interface VehicleInput {
  customerId: string
  type: VehicleType
  brand: string
  model: string
  manufactureYear: number
  modelYear: number
  plate: string
  color: string | null
  currentMileage: number
  vin: string | null
  fuel: FuelType
  notes: string | null
}

export interface VehicleListItem {
  id: string
  type: VehicleType
  brand: string
  model: string
  modelYear: number
  plate: string
  color: string | null
  currentMileage: number
  customerId: string
  customerName: string
}

export interface VehicleDetails extends VehicleInput {
  id: string
  customerName: string
  customerPhone: string
  createdAt: string
}

export interface EmployeeInput {
  name: string
  cpf: string
  phone: string
  email: string | null
  position: string
  specialty: string | null
  hireDate: string
  status: EmployeeStatus
  commissionPercent: number
}

export interface Employee extends EmployeeInput {
  id: string
}

export interface SupplierInput {
  name: string
  document: string | null
  contactName: string | null
  phone: string | null
  email: string | null
  notes: string | null
}

export interface Supplier extends SupplierInput {
  id: string
}

export interface Category {
  id: string
  kind: CategoryKind
  name: string
}

export interface ServiceOfferingInput {
  name: string
  description: string | null
  categoryId: string
  defaultPrice: number
  estimatedMinutes: number
  applicability: ServiceApplicability
  isActive: boolean
  recommendedIntervalKm: number | null
  recommendedIntervalMonths: number | null
}

export interface ServiceOffering extends ServiceOfferingInput {
  id: string
  categoryName: string
}
