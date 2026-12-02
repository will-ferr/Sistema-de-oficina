import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Pagination, SearchBar } from '@/components/shared/ListControls'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { EmptyState, ErrorState, LoadingRows } from '@/components/shared/PageStates'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useListState } from '@/hooks/useListState'
import { cn } from '@/lib/utils'
import { productsService } from '@/services/inventory'
import type { StockMovementType } from '@/types/inventory'
import { formatDateTime, formatNumber } from '@/utils/format'

const movementLabels: Record<StockMovementType, string> = {
  Entry: 'Entrada',
  Exit: 'Saída',
  Adjustment: 'Ajuste',
  WorkOrderExit: 'Saída em OS',
  WorkOrderReturn: 'Devolução de OS',
}

/** Movement history: of one product when productId is given, otherwise of the whole stock. */
export function MovementsTable({ productId }: { productId?: string }) {
  const list = useListState({ type: '' }, 'mov')
  const params = { ...list.params, productId }
  const query = useQuery({
    queryKey: ['stock-movements', params],
    queryFn: () => productsService.movements(params),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <SearchBar value={list.search} onChange={list.setSearch} placeholder="Buscar por produto ou SKU">
        <NativeSelect aria-label="Tipo de movimentação" value={list.filters.type} onChange={(e) => list.setFilter('type', e.target.value)}>
          <option value="">Todos os tipos</option>
          {Object.entries(movementLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </SearchBar>

      {query.isPending && <LoadingRows />}
      {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
      {query.data?.totalCount === 0 && <EmptyState title="Nenhuma movimentação encontrada" />}
      {query.data && query.data.totalCount > 0 && (
        <>
          <div className="rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  {!productId && <TableHead>Produto</TableHead>}
                  <TableHead>Tipo</TableHead>
                  <TableHead className="text-right">Quantidade</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Saldo</TableHead>
                  <TableHead className="hidden md:table-cell">Motivo</TableHead>
                  <TableHead className="hidden lg:table-cell">Usuário</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.items.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(m.createdAt)}</TableCell>
                    {!productId && <TableCell className="font-medium">{m.productName}</TableCell>}
                    <TableCell>
                      <Badge variant="outline">{movementLabels[m.type]}</Badge>
                    </TableCell>
                    <TableCell
                      className={cn(
                        'text-right font-medium tabular-nums',
                        m.quantity > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive',
                      )}
                    >
                      {m.quantity > 0 ? '+' : ''}
                      {formatNumber(m.quantity)} {m.unit}
                    </TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatNumber(m.balanceAfter)}</TableCell>
                    <TableCell className="hidden max-w-xs truncate md:table-cell">{m.reason}</TableCell>
                    <TableCell className="hidden lg:table-cell">{m.userName ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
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
