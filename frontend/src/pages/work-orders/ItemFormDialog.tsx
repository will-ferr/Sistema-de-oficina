import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { FormField } from '@/components/shared/FormField'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/contexts/useAuth'
import { productsService } from '@/services/inventory'
import { employeesService, serviceOfferingsService } from '@/services/registry'
import { workOrdersService } from '@/services/workOrders'
import type { WorkOrderDetails, WorkOrderItem } from '@/types/workOrders'
import { formatCurrency, formatNumber } from '@/utils/format'
import { handleFormError } from '@/utils/form'
import { Permissions } from '@/utils/permissions'
import { MoneyInput } from '@/components/shared/MoneyInput'

const schema = z
  .object({
    type: z.enum(['Service', 'Product', 'Labor']),
    catalogId: z.string(),
    description: z.string().trim().max(250),
    quantity: z.coerce.number<number>().positive('A quantidade deve ser maior que zero.'),
    unitPrice: z.coerce.number<number>().min(0, 'O valor não pode ser negativo.'),
    discount: z.coerce.number<number>().min(0, 'O desconto não pode ser negativo.'),
    mechanicId: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.type !== 'Labor' && !v.catalogId) ctx.addIssue({ code: 'custom', path: ['catalogId'], message: 'Selecione um item do catálogo.' })
    if (v.type === 'Labor' && !v.description) ctx.addIssue({ code: 'custom', path: ['description'], message: 'Descreva a mão de obra.' })
    if (v.discount > v.quantity * v.unitPrice)
      ctx.addIssue({ code: 'custom', path: ['discount'], message: 'O desconto não pode ser maior que o valor do item.' })
  })
type FormValues = z.infer<typeof schema>

