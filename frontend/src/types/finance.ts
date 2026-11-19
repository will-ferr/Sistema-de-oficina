export type TransactionType = 'Receivable' | 'Payable'
export type TransactionStatus = 'Open' | 'PartiallyPaid' | 'Paid' | 'Canceled'
export type PaymentMethod = 'Pix' | 'Cash' | 'CreditCard' | 'DebitCard' | 'BankTransfer'

export interface Transaction {
  id: string
  type: TransactionType
  status: TransactionStatus
  isOverdue: boolean
  description: string
  categoryId: string
  categoryName: string
  customerId: string | null
  customerName: string | null
  supplierId: string | null
  supplierName: string | null
  workOrderId: string | null
  workOrderNumber: number | null
  amount: number
  paidAmount: number
  remaining: number
  dueDate: string
  installmentNumber: number
  installmentCount: number
}

export interface Payment {
  id: string
  amount: number
  method: PaymentMethod
  paidOn: string
  notes: string | null
  userName: string | null
  reversedAt: string | null
  reversalReason: string | null
}

export interface TransactionDetails {
  transaction: Transaction
  cancelReason: string | null
  payments: Payment[]
  contactPhone: string | null
}

export interface FinancialSummary {
  from: string
  to: string
  forecast: number
  approved: number
  receivableOpen: number
  receivableOverdue: number
  payableOpen: number
  payableOverdue: number
  received: number
  paid: number
  operatingExpenses: number
  partsCost: number
  estimatedProfit: number
}

export interface CashFlowDay {
  date: string
  inflow: number
  outflow: number
  net: number
  balance: number
}

export interface CashFlowReport {
  from: string
  to: string
  openingBalance: number
  closingBalance: number
  days: CashFlowDay[]
}

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  Pix: 'PIX',
  Cash: 'Dinheiro',
  CreditCard: 'Cartão de crédito',
  DebitCard: 'Cartão de débito',
  BankTransfer: 'Transferência',
}
