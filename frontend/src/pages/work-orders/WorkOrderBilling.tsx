import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { FormField } from '@/components/shared/FormField'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/contexts/useAuth'
import { financeService } from '@/services/finance'
import { paymentMethodLabels, type PaymentMethod } from '@/types/finance'
import type { WorkOrderDetails } from '@/types/workOrders'
import { formatCurrency, formatDate, todayIso } from '@/utils/format'
import { notifyError } from '@/utils/form'
import { Permissions } from '@/utils/permissions'
import { TransactionDetailsDialog } from '../finance/TransactionDialogs'
import { TransactionStatusBadge } from '../finance/TransactionStatusBadge'

export function InvoiceDialog({ order, onClose }: { order: WorkOrderDetails; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [installments, setInstallments] = useState('1')
  const [firstDueDate, setFirstDueDate] = useState(todayIso())
  const [receive, setReceive] = useState<PaymentMethod | ''>('Pix')
  const count = Number(installments)
  const valid = Number.isInteger(count) && count >= 1 && count <= 48 && firstDueDate

  const save = useMutation({
    mutationFn: () => financeService.invoice(order.id, { installments: count, firstDueDate, receiveFirstInstallmentWith: receive || null }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['work-order', order.id], updated)
      void queryClient.invalidateQueries({ queryKey: ['finance'] })
      toast.success('Ordem de serviço faturada.')
      onClose()
    },
    onError: notifyError,
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Faturar ordem de serviço</DialogTitle>
          <DialogDescription>Total de {formatCurrency(order.total)}. As parcelas vencem mês a mês.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Parcelas"
            htmlFor="invoiceInstallments"
            required
            hint={count > 1 ? `${count}x de aprox. ${formatCurrency(order.total / count)}` : undefined}
          >
            <Input
              id="invoiceInstallments"
              type="number"
              min={1}
              max={48}
              value={installments}
              onChange={(e) => setInstallments(e.target.value)}
            />
          </FormField>
          <FormField label="Primeiro vencimento" htmlFor="invoiceDue" required>
            <Input id="invoiceDue" type="date" value={firstDueDate} onChange={(e) => setFirstDueDate(e.target.value)} />
          </FormField>
          <FormField label="Receber a primeira parcela agora" htmlFor="invoiceReceive" className="sm:col-span-2">
            <NativeSelect id="invoiceReceive" value={receive} onChange={(e) => setReceive(e.target.value as PaymentMethod | '')}>
              <option value="">Não, receber depois</option>
              {Object.entries(paymentMethodLabels).map(([v, l]) => (
                <option key={v} value={v}>
                  Sim, via {l}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!valid || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Faturando…' : 'Faturar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Financial history of the work order: its installments and what was received. */
export function WorkOrderFinancePanel({ order }: { order: WorkOrderDetails }) {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState<string | null>(null)
  const [canceling, setCanceling] = useState(false)
  const [reason, setReason] = useState('')
  const params = { workOrderId: order.id, pageSize: 48 }
  const query = useQuery({
    queryKey: ['finance', 'transactions', params],
    queryFn: () => financeService.list(params),
    enabled: can(Permissions.financeView),
  })

  const cancel = useMutation({
    mutationFn: () => financeService.cancelInvoice(order.id, reason),
    onSuccess: (updated) => {
      queryClient.setQueryData(['work-order', order.id], updated)
      void queryClient.invalidateQueries({ queryKey: ['finance'] })
      toast.success('Faturamento cancelado.')
      setCanceling(false)
    },
    onError: notifyError,
  })

  if (!can(Permissions.financeView) || !query.data?.items.length) return null
  const active = query.data.items.filter((t) => t.status !== 'Canceled')
  const received = active.reduce((sum, t) => sum + t.paidAmount, 0)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Financeiro</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <p>
          Recebido: <strong className="tabular-nums">{formatCurrency(received)}</strong> de {formatCurrency(order.total)}
        </p>
        <ul className="divide-y rounded-lg border">
          {query.data.items.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-muted/50"
                onClick={() => setSelected(t.id)}
              >
                <span className="flex-1 tabular-nums">
                  {t.installmentNumber}/{t.installmentCount} · {formatDate(t.dueDate)}
                </span>
                <span className="font-medium tabular-nums">{formatCurrency(t.amount)}</span>
                <TransactionStatusBadge transaction={t} />
              </button>
            </li>
          ))}
        </ul>
        {order.invoicedAt && received === 0 && can(Permissions.financeManage) && !canceling && (
          <Button size="sm" variant="outline" onClick={() => setCanceling(true)}>
            Cancelar faturamento
          </Button>
        )}
        {canceling && (
          <div className="grid gap-2">
            <FormField label="Motivo" htmlFor="invoiceCancelReason" required>
              <Input id="invoiceCancelReason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setCanceling(false)}>
                Voltar
              </Button>
              <Button size="sm" variant="destructive" disabled={!reason.trim() || cancel.isPending} onClick={() => cancel.mutate()}>
                Confirmar
              </Button>
            </div>
          </div>
        )}
      </CardContent>
      {selected && <TransactionDetailsDialog transactionId={selected} onClose={() => setSelected(null)} />}
    </Card>
  )
}
