import type {
  CategoryKind,
  EmployeeStatus,
  FuelType,
  PersonType,
  ServiceApplicability,
  VehicleType,
} from '@/types/registry'

export const personTypeLabels: Record<PersonType, string> = {
  Individual: 'Pessoa física',
  Company: 'Pessoa jurídica',
}

export const vehicleTypeLabels: Record<VehicleType, string> = { Car: 'Carro', Motorcycle: 'Moto' }

export const fuelLabels: Record<FuelType, string> = {
  Gasoline: 'Gasolina',
  Ethanol: 'Etanol',
  Flex: 'Flex',
  Diesel: 'Diesel',
  Cng: 'GNV',
  Electric: 'Elétrico',
  Hybrid: 'Híbrido',
}

export const employeeStatusLabels: Record<EmployeeStatus, string> = {
  Active: 'Ativo',
  OnLeave: 'Afastado',
  Terminated: 'Desligado',
}

export const categoryKindLabels: Record<CategoryKind, string> = {
  Service: 'Serviços',
  Product: 'Produtos',
  Revenue: 'Receitas',
  Expense: 'Despesas',
}

export const applicabilityLabels: Record<ServiceApplicability, string> = {
  Car: 'Carro',
  Motorcycle: 'Moto',
  Both: 'Carro e moto',
}

export function formatMinutes(minutes: number) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** Options for a <select> from a label map. */
export const optionsOf = <T extends string>(labels: Record<T, string>) =>
  (Object.entries(labels) as [T, string][]).map(([value, label]) => ({ value, label }))
