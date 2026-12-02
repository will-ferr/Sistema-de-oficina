import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { FormField, FormSection } from '@/components/shared/FormField'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { PageHeader } from '@/components/shared/PageStates'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { productsService } from '@/services/inventory'
import { purchaseOrdersService } from '@/services/purchaseOrders'
import { suppliersService } from '@/services/registry'
import { formatCurrency, formatNumber } from '@/utils/format'
import { notifyError } from '@/utils/form'
import { MoneyInput } from '@/components/shared/MoneyInput'

interface Line {
  productId: string
  name: string
  unit: string
  quantity: string
  unitCost: string
}

export function NewPurchaseOrderPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [supplierId, setSupplierId] = useState('')
  const [expectedAt, setExpectedAt] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [productToAdd, setProductToAdd] = useState('')
  const unsaved = useUnsavedChanges(!!supplierId || !!expectedAt || !!notes.trim() || lines.length > 0)

  const suppliers = useQuery({ queryKey: ['suppliers', 'options'], queryFn: () => suppliersService.list({ pageSize: 100 }) })
  const products = useQuery({ queryKey: ['products', 'options'], queryFn: () => productsService.list({ isActive: true, pageSize: 100 }) })

  const suggest = useMutation({
    mutationFn: () => purchaseOrdersService.suggestions(supplierId || undefined),
    onSuccess: (suggestions) => {
      if (suggestions.length === 0) return toast.info('Nenhum produto deste fornecedor está com estoque baixo.')
      setLines((current) => {
        const present = new Set(current.map((l) => l.productId))
        return [
          ...current,
          ...suggestions
            .filter((s) => !present.has(s.productId))
            .map((s) => ({
              productId: s.productId,
              name: `${s.name} (${s.sku})`,
              unit: s.unit,
              quantity: String(s.suggestedQuantity),
              unitCost: String(s.unitCost),
            })),
        ]
      })
    },
    onError: notifyError,
  })

  const addProduct = () => {
    const product = products.data?.items.find((p) => p.id === productToAdd)
    if (!product || lines.some((l) => l.productId === product.id)) return
    setLines([
      ...lines,
      {
        productId: product.id,
        name: `${product.name} (${product.sku})`,
        unit: product.unit,
        quantity: '1',
        unitCost: String(product.costPrice),
      },
    ])
    setProductToAdd('')
  }

  const update = (productId: string, change: Partial<Line>) =>
    setLines(lines.map((l) => (l.productId === productId ? { ...l, ...change } : l)))

  const total = lines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0), 0)
  const valid = supplierId && lines.length > 0 && lines.every((l) => Number(l.quantity) > 0 && Number(l.unitCost) >= 0)

  const save = useMutation({
    mutationFn: () =>
      purchaseOrdersService.create({
        supplierId,
        expectedAt: expectedAt || null,
        notes: notes.trim() || null,
        items: lines.map((l) => ({ productId: l.productId, quantity: Number(l.quantity), unitCost: Number(l.unitCost) })),
      }),
    onSuccess: (order) => {
      toast.success('Pedido de compra criado.')
      void queryClient.invalidateQueries({ queryKey: ['purchase-orders'] })
      unsaved.allowLeaving()
      navigate(`/compras/${order.id}`)
    },
    onError: notifyError,
  })

  return (
    <>
      <PageHeader
        title="Novo pedido de compra"
        description="Escolha o fornecedor e os produtos. O recebimento do pedido dá entrada no estoque."
      />
      {unsaved.dialog}
      <div className="grid max-w-5xl gap-5">
        <FormSection title="Fornecedor">
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Fornecedor" htmlFor="supplier" required className="sm:col-span-2">
              <NativeSelect id="supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Selecione…</option>
                {suppliers.data?.items.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Entrega prevista" htmlFor="expectedAt">
              <Input id="expectedAt" type="date" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} />
            </FormField>
          </div>
        </FormSection>

        <FormSection title="Produtos">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" disabled={!supplierId || suggest.isPending} onClick={() => suggest.mutate()}>
              <Sparkles aria-hidden /> Sugerir itens com estoque baixo
            </Button>
            <div className="flex flex-1 gap-2">
              <NativeSelect aria-label="Adicionar produto" value={productToAdd} onChange={(e) => setProductToAdd(e.target.value)}>
                <option value="">Adicionar outro produto…</option>
                {products.data?.items.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku}) · {formatNumber(p.quantityOnHand)} {p.unit}
                  </option>
                ))}
              </NativeSelect>
              <Button variant="outline" disabled={!productToAdd} onClick={addProduct}>
                Adicionar
              </Button>
            </div>
          </div>

          {lines.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead className="w-32">Quantidade</TableHead>
                  <TableHead className="w-36">Custo unitário</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="w-10">
                    <span className="sr-only">Remover</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((l) => (
                  <TableRow key={l.productId}>
                    <TableCell className="whitespace-normal">{l.name}</TableCell>
                    <TableCell>
                      <Input
                        aria-label={`Quantidade de ${l.name}`}
                        type="number"
                        min={0}
                        step="0.001"
                        value={l.quantity}
                        onChange={(e) => update(l.productId, { quantity: e.target.value })}
                      />
                    </TableCell>
                    <TableCell>
                      <MoneyInput
                        aria-label={`Custo de ${l.name}`}
                        value={l.unitCost}
                        onChange={(e) => update(l.productId, { unitCost: e.target.value })}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency((Number(l.quantity) || 0) * (Number(l.unitCost) || 0))}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remover ${l.name}`}
                        onClick={() => setLines(lines.filter((x) => x.productId !== l.productId))}
                      >
                        <Trash2 />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <p className="text-right font-medium">
            Total estimado: <span className="tabular-nums">{formatCurrency(total)}</span>
          </p>
        </FormSection>

        <FormSection title="Observações">
          <FormField label="Observações" htmlFor="notes">
            <Textarea id="notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
        </FormSection>

        <div className="flex justify-end gap-2">
          <Button variant="outline" render={<Link to="/compras" />}>
            Cancelar
          </Button>
          <Button disabled={!valid || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Salvando…' : 'Criar pedido'}
          </Button>
        </div>
      </div>
    </>
  )
}
