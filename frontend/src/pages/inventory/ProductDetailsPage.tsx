import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { ErrorState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/contexts/useAuth'
import { productsService } from '@/services/inventory'
import { formatCurrency, formatNumber } from '@/utils/format'
import { notifyError } from '@/utils/form'
import { Permissions } from '@/utils/permissions'
import { Info } from '../customers/CustomerDetailsPage'
import { MovementsTable } from './MovementsTable'
import { ProductFormDialog } from './ProductFormDialog'
import { StockActionDialog, type StockAction } from './StockActionDialog'
import { StockLevelBadge } from './StockPage'

export function ProductDetailsPage() {
  const { id } = useParams()
  const { can } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [action, setAction] = useState<StockAction | null>(null)
  const query = useQuery({ queryKey: ['product', id], queryFn: () => productsService.get(id!) })

  const remove = useMutation({
    mutationFn: () => productsService.remove(id!),
    onSuccess: () => {
      toast.success('Produto excluído.')
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      navigate('/estoque')
    },
    onError: (e) => {
      setDeleting(false)
      notifyError(e)
    },
  })

  if (query.isPending) return <LoadingRows rows={6} />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  const p = query.data
  const canManage = can(Permissions.stockManage)

  return (
    <>
      <PageHeader
        title={p.name}
        description={`SKU ${p.sku}${p.isActive ? '' : ' · inativo'}`}
        actions={
          <>
            {canManage && (
              <Button onClick={() => setAction('entry')}>
                <ArrowDownToLine aria-hidden /> Entrada
              </Button>
            )}
            {canManage && (
              <Button variant="outline" onClick={() => setAction('exit')}>
                <ArrowUpFromLine aria-hidden /> Saída
              </Button>
            )}
            {can(Permissions.stockAdjust) && (
              <Button variant="outline" onClick={() => setAction('adjust')}>
                <ClipboardCheck aria-hidden /> Ajustar
              </Button>
            )}
            {canManage && (
              <Button variant="outline" size="icon" aria-label="Editar produto" onClick={() => setEditing(true)}>
                <Pencil />
              </Button>
            )}
            {canManage && (
              <Button variant="outline" size="icon" aria-label="Excluir produto" onClick={() => setDeleting(true)}>
                <Trash2 />
              </Button>
            )}
          </>
        }
      />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Saldo: {formatNumber(p.quantityOnHand)} {p.unit} <StockLevelBadge product={p} />
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
            <Info label="Estoque mínimo" value={`${formatNumber(p.minimumStock)} ${p.unit}`} />
            <Info label="Custo médio" value={formatCurrency(p.costPrice)} />
            <Info label="Preço de venda" value={formatCurrency(p.salePrice)} />
            <Info label="Categoria" value={p.categoryName} />
            <Info label="Marca" value={p.brand ?? '—'} />
            <Info label="Fornecedor" value={p.supplierName ?? '—'} />
          </dl>
          {p.description && <p className="mt-4 text-sm text-muted-foreground">{p.description}</p>}
        </CardContent>
      </Card>

      <h2 className="mb-3 text-base font-semibold">Histórico de movimentações</h2>
      <MovementsTable productId={p.id} />

      {editing && <ProductFormDialog product={p} onClose={() => setEditing(false)} />}
      {action && <StockActionDialog product={p} action={action} onClose={() => setAction(null)} />}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Excluir produto?"
        description="O produto sairá das listagens. O histórico de movimentações é preservado."
        confirmLabel="Excluir"
        destructive
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </>
  )
}
