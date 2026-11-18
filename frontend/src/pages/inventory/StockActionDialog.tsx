import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { FormField } from '@/components/shared/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { productsService } from '@/services/inventory'
import type { Product } from '@/types/inventory'
import { formatNumber } from '@/utils/format'
import { handleFormError } from '@/utils/form'

export type StockAction = 'entry' | 'exit' | 'adjust'

const titles: Record<StockAction, string> = { entry: 'Entrada de estoque', exit: 'Saída de estoque', adjust: 'Ajuste de inventário' }

const schema = z.object({
  quantity: z.coerce.number<number>().min(0, 'A quantidade não pode ser negativa.'),
  unitCost: z.coerce.number<number>().min(0, 'O custo não pode ser negativo.'),
  reason: z.string().max(250),
})
type FormValues = z.infer<typeof schema>

export function StockActionDialog({ product, action, onClose }: { product: Product; action: StockAction; onClose: () => void }) {
  const queryClient = useQueryClient()
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { quantity: action === 'adjust' ? product.quantityOnHand : 1, unitCost: product.costPrice, reason: '' },
  })
  const { errors } = form.formState

  const mutation = useMutation({
    mutationFn: (v: FormValues) => {
      if (action === 'entry') return productsService.entry(product.id, { quantity: v.quantity, unitCost: v.unitCost, supplierId: null, reason: v.reason.trim() || null })
      if (action === 'exit') return productsService.exit(product.id, { quantity: v.quantity, reason: v.reason })
      return productsService.adjust(product.id, { newQuantity: v.quantity, reason: v.reason })
    },
    onSuccess: (movement) => {
      toast.success(`Movimentação registrada. Saldo: ${formatNumber(movement.balanceAfter)} ${movement.unit}.`)
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      void queryClient.invalidateQueries({ queryKey: ['product', product.id] })
      void queryClient.invalidateQueries({ queryKey: ['stock-movements'] })
      onClose()
    },
    onError: (e) => handleFormError(e, form.setError),
  })

  const submit = form.handleSubmit((v) => {
    if (action !== 'adjust' && v.quantity <= 0) return form.setError('quantity', { message: 'Informe uma quantidade maior que zero.' })
    if (action !== 'entry' && !v.reason.trim()) return form.setError('reason', { message: 'Informe o motivo.' })
    mutation.mutate(v)
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{titles[action]}</DialogTitle>
          <DialogDescription>{product.name} · saldo atual: {formatNumber(product.quantityOnHand)} {product.unit}</DialogDescription>
        </DialogHeader>
        <form id="stock-action" className="grid gap-4" onSubmit={submit} noValidate>
          <FormField label={action === 'adjust' ? `Quantidade contada (${product.unit})` : `Quantidade (${product.unit})`} htmlFor="quantity" error={errors.quantity?.message} required>
            <Input id="quantity" type="number" step="0.001" min={0} inputMode="decimal" aria-invalid={!!errors.quantity} {...form.register('quantity')} />
          </FormField>
          {action === 'entry' && (
            <FormField label="Custo unitário (R$)" htmlFor="unitCost" error={errors.unitCost?.message} required hint="O custo do produto é recalculado pela média ponderada.">
              <Input id="unitCost" type="number" step="0.01" min={0} inputMode="decimal" {...form.register('unitCost')} />
            </FormField>
          )}
          <FormField label="Motivo" htmlFor="reason" error={errors.reason?.message} required={action !== 'entry'}>
            <Input id="reason" placeholder={action === 'entry' ? 'Ex.: NF 1234' : action === 'exit' ? 'Ex.: peça danificada' : 'Ex.: contagem mensal'} aria-invalid={!!errors.reason} {...form.register('reason')} />
          </FormField>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="stock-action" disabled={mutation.isPending}>{mutation.isPending ? 'Registrando…' : 'Registrar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
