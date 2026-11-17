import type {
  Category,
  CategoryKind,
  CustomerDetails,
  CustomerInput,
  CustomerListItem,
  Employee,
  EmployeeInput,
  Paged,
  ServiceOffering,
  ServiceOfferingInput,
  Supplier,
  SupplierInput,
  VehicleDetails,
  VehicleInput,
  VehicleListItem,
} from '@/types/registry'
import { api } from './api'

export type ListParams = Record<string, string | number | boolean | undefined | null>

/** Removes empty values so the query string only carries real filters. */
export function cleanParams(params: ListParams) {
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''))
}

function crud<TList, TDetails, TInput>(base: string) {
  return {
    list: (params: ListParams) => api.get<Paged<TList>>(base, { params: cleanParams(params) }).then((r) => r.data),
    get: (id: string) => api.get<TDetails>(`${base}/${id}`).then((r) => r.data),
    create: (input: TInput) => api.post<TDetails>(base, input).then((r) => r.data),
    update: (id: string, input: TInput) => api.put<TDetails>(`${base}/${id}`, input).then((r) => r.data),
    remove: (id: string) => api.delete(`${base}/${id}`),
  }
}

export const customersService = crud<CustomerListItem, CustomerDetails, CustomerInput>('/api/customers')
export const vehiclesService = crud<VehicleListItem, VehicleDetails, VehicleInput>('/api/vehicles')
export const employeesService = crud<Employee, Employee, EmployeeInput>('/api/employees')
export const suppliersService = crud<Supplier, Supplier, SupplierInput>('/api/suppliers')
export const serviceOfferingsService = crud<ServiceOffering, ServiceOffering, ServiceOfferingInput>('/api/services')

export const categoriesService = {
  list: (kind?: CategoryKind) =>
    api.get<Category[]>('/api/categories', { params: cleanParams({ kind }) }).then((r) => r.data),
  create: (kind: CategoryKind, name: string) => api.post<Category>('/api/categories', { kind, name }).then((r) => r.data),
  rename: (id: string, kind: CategoryKind, name: string) =>
    api.put<Category>(`/api/categories/${id}`, { kind, name }).then((r) => r.data),
  remove: (id: string) => api.delete(`/api/categories/${id}`),
}
