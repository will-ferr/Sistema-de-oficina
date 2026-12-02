import type { CashFlowReport, FinancialSummary, PaymentMethod, Transaction, TransactionDetails, TransactionType } from '@/types/finance'
import type { Paged } from '@/types/registry'
import type { WorkOrderDetails } from '@/types/workOrders'
import { api } from './api'
import { cleanParams, type ListParams } from './registry'

const base = '/api/finance'
const data = <T>(r: { data: T }) => r.data

export const financeService = {
  list: (params: ListParams) => api.get<Paged<Transaction>>(`${base}/transactions`, { params: cleanParams(params) }).then(data),
  get: (id: string) => api.get<TransactionDetails>(`${base}/transactions/${id}`).then(data),
  create: (input: {
    type: TransactionType
    categoryId: string
    description: string
    amount: number
    installments: number
    firstDueDate: string
    customerId: string | null
    supplierId: string | null
    isInventoryPurchase: boolean
  }) => api.post<Transaction[]>(`${base}/transactions`, input).then(data),
  pay: (id: string, input: { amount: number; method: PaymentMethod; paidOn: string; notes: string | null }) =>
    api.post<TransactionDetails>(`${base}/transactions/${id}/payments`, input).then(data),
  reversePayment: (id: string, paymentId: string, reason: string) =>
    api.post<TransactionDetails>(`${base}/transactions/${id}/payments/${paymentId}/reverse`, { reason }).then(data),
  cancel: (id: string, reason: string) => api.post<TransactionDetails>(`${base}/transactions/${id}/cancel`, { reason }).then(data),
  summary: (from: string, to: string) => api.get<FinancialSummary>(`${base}/summary`, { params: { from, to } }).then(data),
  cashFlow: (from: string, to: string) => api.get<CashFlowReport>(`${base}/cash-flow`, { params: { from, to } }).then(data),
  invoice: (
    workOrderId: string,
    input: { installments: number; firstDueDate: string; receiveFirstInstallmentWith: PaymentMethod | null },
  ) => api.post<WorkOrderDetails>(`/api/work-orders/${workOrderId}/invoice`, input).then(data),
  cancelInvoice: (workOrderId: string, reason: string) =>
    api.post<WorkOrderDetails>(`/api/work-orders/${workOrderId}/invoice/cancel`, { reason }).then(data),
}
