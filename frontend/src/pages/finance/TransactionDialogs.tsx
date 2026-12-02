import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { FormField } from '@/components/shared/FormField'
import { WhatsAppButton } from '@/components/shared/WhatsAppButton'
import { useWorkshop } from '@/hooks/useWorkshop'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { ErrorState, LoadingRows } from '@/components/shared/PageStates'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/contexts/useAuth'
import { financeService } from '@/services/finance'
import { categoriesService, suppliersService } from '@/services/registry'
import { paymentMethodLabels, type PaymentMethod, type Transaction, type TransactionType } from '@/types/finance'
import { formatCurrency, formatDate, todayIso } from '@/utils/format'
import { notifyError } from '@/utils/form'
import { Permissions } from '@/utils/permissions'
import { messages } from '@/utils/whatsapp'
import { formatOrderNumber } from '@/pages/work-orders/workOrderLabels'
import { TransactionStatusBadge } from './TransactionStatusBadge'
import { MoneyInput } from '@/components/shared/MoneyInput'

function useInvalidateFinance() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: ['finance'] })
}

export function NewTransactionDialog({ type, onClose }: { type: TransactionType; onClose: () => void }) {
  const invalidate = useInvalidateFinance()
  const { can } = useAuth()
  const isPayable = type === 'Payable'
  const [categoryId, setCategoryId] = useState('')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [installments, setInstallments] = useState('1')
  const [firstDueDate, setFirstDueDate] = useState(todayIso())
  const [supplierId, setSupplierId] = useState('')
  const [isInventoryPurchase, setIsInventoryPurchase] = useState(false)

  const categories = useQuery({
    queryKey: ['categories', isPayable ? 'Expense' : 'Revenue'],
    queryFn: () => categoriesService.list(isPayable ? 'Expense' : 'Revenue'),
  })
  const suppliers = useQuery({
    queryKey: ['suppliers', 'options'],
    queryFn: () => suppliersService.list({ pageSize: 100 }),
    enabled: isPayable && can(Permissions.suppliersView),
  })

  const count = Number(installments)
  const valid = categoryId && description.trim() && Number(amount) > 0 && count >= 1 && count <= 48 && firstDueDate

  const save = useMutation({
    mutationFn: () =>
      financeService.create({
        type,
        categoryId,
        description,
        amount: Number(amount),
        installments: count,
        firstDueDate,
        customerId: null,
        supplierId: supplierId || null,
        isInventoryPurchase: isPayable && isInventoryPurchase,
      }),
    onSuccess: () => {
      toast.success(isPayable ? 'Conta a pagar registrada.' : 'Conta a receber registrada.')
      void invalidate()
      onClose()
    },
    onError: notifyError,
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isPayable ? 'Nova conta a pagar' : 'Nova conta a receber'}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Descrição" htmlFor="txDescription" required className="sm:col-span-2">
            <Input id="txDescription" maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)} />
          </FormField>
          <FormField label="Categoria" htmlFor="txCategory" required>
            <NativeSelect id="txCategory" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Selecione…</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Valor total" htmlFor="txAmount" required>
            <MoneyInput id="txAmount" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </FormField>
          <FormField label="Parcelas" htmlFor="txInstallments" required>
            <Input
              id="txInstallments"
              type="number"
              min={1}
              max={48}
              value={installments}
              onChange={(e) => setInstallments(e.target.value)}
            />
          </FormField>
          <FormField label="Primeiro vencimento" htmlFor="txDue" required>
            <Input id="txDue" type="date" value={firstDueDate} onChange={(e) => setFirstDueDate(e.target.value)} />
          </FormField>
          {isPayable && can(Permissions.suppliersView) && (
            <FormField label="Fornecedor" htmlFor="txSupplier" className="sm:col-span-2">
              <NativeSelect id="txSupplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Nenhum</option>
                {suppliers.data?.items.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          )}
          {isPayable && (
            <label className="flex items-start gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                className="mt-0.5 accent-primary"
                checked={isInventoryPurchase}
                onChange={(e) => setIsInventoryPurchase(e.target.checked)}
              />
              <span>
                Compra de mercadoria para estoque{' '}
                <span className="block text-xs text-muted-foreground">
                  Não entra como despesa no lucro: o custo é contado quando a peça é usada.
                </span>
              </span>
            </label>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!valid || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Salvando…' : 'Registrar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function TransactionDetailsDialog({ transactionId, onClose }: { transactionId: string; onClose: () => void }) {
  const { can } = useAuth()
  const invalidate = useInvalidateFinance()
  const queryClient = useQueryClient()
  const queryKey = ['finance', 'transaction', transactionId]
  const query = useQuery({ queryKey, queryFn: () => financeService.get(transactionId) })
  const workshop = useWorkshop()
  const [reasonFor, setReasonFor] = useState<{ kind: 'cancel' } | { kind: 'reverse'; paymentId: string } | null>(null)
  const [reason, setReason] = useState('')

  const onSaved = (message: string) => {
    toast.success(message)
    setReasonFor(null)
    setReason('')
    void invalidate()
    void queryClient.invalidateQueries({ queryKey: ['work-order'] })
  }
  const confirm = useMutation({
    mutationFn: () =>
      reasonFor?.kind === 'reverse'
        ? financeService.reversePayment(transactionId, reasonFor.paymentId, reason)
        : financeService.cancel(transactionId, reason),
    onSuccess: () => onSaved(reasonFor?.kind === 'reverse' ? 'Pagamento estornado.' : 'Conta cancelada.'),
    onError: notifyError,
  })

  const canManage = can(Permissions.financeManage)
  const t = query.data?.transaction

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t?.description ?? 'Conta'}</DialogTitle>
          {t && (
            <DialogDescription>
              {t.categoryName} · vencimento {formatDate(t.dueDate)}
            </DialogDescription>
          )}
        </DialogHeader>
        {query.isPending && <LoadingRows rows={3} />}
        {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
        {t && query.data && (
          <div className="grid gap-4 text-sm">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <TransactionStatusBadge transaction={t} />
              <span>
                Valor: <strong className="tabular-nums">{formatCurrency(t.amount)}</strong>
              </span>
              <span>
                Pago: <strong className="tabular-nums">{formatCurrency(t.paidAmount)}</strong>
              </span>
              <span>
                Saldo: <strong className="tabular-nums">{formatCurrency(t.remaining)}</strong>
              </span>
            </div>
            {t.workOrderId && (
              <p>
                Origem:{' '}
                <Link to={`/ordens-servico/${t.workOrderId}`} className="font-mono font-semibold hover:underline">
                  {formatOrderNumber(t.workOrderNumber!)}
                </Link>
              </p>
            )}
            {query.data.cancelReason && <p className="text-muted-foreground">Motivo do cancelamento: {query.data.cancelReason}</p>}

            {canManage && t.remaining > 0 && t.status !== 'Canceled' && (
              <PaymentForm transaction={t} onSaved={() => onSaved('Pagamento registrado.')} />
            )}
            {t.isOverdue && t.type === 'Receivable' && t.customerName && (
              <div>
                <WhatsAppButton
                  size="sm"
                  phone={query.data.contactPhone}
                  label="Cobrar pelo WhatsApp"
                  message={messages.overdueInstallment({
                    workshop: workshop.name,
                    customer: t.customerName,
                    description: t.description,
                    dueDate: t.dueDate,
                    amount: t.remaining,
                  })}
                />
              </div>
            )}

            <section>
              <h3 className="mb-2 font-medium">Pagamentos</h3>
              {query.data.payments.length === 0 ? (
                <p className="text-muted-foreground">Nenhum pagamento registrado.</p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {query.data.payments.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                      <div className={p.reversedAt ? 'flex-1 text-muted-foreground line-through' : 'flex-1'}>
                        <span className="font-medium tabular-nums">{formatCurrency(p.amount)}</span> · {paymentMethodLabels[p.method]} ·{' '}
                        {formatDate(p.paidOn)}
                      </div>
                      {p.reversedAt ? (
                        <span className="text-xs text-muted-foreground">Estornado</span>
                      ) : (
                        canManage && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Estornar pagamento"
                            onClick={() => setReasonFor({ kind: 'reverse', paymentId: p.id })}
                          >
                            <Undo2 />
                          </Button>
                        )
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {reasonFor && (
              <div className="grid gap-2 rounded-lg border p-3">
                <FormField
                  label={reasonFor.kind === 'reverse' ? 'Motivo do estorno' : 'Motivo do cancelamento'}
                  htmlFor="txReason"
                  required
                >
                  <Input id="txReason" autoFocus maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
                </FormField>
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" onClick={() => setReasonFor(null)}>
                    Voltar
                  </Button>
                  <Button size="sm" variant="destructive" disabled={!reason.trim() || confirm.isPending} onClick={() => confirm.mutate()}>
                    Confirmar
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
        <DialogFooter>
          {t && canManage && !t.workOrderId && t.paidAmount === 0 && t.status !== 'Canceled' && !reasonFor && (
            <Button variant="outline" onClick={() => setReasonFor({ kind: 'cancel' })}>
              <Ban aria-hidden /> Cancelar conta
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PaymentForm({ transaction, onSaved }: { transaction: Transaction; onSaved: () => void }) {
  const [amount, setAmount] = useState(String(transaction.remaining))
  const [method, setMethod] = useState<PaymentMethod>('Pix')
  const [paidOn, setPaidOn] = useState(todayIso())
  const value = Number(amount)
  const valid = value > 0 && value <= transaction.remaining && paidOn

  const pay = useMutation({
    mutationFn: () => financeService.pay(transaction.id, { amount: value, method, paidOn, notes: null }),
    onSuccess: onSaved,
    onError: notifyError,
  })

  return (
    <section className="grid gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-4 sm:items-end">
      <FormField label="Valor" htmlFor="payAmount">
        <MoneyInput id="payAmount" max={transaction.remaining} value={amount} onChange={(e) => setAmount(e.target.value)} />
      </FormField>
      <FormField label="Forma" htmlFor="payMethod">
        <NativeSelect id="payMethod" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
          {Object.entries(paymentMethodLabels).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField label="Data" htmlFor="payDate">
        <Input id="payDate" type="date" max={todayIso()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
      </FormField>
      <Button disabled={!valid || pay.isPending} onClick={() => pay.mutate()}>
        {transaction.type === 'Receivable' ? 'Receber' : 'Pagar'}
      </Button>
    </section>
  )
}
