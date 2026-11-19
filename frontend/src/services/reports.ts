import { api } from './api'

export type ReportColumnType = 'Text' | 'Number' | 'Money' | 'Date'

export interface ReportTable {
  title: string
  from: string
  to: string
  columns: { label: string; type: ReportColumnType }[]
  rows: (string | number | null)[][]
}

export interface Dashboard {
  servicesPerformed: number
  vehiclesRegistered: number
  openOrders: number
  inProgressOrders: number
  completedOrders: number
  lowStockProducts: number
  monthRevenue: number | null
  monthlyResults: { month: string; revenue: number; expenses: number }[] | null
  topServices: { name: string; quantity: number }[]
  recentActivity: { workOrderId: string; workOrderNumber: number; description: string; userName: string | null; createdAt: string }[]
}

export const reportCatalog = [
  { kind: 'revenue', label: 'Faturamento por período' },
  { kind: 'top-services', label: 'Serviços mais realizados' },
  { kind: 'top-parts', label: 'Peças mais utilizadas' },
  { kind: 'top-customers', label: 'Clientes mais recorrentes' },
  { kind: 'vehicles', label: 'Veículos atendidos' },
  { kind: 'orders-by-status', label: 'Ordens de serviço por status' },
  { kind: 'income-expense', label: 'Despesas e receitas' },
  { kind: 'mechanics', label: 'Desempenho dos mecânicos' },
  { kind: 'commissions', label: 'Comissão dos mecânicos' },
  { kind: 'maintenance', label: 'Histórico de manutenção' },
] as const

export const reportsService = {
  dashboard: () => api.get<Dashboard>('/api/dashboard').then((r) => r.data),
  get: (kind: string, from: string, to: string) =>
    api.get<ReportTable>(`/api/reports/${kind}`, { params: { from, to } }).then((r) => r.data),
  /** Downloads the file with the name chosen by the API. */
  export: async (kind: string, from: string, to: string, format: 'pdf' | 'xlsx') => {
    const response = await api.get<Blob>(`/api/reports/${kind}/export`, { params: { from, to, format }, responseType: 'blob' })
    const disposition = String(response.headers['content-disposition'] ?? '')
    const fileName = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? `relatorio.${format}`
    const url = URL.createObjectURL(response.data)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.click()
    URL.revokeObjectURL(url)
  },
}
