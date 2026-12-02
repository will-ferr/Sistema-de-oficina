import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, FileDown, PackageCheck, Send } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { FormField } from '@/components/shared/FormField'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { ErrorState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { WhatsAppButton } from '@/components/shared/WhatsAppButton'
import { useWorkshop } from '@/hooks/useWorkshop'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/contexts/useAuth'
import { formatPurchaseNumber, purchaseOrdersService, purchaseStatusLabels, type PurchaseOrderDetails } from '@/services/purchaseOrders'
import { categoriesService } from '@/services/registry'
import { formatCurrency, formatDate, formatDateTime, formatNumber, todayIso } from '@/utils/format'
import { notifyError } from '@/utils/form'
import { Permissions } from '@/utils/permissions'
import { MoneyInput } from '@/components/shared/MoneyInput'

function supplierMessage(workshop: string, order: PurchaseOrderDetails) {
  const lines = order.items.map((i) => `- ${formatNumber(i.quantity)} ${i.unit} ${i.description}`).join('\n')
  const greeting = order.supplierContact ? `Olá, ${order.supplierContact.split(' ')[0]}!` : 'Olá!'
  const expected = order.expectedAt ? `\nPrevisão de entrega: ${formatDate(order.expectedAt)}.` : ''
  return `${greeting} Aqui é da ${workshop}. Segue o pedido de compra ${formatPurchaseNumber(order.number)}:\n${lines}${expected}\nObrigado!`
}

export function PurchaseOrderDetailsPage() {
  const { id } = useParams()
  const { can } = useAuth()
  const workshop = useWorkshop()
  const queryClient = useQueryClient()
  const [receiving, setReceiving] = useState(false)
  const [canceling, setCanceling] = useState(false)
  const query = useQuery({ queryKey: ['purchase-order', id], queryFn: () => purchaseOrdersService.get(id!) })

  const onUpdated = (order: PurchaseOrderDetails, message: string) => {
    queryClient.setQueryData(['purchase-order', id], order)
    void queryClient.invalidateQueries({ queryKey: ['purchase-orders'] })
    toast.success(message)
  }
  const send = useMutation({
    mutationFn: () => purchaseOrdersService.send(id!),
    onSuccess: (o) => onUpdated(o, 'Pedido marcado como enviado.'),
    onError: notifyError,
  })
  const cancel = useMutation({
    mutationFn: () => purchaseOrdersService.cancel(id!),
    onSuccess: (o) => {
      setCanceling(false)
      onUpdated(o, 'Pedido cancelado.')
    },
    onError: notifyError,
  })
  const pdf = useMutation({
    mutationFn: (o: PurchaseOrderDetails) => purchaseOrdersService.downloadPdf(o.id, o.number),
    onError: notifyError,
  })

  if (query.isPending) return <LoadingRows rows={6} />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  const o = query.data
  const canManage = can(Permissions.stockManage)
  const open = o.status === 'Draft' || o.status === 'Sent'

  return (
    <>
      <PageHeader
        title={formatPurchaseNumber(o.number)}
        description={`${o.supplierName} · criado em ${formatDateTime(o.createdAt)}`}
        actions={
          <>
            <Button variant="outline" disabled={pdf.isPending} onClick={() => pdf.mutate(o)}>
              <FileDown aria-hidden /> PDF
            </Button>
            {open && <WhatsAppButton phone={o.supplierPhone} label="Enviar ao fornecedor" message={supplierMessage(workshop.name, o)} />}
            {canManage && o.status === 'Draft' && (
              <Button variant="outline" disabled={send.isPending} onClick={() => send.mutate()}>
                <Send aria-hidden /> Marcar como enviado
              </Button>
            )}
            {canManage && open && (
              <Button onClick={() => setReceiving(true)}>
                <PackageCheck aria-hidden /> Receber
              </Button>
            )}
            {canManage && open && (
              <Button variant="outline" onClick={() => setCanceling(true)}>
                <Ban aria-hidden /> Cancelar
              </Button>
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
        <Badge variant="secondary">{purchaseStatusLabels[o.status]}</Badge>
        {o.expectedAt && <span>Entrega prevista: {formatDate(o.expectedAt)}</span>}
        {o.receivedAt && <span>Recebido em {formatDateTime(o.receivedAt)}</span>}
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Produto</TableHead>
              <TableHead className="text-right">Pedido</TableHead>
              {o.status === 'Received' && <TableHead className="text-right">Recebido</TableHead>}
              <TableHead className="text-right">Custo unit.</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {o.items.map((i) => (
              <TableRow key={i.productId}>
                <TableCell className="whitespace-normal">{i.description}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(i.quantity)} {i.unit}
                </TableCell>
                {o.status === 'Received' && (
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(i.receivedQuantity ?? 0)} {i.unit}
                  </TableCell>
                )}
                <TableCell className="text-right tabular-nums">{formatCurrency(i.unitCost)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCurrency(i.total)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="mt-3 text-right font-medium">
        Total: <span className="tabular-nums">{formatCurrency(o.total)}</span>
      </p>
      {o.notes && <p className="mt-2 text-sm text-muted-foreground">Observações: {o.notes}</p>}

      {receiving && (
        <ReceiveDialog
          order={o}
          onClose={() => setReceiving(false)}
          onReceived={(r) => onUpdated(r, 'Mercadoria recebida e lançada no estoque.')}
        />
      )}
      <ConfirmDialog
        open={canceling}
        onOpenChange={setCanceling}
        title="Cancelar pedido?"
        description="O pedido deixa de poder ser recebido. Avise o fornecedor se ele já foi enviado."
        confirmLabel="Cancelar pedido"
        destructive
        pending={cancel.isPending}
        onConfirm={() => cancel.mutate()}
      />
    </>
  )
}

function ReceiveDialog({
  order,
  onClose,
  onReceived,
}: {
  order: PurchaseOrderDetails
  onClose: () => void
  onReceived: (o: PurchaseOrderDetails) => void
}) {
  const queryClient = useQueryClient()
  const [quantities, setQuantities] = useState(() => Object.fromEntries(order.items.map((i) => [i.productId, String(i.quantity)])))
  const [costs, setCosts] = useState(() => Object.fromEntries(order.items.map((i) => [i.productId, String(i.unitCost)])))
  const [generateBill, setGenerateBill] = useState(true)
  const [expenseCategoryId, setExpenseCategoryId] = useState('')
  const [dueDate, setDueDate] = useState(todayIso())
  const [installments, setInstallments] = useState('1')
  const categories = useQuery({
    queryKey: ['categories', 'Expense'],
    queryFn: () => categoriesService.list('Expense'),
    enabled: generateBill,
  })

  const total = order.items.reduce((sum, i) => sum + (Number(quantities[i.productId]) || 0) * (Number(costs[i.productId]) || 0), 0)
  const valid =
    order.items.some((i) => Number(quantities[i.productId]) > 0) &&
    (!generateBill || (expenseCategoryId && dueDate && Number(installments) >= 1))

  const receive = useMutation({
    mutationFn: () =>
      purchaseOrdersService.receive(order.id, {
        items: order.items.map((i) => ({
          productId: i.productId,
          quantity: Number(quantities[i.productId]) || 0,
          unitCost: Number(costs[i.productId]) || 0,
        })),
        expenseCategoryId: generateBill ? expenseCategoryId : null,
        dueDate: generateBill ? dueDate : null,
        installments: Number(installments) || 1,
      }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      void queryClient.invalidateQueries({ queryKey: ['finance'] })
      onReceived(updated)
      onClose()
    },
    onError: notifyError,
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Receber mercadoria</DialogTitle>
          <DialogDescription>Confira o que chegou. As quantidades entram no estoque com o custo informado (custo médio).</DialogDescription>
        </DialogHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Produto</TableHead>
              <TableHead className="w-32">Recebido</TableHead>
              <TableHead className="w-36">Custo unitário</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {order.items.map((i) => (
              <TableRow key={i.productId}>
                <TableCell className="whitespace-normal">
                  {i.description}
                  <span className="block text-xs text-muted-foreground">
                    pedido: {formatNumber(i.quantity)} {i.unit}
                  </span>
                </TableCell>
                <TableCell>
                  <Input
                    aria-label={`Recebido de ${i.description}`}
                    type="number"
                    min={0}
                    step="0.001"
                    value={quantities[i.productId]}
                    onChange={(e) => setQuantities({ ...quantities, [i.productId]: e.target.value })}
                  />
                </TableCell>
                <TableCell>
                  <MoneyInput
                    aria-label={`Custo de ${i.description}`}
                    value={costs[i.productId]}
                    onChange={(e) => setCosts({ ...costs, [i.productId]: e.target.value })}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="text-right text-sm font-medium">Total recebido: {formatCurrency(total)}</p>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-primary" checked={generateBill} onChange={(e) => setGenerateBill(e.target.checked)} />
          Gerar conta a pagar ao fornecedor
        </label>
        {generateBill && (
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Categoria da despesa" htmlFor="receiveCategory" required>
              <NativeSelect id="receiveCategory" value={expenseCategoryId} onChange={(e) => setExpenseCategoryId(e.target.value)}>
                <option value="">Selecione…</option>
                {categories.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Vencimento" htmlFor="receiveDue" required>
              <Input id="receiveDue" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </FormField>
            <FormField label="Parcelas" htmlFor="receiveInstallments" required>
              <Input
                id="receiveInstallments"
                type="number"
                min={1}
                max={48}
                value={installments}
                onChange={(e) => setInstallments(e.target.value)}
              />
            </FormField>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!valid || receive.isPending} onClick={() => receive.mutate()}>
            {receive.isPending ? 'Registrando…' : 'Confirmar recebimento'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
