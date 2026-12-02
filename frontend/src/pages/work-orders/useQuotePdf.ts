import { useMutation } from '@tanstack/react-query'
import { quotesService } from '@/services/quotes'
import type { WorkOrderDetails } from '@/types/workOrders'
import { notifyError } from '@/utils/form'

export const useQuotePdf = (order: WorkOrderDetails) =>
  useMutation({ mutationFn: () => quotesService.downloadPdf(order.id, order.number), onError: notifyError })