/** Adds a service, part or labor to the order, or edits an existing item. */
export function ItemFormDialog({ order, item, onClose }: { order: WorkOrderDetails; item: WorkOrderItem | null; onClose: () => void }) {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: item
      ? {
          type: item.type,
          catalogId: item.serviceOfferingId ?? item.productId ?? '',
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discount: item.discount,
          mechanicId: item.mechanicId ?? '',
        }
      : { type: 'Service', catalogId: '', description: '', quantity: 1, unitPrice: 0, discount: 0, mechanicId: '' },
  })
  const { errors } = form.formState
  const type = useWatch({ control: form.control, name: 'type' })
  const catalogId = useWatch({ control: form.control, name: 'catalogId' })

  const services = useQuery({
    queryKey: ['services', 'options', order.vehicleType],
    queryFn: () => serviceOfferingsService.list({ isActive: true, applicability: order.vehicleType, pageSize: 100 }),
    enabled: type === 'Service' && !item,
  })
  const products = useQuery({
    queryKey: ['products', 'options'],
    queryFn: () => productsService.list({ isActive: true, pageSize: 100 }),
    enabled: type === 'Product' && !item,
  })
  const mechanics = useQuery({
    queryKey: ['employees', 'options'],
    queryFn: () => employeesService.list({ status: 'Active', pageSize: 100 }),
    enabled: can(Permissions.employeesView),
  })

  // Choosing from the catalog fills in the current price.
  useEffect(() => {
    if (item || !catalogId) return
    const price =
      type === 'Service'
        ? services.data?.items.find((s) => s.id === catalogId)?.defaultPrice
        : products.data?.items.find((p) => p.id === catalogId)?.salePrice
    if (price !== undefined) form.setValue('unitPrice', price)
  }, [catalogId, type, item, services.data, products.data, form])

  const selectedProduct = type === 'Product' ? products.data?.items.find((p) => p.id === catalogId) : undefined

  const mutation = useMutation({
    mutationFn: (v: FormValues) => {
      const mechanicId = v.type === 'Product' ? null : v.mechanicId || null
      if (item) {
        return workOrdersService.updateItem(order.id, item.id, {
          description: v.description,
          quantity: v.quantity,
          unitPrice: v.unitPrice,
          discount: v.discount,
          mechanicId,
        })
      }
      return workOrdersService.addItem(order.id, {
        type: v.type,
        serviceOfferingId: v.type === 'Service' ? v.catalogId : null,
        productId: v.type === 'Product' ? v.catalogId : null,
        description: v.type === 'Labor' ? v.description : null,
        quantity: v.quantity,
        unitPrice: v.unitPrice,
        discount: v.discount,
        mechanicId,
      })
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['work-order', order.id], updated)
      void queryClient.invalidateQueries({ queryKey: ['work-orders'] })
      if (updated.status === 'AwaitingApproval' && order.status !== 'AwaitingApproval')
        toast.warning('O valor passou do aprovado: a OS voltou para aprovação do cliente.')
      else toast.success(item ? 'Item atualizado.' : 'Item adicionado.')
      onClose()
    },
    onError: (e) => handleFormError(e, form.setError),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{item ? 'Editar item' : 'Adicionar item'}</DialogTitle>
        </DialogHeader>
        <form id="item-form" className="grid gap-4 sm:grid-cols-6" onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
          {!item && (
            <FormField label="Tipo" htmlFor="type" required className="sm:col-span-6">
              <NativeSelect
                id="type"
                {...form.register('type', {
                  onChange: () => {
                    form.setValue('catalogId', '')
                    form.setValue('unitPrice', 0)
                  },
                })}
              >
                <option value="Service">Serviço do catálogo</option>
                <option value="Product">Peça ou produto</option>
                <option value="Labor">Mão de obra avulsa</option>
              </NativeSelect>
            </FormField>
          )}

          {!item && type === 'Service' && (
            <FormField label="Serviço" htmlFor="catalogId" error={errors.catalogId?.message} required className="sm:col-span-6">
              <NativeSelect id="catalogId" aria-invalid={!!errors.catalogId} {...form.register('catalogId')}>
                <option value="">Selecione…</option>
                {services.data?.items.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {formatCurrency(s.defaultPrice)}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          )}

          {!item && type === 'Product' && (
            <FormField
              label="Produto"
              htmlFor="catalogId"
              error={errors.catalogId?.message}
              required
              className="sm:col-span-6"
              hint={
                selectedProduct
                  ? `Disponível em estoque: ${formatNumber(selectedProduct.quantityOnHand)} ${selectedProduct.unit}`
                  : undefined
              }
            >
              <NativeSelect id="catalogId" aria-invalid={!!errors.catalogId} {...form.register('catalogId')}>
                <option value="">Selecione…</option>
                {products.data?.items.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku}) · {formatNumber(p.quantityOnHand)} {p.unit}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          )}

          {(item || type === 'Labor') && (
            <FormField label="Descrição" htmlFor="description" error={errors.description?.message} required className="sm:col-span-6">
              <Input id="description" aria-invalid={!!errors.description} {...form.register('description')} />
            </FormField>
          )}

          <FormField label="Quantidade" htmlFor="quantity" error={errors.quantity?.message} required className="sm:col-span-2">
            <Input
              id="quantity"
              type="number"
              step="0.001"
              min={0}
              inputMode="decimal"
              aria-invalid={!!errors.quantity}
              {...form.register('quantity')}
            />
          </FormField>
          <FormField label="Valor unitário" htmlFor="unitPrice" error={errors.unitPrice?.message} required className="sm:col-span-2">
            <MoneyInput id="unitPrice" aria-invalid={!!errors.unitPrice} {...form.register('unitPrice')} />
          </FormField>
          <FormField label="Desconto" htmlFor="discount" error={errors.discount?.message} className="sm:col-span-2">
            <MoneyInput id="discount" aria-invalid={!!errors.discount} {...form.register('discount')} />
          </FormField>

          {type !== 'Product' && can(Permissions.employeesView) && (
            <FormField label="Mecânico responsável" htmlFor="mechanicId" className="sm:col-span-6">
              <NativeSelect id="mechanicId" {...form.register('mechanicId')}>
                <option value="">Não definido</option>
                {mechanics.data?.items.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.position}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="item-form" disabled={mutation.isPending}>
            {mutation.isPending ? 'Salvando…' : item ? 'Salvar item' : 'Adicionar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
