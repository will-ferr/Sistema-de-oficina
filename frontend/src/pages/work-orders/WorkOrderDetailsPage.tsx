import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Ban,
  Check,
  CheckCheck,
  FileDown,
  FileText,
  MessageCircle,
  PackageCheck,
  PackageSearch,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  Truck,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { useWorkshop } from '@/hooks/useWorkshop'
import { FormField } from '@/components/shared/FormField'
import { EmptyState, ErrorState, LoadingRows } from '@/components/shared/PageStates'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/contexts/useAuth'
import { workOrdersService, type WorkOrderAction } from '@/services/workOrders'
import type { WorkOrderDetails, WorkOrderItem, WorkOrderStatus } from '@/types/workOrders'
import { formatCurrency, formatDate, formatDateTime, formatNumber, formatPhone, formatPlate } from '@/utils/format'
import { notifyError } from '@/utils/form'
import { messages, whatsAppUrl } from '@/utils/whatsapp'
import { Permissions } from '@/utils/permissions'
import { IntakeCard } from './IntakeCard'
import { ItemFormDialog } from './ItemFormDialog'
import { SendQuoteDialog } from './QuoteActions'
import { useQuotePdf } from './useQuotePdf'
import { OrderActionBar, OrderActionButtons, type OrderAction } from './WorkOrderActions'
import { InvoiceDialog, WorkOrderFinancePanel } from './WorkOrderBilling'
import { WorkOrderProgress } from './WorkOrderProgress'
import { WorkOrderStatusBadge } from './WorkOrderStatusBadge'
import { formatOrderNumber } from '@/pages/work-orders/workOrderLabels'
import { MoneyInput } from '@/components/shared/MoneyInput'
import { useIsPhone } from '@/hooks/useMediaQuery'

const editableStatuses: WorkOrderStatus[] = ['AwaitingApproval', 'Approved', 'InProgress', 'WaitingParts']
const cancelableStatuses: WorkOrderStatus[] = editableStatuses

const itemTypeLabels = { Service: 'Serviço', Product: 'Peça', Labor: 'Mão de obra' } as const

export function WorkOrderDetailsPage() {
  const { id } = useParams()
  const query = useQuery({ queryKey: ['work-order', id], queryFn: () => workOrdersService.get(id!) })

  if (query.isPending) return <LoadingRows rows={8} />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  return <WorkOrderView order={query.data} />
}

