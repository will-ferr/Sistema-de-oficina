import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { FormField } from '@/components/shared/FormField'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/contexts/useAuth'
import { productsService } from '@/services/inventory'
import { categoriesService, suppliersService } from '@/services/registry'
import { productUnits, type Product } from '@/types/inventory'
import { handleFormError } from '@/utils/form'
import { Permissions } from '@/utils/permissions'
import { MoneyInput } from '@/components/shared/MoneyInput'

const money = (label: string) => z.coerce.number<number>().min(0, `${label} não pode ser negativo.`)

const schema = z.object({
  sku: z.string().trim().min(1, 'Informe o código/SKU.').max(40),
  name: z.string().trim().min(1, 'Informe o nome.').max(150),
  description: z.string().max(1000),
  categoryId: z.string().min(1, 'Selecione a categoria.'),
  brand: z.string().max(80),
  supplierId: z.string(),
  unit: z.enum(productUnits),
  costPrice: money('O custo'),
  salePrice: money('O preço de venda'),
  minimumStock: z.coerce.number<number>().min(0, 'O estoque mínimo não pode ser negativo.'),
  initialQuantity: z.coerce.number<number>().min(0, 'A quantidade não pode ser negativa.'),
  isActive: z.boolean(),
})
type FormValues = z.infer<typeof schema>

export function ProductFormDialog({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const categories = useQuery({ queryKey: ['categories', 'Product'], queryFn: () => categoriesService.list('Product') })
  const suppliers = useQuery({
    queryKey: ['suppliers', 'options'],
    queryFn: () => suppliersService.list({ pageSize: 100 }),
    enabled: can(Permissions.suppliersView),
  })
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: product
      ? {
          sku: product.sku,
          name: product.name,
          description: product.description ?? '',
          categoryId: product.categoryId,
          brand: product.brand ?? '',
          supplierId: product.supplierId ?? '',
          unit: product.unit as FormValues['unit'],
          costPrice: product.costPrice,
          salePrice: product.salePrice,
          minimumStock: product.minimumStock,
          initialQuantity: 0,
          isActive: product.isActive,
        }
      : {
          sku: '',
          name: '',
          description: '',
          categoryId: '',
          brand: '',
          supplierId: '',
          unit: 'UN',
          costPrice: 0,
          salePrice: 0,
          minimumStock: 0,
          initialQuantity: 0,
          isActive: true,
        },
  })
  const { errors } = form.formState

  const mutation = useMutation({
    mutationFn: (v: FormValues) => {
      const input = { ...v, description: v.description.trim() || null, brand: v.brand.trim() || null, supplierId: v.supplierId || null }
      return product ? productsService.update(product.id, input) : productsService.create(input)
    },
    onSuccess: (saved) => {
      toast.success(product ? 'Produto atualizado.' : 'Produto cadastrado.')
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      void queryClient.invalidateQueries({ queryKey: ['stock-movements'] })
      queryClient.setQueryData(['product', saved.id], saved)
      onClose()
    },
    onError: (e) => handleFormError(e, form.setError),
  })
  const field = (name: keyof FormValues) => ({ id: name, 'aria-invalid': !!errors[name], ...form.register(name) })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{product ? 'Editar produto' : 'Novo produto'}</DialogTitle>
        </DialogHeader>
        <form id="product-form" className="grid gap-4 sm:grid-cols-6" onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
          <FormField label="Código/SKU" htmlFor="sku" error={errors.sku?.message} required className="sm:col-span-2">
            <Input className="font-mono uppercase" {...field('sku')} />
          </FormField>
          <FormField label="Nome" htmlFor="name" error={errors.name?.message} required className="sm:col-span-4">
            <Input {...field('name')} />
          </FormField>
          <FormField label="Categoria" htmlFor="categoryId" error={errors.categoryId?.message} required className="sm:col-span-2">
            <NativeSelect {...field('categoryId')}>
              <option value="">Selecione…</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Marca" htmlFor="brand" error={errors.brand?.message} className="sm:col-span-2">
            <Input {...field('brand')} />
          </FormField>
          <FormField label="Fornecedor" htmlFor="supplierId" className="sm:col-span-2">
            <NativeSelect {...field('supplierId')}>
              <option value="">Nenhum</option>
              {suppliers.data?.items.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Unidade" htmlFor="unit" required className="sm:col-span-2">
            <NativeSelect {...field('unit')}>
              {productUnits.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Preço de custo" htmlFor="costPrice" error={errors.costPrice?.message} required className="sm:col-span-2">
            <MoneyInput {...field('costPrice')} />
          </FormField>
          <FormField label="Preço de venda" htmlFor="salePrice" error={errors.salePrice?.message} required className="sm:col-span-2">
            <MoneyInput {...field('salePrice')} />
          </FormField>
          <FormField label="Estoque mínimo" htmlFor="minimumStock" error={errors.minimumStock?.message} required className="sm:col-span-3">
            <Input type="number" step="0.001" min={0} inputMode="decimal" {...field('minimumStock')} />
          </FormField>
          {!product && (
            <FormField
              label="Quantidade inicial"
              htmlFor="initialQuantity"
              error={errors.initialQuantity?.message}
              className="sm:col-span-3"
            >
              <Input type="number" step="0.001" min={0} inputMode="decimal" {...field('initialQuantity')} />
            </FormField>
          )}
          <FormField label="Descrição" htmlFor="description" error={errors.description?.message} className="sm:col-span-6">
            <Textarea rows={2} {...field('description')} />
          </FormField>
          <label className="flex items-center gap-2 text-sm sm:col-span-6">
            <input type="checkbox" className="accent-primary" {...form.register('isActive')} /> Produto ativo
          </label>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="product-form" disabled={mutation.isPending}>
            {mutation.isPending ? 'Salvando…' : 'Salvar produto'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
