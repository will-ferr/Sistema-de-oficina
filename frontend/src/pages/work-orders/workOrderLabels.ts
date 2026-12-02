import type { WorkOrderStatus } from '@/types/workOrders'

export const statusLabels: Record<WorkOrderStatus, string> = {
  AwaitingApproval: 'Aguardando aprovação',
  Approved: 'Aprovada',
  InProgress: 'Em execução',
  WaitingParts: 'Aguardando peças',
  Completed: 'Concluída',
  Delivered: 'Entregue',
  Canceled: 'Cancelada',
}

export const formatOrderNumber = (number: number) => `OS-${String(number).padStart(6, '0')}`