function useOrderMutation<T>(order: WorkOrderDetails, fn: (input: T) => Promise<WorkOrderDetails>, success?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (updated) => {
      queryClient.setQueryData(['work-order', order.id], updated)
      void queryClient.invalidateQueries({ queryKey: ['work-orders'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      if (success) toast.success(success)
    },
    onError: (error) => {
      notifyError(error)
      // The order may have been changed by someone else: show the current state.
      void queryClient.invalidateQueries({ queryKey: ['work-order', order.id] })
    },
  })
}

function WorkOrderView({ order }: { order: WorkOrderDetails }) {
  const { can } = useAuth()
  const workshop = useWorkshop()
  const [itemDialog, setItemDialog] = useState<WorkOrderItem | 'new' | null>(null)
  const [removing, setRemoving] = useState<WorkOrderItem | null>(null)
  const [reasonDialog, setReasonDialog] = useState<'cancel' | 'reopen' | null>(null)
  const [invoicing, setInvoicing] = useState(false)
  const [sendingQuote, setSendingQuote] = useState(false)

  const act = useOrderMutation(order, (action: WorkOrderAction) => workOrdersService.act(order.id, action), 'Status atualizado.')
  const apply = useOrderMutation(
    order,
    (itemId: string) => workOrdersService.applyPart(order.id, itemId),
    'Peça aplicada e baixada do estoque.',
  )
  const remove = useOrderMutation(order, (itemId: string) => workOrdersService.removeItem(order.id, itemId), 'Item removido.')

  const canManage = can(Permissions.workOrdersManage)
  const canExecute = can(Permissions.workOrdersExecute)
  const itemsEditable = canManage && editableStatuses.includes(order.status)
  const busy = act.isPending
  const canInvoice =
    (order.status === 'Completed' || order.status === 'Delivered') &&
    !order.invoicedAt &&
    order.total > 0 &&
    (can(Permissions.financeManage) || canManage)

  const isPhone = useIsPhone()
  const pdf = useQuotePdf(order)
  const status = order.status
  const contactPhone = order.customerWhatsApp ?? order.customerPhone
  const step = (action: WorkOrderAction, label: string, icon: ReactNode, primary = true): OrderAction => ({
    key: action,
    label,
    icon,
    primary,
    disabled: busy,
    run: () => act.mutate(action),
  })

  // In the order the buttons appear; the first "primary" one is the step's main action.
  const actions: OrderAction[] = [
    order.items.length > 0 && {
      key: 'pdf',
      label: 'Orçamento (PDF)',
      icon: <FileDown aria-hidden />,
      disabled: pdf.isPending,
      run: () => pdf.mutate(),
    },
    status === 'AwaitingApproval' &&
      canManage &&
      order.items.length > 0 && {
        key: 'send-quote',
        label: 'Enviar para aprovação',
        icon: <Send aria-hidden />,
        run: () => setSendingQuote(true),
      },
    status === 'AwaitingApproval' && can(Permissions.workOrdersApprove) && step('approve', 'Aprovar', <Check aria-hidden />),
    status === 'Approved' && canExecute && step('start', 'Iniciar execução', <Play aria-hidden />),
    status === 'WaitingParts' && canExecute && step('start', 'Retomar execução', <Play aria-hidden />),
    status === 'InProgress' && canExecute && step('complete', 'Concluir', <CheckCheck aria-hidden />),
    status === 'InProgress' && canExecute && step('wait-parts', 'Aguardar peças', <PackageSearch aria-hidden />, false),
    canInvoice && { key: 'invoice', label: 'Faturar', icon: <FileText aria-hidden />, primary: true, run: () => setInvoicing(true) },
    status === 'Completed' &&
      !!contactPhone && {
        key: 'notify',
        label: 'Avisar cliente',
        icon: <MessageCircle aria-hidden />,
        href: whatsAppUrl(
          contactPhone,
          messages.vehicleReady({
            workshop: workshop.name,
            customer: order.customerName,
            brand: order.vehicleBrand,
            model: order.vehicleModel,
            plate: order.vehiclePlate,
            order: formatOrderNumber(order.number),
            total: order.total,
          }),
        ),
      },
    status === 'Completed' && canManage && step('deliver', 'Entregar veículo', <Truck aria-hidden />),
    status === 'Completed' &&
      can(Permissions.workOrdersReopen) &&
      !order.invoicedAt && { key: 'reopen', label: 'Reabrir', icon: <RotateCcw aria-hidden />, run: () => setReasonDialog('reopen') },
    cancelableStatuses.includes(status) &&
      can(Permissions.workOrdersCancel) && {
        key: 'cancel',
        label: 'Cancelar OS',
        icon: <Ban aria-hidden />,
        destructive: true,
        run: () => setReasonDialog('cancel'),
      },
  ].filter((a): a is OrderAction => !!a)

  const itemActions = (item: WorkOrderItem) => (
    <>
      {item.stockStatus === 'Pending' && order.status === 'InProgress' && canExecute && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Aplicar ${item.description}`}
          disabled={apply.isPending}
          onClick={() => apply.mutate(item.id)}
        >
          <PackageCheck />
        </Button>
      )}
      {itemsEditable && (
        <>
          <Button variant="ghost" size="icon-sm" aria-label={`Editar ${item.description}`} onClick={() => setItemDialog(item)}>
            <Pencil />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Remover ${item.description}`} onClick={() => setRemoving(item)}>
            <Trash2 />
          </Button>
        </>
      )}
    </>
  )

  return (
    <>
      <header className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{formatOrderNumber(order.number)}</h1>
            <WorkOrderStatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Aberta em {formatDateTime(order.createdAt)}
            {order.expectedDeliveryAt && ` · previsão de entrega ${formatDate(order.expectedDeliveryAt)}`}
          </p>
        </div>
        {!isPhone && <OrderActionButtons actions={actions} />}
      </header>

      <WorkOrderProgress status={order.status} />

      {order.status === 'AwaitingApproval' && order.customerRejectionReason && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100"
        >
          O cliente recusou o orçamento pelo link. Motivo: {order.customerRejectionReason}
        </p>
      )}
      {order.status === 'AwaitingApproval' && order.quoteExpiresAt && !order.customerRespondedAt && (
        <p role="status" className="mb-4 rounded-lg border bg-muted/50 px-3 py-2 text-sm">
          Orçamento enviado ao cliente. O link vale até {formatDateTime(order.quoteExpiresAt)}.
        </p>
      )}
      {order.status === 'Canceled' && order.cancelReason && (
        <p role="status" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          Cancelada em {formatDateTime(order.canceledAt!)}. Motivo: {order.cancelReason}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="grid content-start gap-4 lg:col-span-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Serviços e peças</CardTitle>
              {itemsEditable && (
                <Button aria-keyshortcuts="n" size="sm" variant="outline" onClick={() => setItemDialog('new')}>
                  <Plus aria-hidden /> Adicionar item
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {order.items.length === 0 ? (
                <EmptyState title="Nenhum item adicionado" description="Adicione serviços, peças ou mão de obra para montar o orçamento." />
              ) : isPhone ? (
                <ItemCards order={order} actions={itemActions} />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead className="text-right">Qtd.</TableHead>
                      <TableHead className="hidden text-right sm:table-cell">Unitário</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="w-24 text-right">
                        <span className="sr-only">Ações</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {order.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="whitespace-normal">
                          <span className="font-medium">{item.description}</span>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <span>{itemTypeLabels[item.type]}</span>
                            {item.mechanicName && <span>· {item.mechanicName}</span>}
                            <PartStatus item={item} />
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatNumber(item.quantity)}
                          {item.unit ? ` ${item.unit}` : ''}
                        </TableCell>
                        <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatCurrency(item.unitPrice)}</TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatCurrency(item.total)}
                          {item.discount > 0 && (
                            <span className="block text-xs font-normal text-muted-foreground">desc. {formatCurrency(item.discount)}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">{itemActions(item)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={3} className="text-right">
                        Subtotal
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(order.subtotal)}</TableCell>
                      <TableCell />
                    </TableRow>
                    {order.discount > 0 && (
                      <TableRow>
                        <TableCell colSpan={3} className="text-right">
                          Desconto
                        </TableCell>
                        <TableCell className="text-right tabular-nums">−{formatCurrency(order.discount)}</TableCell>
                        <TableCell />
                      </TableRow>
                    )}
                    <TableRow className="text-base">
                      <TableCell colSpan={3} className="text-right font-semibold">
                        Total
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(order.total)}</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableFooter>
                </Table>
              )}
            </CardContent>
          </Card>

          <AttendanceCard order={order} />
          <IntakeCard order={order} />
        </div>

        <div className="grid content-start gap-4">
          <WorkOrderFinancePanel order={order} />
          <Card>
            <CardHeader>
              <CardTitle>Cliente e veículo</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <div>
                <Link to={`/clientes/${order.customerId}`} className="font-medium hover:underline">
                  {order.customerName}
                </Link>
                <p className="text-muted-foreground">{formatPhone(order.customerPhone)}</p>
              </div>
              <div>
                <Link to={`/veiculos/${order.vehicleId}`} className="font-mono font-semibold hover:underline">
                  {formatPlate(order.vehiclePlate)}
                </Link>
                <p className="text-muted-foreground">
                  {order.vehicleBrand} {order.vehicleModel} {order.vehicleModelYear}
                </p>
                <p className="text-muted-foreground">Entrada com {formatNumber(order.entryMileage)} km</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Histórico</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="relative grid gap-4 border-l pl-4">
                {order.history.map((h) => (
                  <li key={h.id} className="relative text-sm">
                    <span className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-primary" aria-hidden />
                    <p>{h.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {h.userName ?? 'Sistema'} · {formatDateTime(h.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>

      {itemDialog && <ItemFormDialog order={order} item={itemDialog === 'new' ? null : itemDialog} onClose={() => setItemDialog(null)} />}
      {invoicing && <InvoiceDialog order={order} onClose={() => setInvoicing(false)} />}
      {sendingQuote && <SendQuoteDialog order={order} onClose={() => setSendingQuote(false)} />}
      {reasonDialog && <ReasonDialog order={order} kind={reasonDialog} onClose={() => setReasonDialog(null)} />}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remover item?"
        description={
          removing?.stockStatus === 'Applied'
            ? 'Esta peça já foi aplicada e será devolvida ao estoque.'
            : `"${removing?.description}" sairá da ordem de serviço.`
        }
        confirmLabel="Remover"
        destructive
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id, { onSettled: () => setRemoving(null) })}
      />
      {isPhone && <OrderActionBar actions={actions} />}
    </>
  )
}

/** Phone version of the items table: one block per item, totals below. */
function ItemCards({ order, actions }: { order: WorkOrderDetails; actions: (item: WorkOrderItem) => ReactNode }) {
  return (
    <div>
      <ul aria-label="Itens da ordem de serviço" className="divide-y">
        {order.items.map((item) => (
          <li key={item.id} className="flex items-start gap-2 py-3 first:pt-0">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{item.description}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>{itemTypeLabels[item.type]}</span>
                {item.mechanicName && <span>· {item.mechanicName}</span>}
                <PartStatus item={item} />
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-2 text-sm tabular-nums">
                <span className="text-muted-foreground">
                  {formatNumber(item.quantity)}
                  {item.unit ? ` ${item.unit}` : ''} × {formatCurrency(item.unitPrice)}
                  {item.discount > 0 && ` − ${formatCurrency(item.discount)}`}
                </span>
                <span className="font-medium">{formatCurrency(item.total)}</span>
              </div>
            </div>
            <div className="-mr-1.5 flex shrink-0">{actions(item)}</div>
          </li>
        ))}
      </ul>
      <dl className="mt-1 grid gap-1 rounded-lg bg-muted/50 px-3 py-2.5 text-sm tabular-nums">
        <div className="flex justify-between">
          <dt>Subtotal</dt>
          <dd>{formatCurrency(order.subtotal)}</dd>
        </div>
        {order.discount > 0 && (
          <div className="flex justify-between">
            <dt>Desconto</dt>
            <dd>−{formatCurrency(order.discount)}</dd>
          </div>
        )}
        <div className="flex justify-between text-base font-semibold">
          <dt>Total</dt>
          <dd>{formatCurrency(order.total)}</dd>
        </div>
      </dl>
    </div>
  )
}

function PartStatus({ item }: { item: WorkOrderItem }) {
  if (item.stockStatus === 'Applied')
    return (
      <Badge variant="outline" className="text-[10px]">
        Aplicada
      </Badge>
    )
  if (item.stockStatus === 'Returned')
    return (
      <Badge variant="outline" className="text-[10px]">
        Devolvida ao estoque
      </Badge>
    )
  if (item.stockStatus === 'Pending' && item.availableStock !== null && item.availableStock < item.quantity)
    return (
      <Badge variant="destructive" className="text-[10px]">
        Estoque insuficiente ({formatNumber(item.availableStock)})
      </Badge>
    )
  return null
}

function AttendanceCard({ order }: { order: WorkOrderDetails }) {
  const { can } = useAuth()
  const [editing, setEditing] = useState(false)
  const [diagnosis, setDiagnosis] = useState(order.diagnosis ?? '')
  const [details, setDetails] = useState(false)
  const save = useOrderMutation(order, (text: string) => workOrdersService.setDiagnosis(order.id, text), 'Diagnóstico salvo.')
  const open = editableStatuses.includes(order.status)
  const canDiagnose = open && (can(Permissions.workOrdersManage) || can(Permissions.workOrdersExecute))

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Atendimento</CardTitle>
        {open && can(Permissions.workOrdersManage) && (
          <Button size="sm" variant="outline" onClick={() => setDetails(true)}>
            <Pencil aria-hidden /> Editar dados
          </Button>
        )}
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        <div>
          <h3 className="text-xs text-muted-foreground">Problema relatado</h3>
          <p className="mt-0.5 whitespace-pre-wrap">{order.reportedProblem}</p>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <h3 className="text-xs text-muted-foreground">Diagnóstico técnico</h3>
            {canDiagnose && !editing && (
              <Button size="xs" variant="ghost" onClick={() => setEditing(true)}>
                {order.diagnosis ? 'Editar' : 'Registrar'}
              </Button>
            )}
          </div>
          {editing ? (
            <div className="mt-1 grid gap-2">
              <Textarea
                aria-label="Diagnóstico técnico"
                rows={4}
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                maxLength={4000}
              />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditing(false)}>
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  disabled={!diagnosis.trim() || save.isPending}
                  onClick={() => save.mutate(diagnosis, { onSuccess: () => setEditing(false) })}
                >
                  Salvar diagnóstico
                </Button>
              </div>
            </div>
          ) : (
            <p className="mt-0.5 whitespace-pre-wrap">{order.diagnosis ?? 'Ainda não registrado.'}</p>
          )}
        </div>
        {order.internalNotes && (
          <div>
            <h3 className="text-xs text-muted-foreground">Observações internas</h3>
            <p className="mt-0.5 whitespace-pre-wrap">{order.internalNotes}</p>
          </div>
        )}
      </CardContent>
      {details && <DetailsDialog order={order} onClose={() => setDetails(false)} />}
    </Card>
  )
}

function DetailsDialog({ order, onClose }: { order: WorkOrderDetails; onClose: () => void }) {
  const [problem, setProblem] = useState(order.reportedProblem)
  const [expected, setExpected] = useState(order.expectedDeliveryAt ?? '')
  const [notes, setNotes] = useState(order.internalNotes ?? '')
  const [discount, setDiscount] = useState(String(order.discount))
  const save = useOrderMutation(
    order,
    () =>
      workOrdersService.update(order.id, {
        reportedProblem: problem,
        expectedDeliveryAt: expected || null,
        internalNotes: notes.trim() || null,
        discount: Number(discount) || 0,
      }),
    'Dados atualizados.',
  )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar dados da OS</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <FormField label="Problema relatado" htmlFor="problem" required>
            <Textarea id="problem" rows={3} value={problem} onChange={(e) => setProblem(e.target.value)} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Previsão de entrega" htmlFor="expected">
              <Input id="expected" type="date" value={expected} onChange={(e) => setExpected(e.target.value)} />
            </FormField>
            <FormField label="Desconto na OS" htmlFor="orderDiscount" hint={`Subtotal: ${formatCurrency(order.subtotal)}`}>
              <MoneyInput id="orderDiscount" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            </FormField>
          </div>
          <FormField label="Observações internas" htmlFor="notes">
            <Textarea id="notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!problem.trim() || save.isPending} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ReasonDialog({ order, kind, onClose }: { order: WorkOrderDetails; kind: 'cancel' | 'reopen'; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const isCancel = kind === 'cancel'
  const save = useOrderMutation(
    order,
    (text: string) => (isCancel ? workOrdersService.cancel(order.id, text) : workOrdersService.reopen(order.id, text)),
    isCancel ? 'Ordem de serviço cancelada.' : 'Ordem de serviço reaberta.',
  )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isCancel ? 'Cancelar ordem de serviço' : 'Reabrir ordem de serviço'}</DialogTitle>
          <DialogDescription>
            {isCancel ? 'Esta ação é definitiva. Peças já aplicadas voltam ao estoque.' : 'A ordem de serviço volta para execução.'}
          </DialogDescription>
        </DialogHeader>
        <FormField label="Motivo" htmlFor="reason" required>
          <Textarea id="reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
        </FormField>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Voltar
          </Button>
          <Button
            variant={isCancel ? 'destructive' : 'default'}
            disabled={!reason.trim() || save.isPending}
            onClick={() => save.mutate(reason, { onSuccess: onClose })}
          >
            {isCancel ? 'Cancelar OS' : 'Reabrir'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
