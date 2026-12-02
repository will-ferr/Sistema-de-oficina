import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { SortableHead } from '@/components/shared/SortableHead'
import { CardList } from '@/components/shared/CardList'
import { useIsPhone } from '@/hooks/useMediaQuery'
import { Plus } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { Pagination, SearchBar } from '@/components/shared/ListControls'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { ErrorState, ListEmptyState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/contexts/useAuth'
import { useListState } from '@/hooks/useListState'
import { formatPurchaseNumber, purchaseOrdersService, purchaseStatusLabels } from '@/services/purchaseOrders'
import { formatCurrency, formatDate } from '@/utils/format'
import { Permissions } from '@/utils/permissions'

export function PurchaseOrdersPage() {
  const isPhone = useIsPhone()
  const { can } = useAuth()
  const navigate = useNavigate()
  const list = useListState({ status: '' })
  const sorting = { sort: list.sort, setSort: list.setSort, defaultSort: '-number' }
  const query = useQuery({
    queryKey: ['purchase-orders', list.params],
    queryFn: () => purchaseOrdersService.list(list.params),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <PageHeader
        title="Compras"
        description="Pedidos aos fornecedores. O recebimento dá entrada no estoque e pode gerar a conta a pagar."
        actions={
          can(Permissions.stockManage) && (
            <Button aria-keyshortcuts="n" render={<Link to="/compras/novo" />}>
              <Plus aria-hidden /> Novo pedido
            </Button>
          )
        }
      />
      <SearchBar value={list.search} onChange={list.setSearch} placeholder="Buscar por número ou fornecedor">
        <NativeSelect aria-label="Situação" value={list.filters.status} onChange={(e) => list.setFilter('status', e.target.value)}>
          <option value="">Todas as situações</option>
          {Object.entries(purchaseStatusLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </SearchBar>

      {query.isPending && <LoadingRows />}
      {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
      {query.data?.totalCount === 0 && (
        <ListEmptyState
          filtered={list.isFiltered}
          onClear={list.clearFilters}
          emptyTitle="Nenhum pedido de compra"
          emptyDescription="Crie um pedido a partir dos produtos com estoque baixo."
          notFoundTitle="Nenhum pedido encontrado"
        />
      )}
      {query.data && query.data.totalCount > 0 && (
        <>
          {isPhone ? (
            <CardList
              label="Pedidos de compra"
              rows={query.data.items.map((o) => ({
                id: o.id,
                to: `/compras/${o.id}`,
                title: <span className="font-mono">{formatPurchaseNumber(o.number)}</span>,
                aside: formatCurrency(o.total),
                details: [
                  `${o.supplierName} · ${o.itemCount} ${o.itemCount === 1 ? 'produto' : 'produtos'}`,
                  o.expectedAt ? `Previsão ${formatDate(o.expectedAt)}` : null,
                ],
                badge: <Badge variant={o.status === 'Canceled' ? 'outline' : 'secondary'}>{purchaseStatusLabels[o.status]}</Badge>,
              }))}
            />
          ) : (
            <div className="rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableHead column="number" state={sorting} descendingFirst>
                      Número
                    </SortableHead>
                    <SortableHead column="supplier" state={sorting}>
                      Fornecedor
                    </SortableHead>
                    <SortableHead column="status" state={sorting}>
                      Situação
                    </SortableHead>
                    <SortableHead column="expectedAt" state={sorting} className="hidden md:table-cell">
                      Previsão
                    </SortableHead>
                    <SortableHead column="total" state={sorting} className="text-right" descendingFirst>
                      Total
                    </SortableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.items.map((o) => (
                    <TableRow key={o.id} className="cursor-pointer" onClick={() => navigate(`/compras/${o.id}`)}>
                      <TableCell>
                        <Link
                          to={`/compras/${o.id}`}
                          className="font-mono text-sm font-semibold hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {formatPurchaseNumber(o.number)}
                        </Link>
                      </TableCell>
                      <TableCell>
                        {o.supplierName}
                        <span className="block text-xs text-muted-foreground">
                          {o.itemCount} {o.itemCount === 1 ? 'produto' : 'produtos'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={o.status === 'Canceled' ? 'outline' : 'secondary'}>{purchaseStatusLabels[o.status]}</Badge>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{o.expectedAt ? formatDate(o.expectedAt) : '—'}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(o.total)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <Pagination
            page={query.data.page}
            totalPages={query.data.totalPages}
            totalCount={query.data.totalCount}
            onPageChange={list.setPage}
          />
        </>
      )}
    </>
  )
}
