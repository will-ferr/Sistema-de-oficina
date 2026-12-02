import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { SortableHead } from '@/components/shared/SortableHead'
import { CardList } from '@/components/shared/CardList'
import { useIsPhone } from '@/hooks/useMediaQuery'
import { AlertTriangle, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Pagination, SearchBar } from '@/components/shared/ListControls'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { ErrorState, ListEmptyState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/contexts/useAuth'
import { useListState, useTabParam } from '@/hooks/useListState'
import { productsService } from '@/services/inventory'
import { categoriesService } from '@/services/registry'
import type { Product } from '@/types/inventory'
import { formatCurrency, formatNumber } from '@/utils/format'
import { Permissions } from '@/utils/permissions'
import { MovementsTable } from './MovementsTable'
import { ProductFormDialog } from './ProductFormDialog'

export function StockLevelBadge({ product }: { product: Product }) {
  if (product.quantityOnHand === 0) return <Badge variant="destructive">Sem estoque</Badge>
  if (product.isLowStock)
    return <Badge className="bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">Estoque baixo</Badge>
  return null
}

export function StockPage() {
  const isPhone = useIsPhone()
  const { can } = useAuth()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const list = useListState({ categoryId: '', lowStock: '' })
  const sorting = { sort: list.sort, setSort: list.setSort, defaultSort: 'name' }
  const [tab, setTab] = useTabParam('produtos')
  const categories = useQuery({ queryKey: ['categories', 'Product'], queryFn: () => categoriesService.list('Product') })
  const query = useQuery({
    queryKey: ['products', list.params],
    queryFn: () => productsService.list(list.params),
    placeholderData: keepPreviousData,
  })
  const lowStock = useQuery({
    queryKey: ['products', 'low-stock-count'],
    queryFn: () => productsService.list({ lowStock: true, pageSize: 1 }),
  })
  const lowCount = lowStock.data?.totalCount ?? 0

  return (
    <>
      <PageHeader
        title="Estoque"
        description="Peças e produtos, saldos e movimentações."
        actions={
          can(Permissions.stockManage) && (
            <Button aria-keyshortcuts="n" onClick={() => setCreating(true)}>
              <Plus aria-hidden /> Novo produto
            </Button>
          )
        }
      />

      {lowCount > 0 && list.filters.lowStock !== 'true' && (
        <button
          type="button"
          onClick={() => list.setFilter('lowStock', 'true')}
          className="mb-4 flex w-full items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-left text-sm text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          {lowCount} {lowCount === 1 ? 'produto está' : 'produtos estão'} no estoque mínimo ou abaixo dele. Ver lista
        </button>
      )}
      {lowCount > 0 && can(Permissions.stockManage) && (
        <p className="-mt-2 mb-4 text-sm">
          <Link to="/compras/novo" className="font-medium text-primary hover:underline">
            Gerar pedido de compra com os itens em falta
          </Link>
        </p>
      )}

      <Tabs value={tab} onValueChange={(value) => setTab(String(value))}>
        <TabsList className="mb-4">
          <TabsTrigger value="produtos">Produtos</TabsTrigger>
          <TabsTrigger value="movimentacoes">Movimentações</TabsTrigger>
        </TabsList>

        <TabsContent value="produtos">
          <SearchBar value={list.search} onChange={list.setSearch} placeholder="Buscar por nome, SKU ou marca">
            <NativeSelect
              aria-label="Categoria"
              value={list.filters.categoryId}
              onChange={(e) => list.setFilter('categoryId', e.target.value)}
            >
              <option value="">Todas as categorias</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label="Nível de estoque"
              value={list.filters.lowStock}
              onChange={(e) => list.setFilter('lowStock', e.target.value)}
            >
              <option value="">Todos os níveis</option>
              <option value="true">Estoque baixo</option>
            </NativeSelect>
          </SearchBar>

          {query.isPending && <LoadingRows />}
          {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
          {query.data?.totalCount === 0 && (
            <ListEmptyState
              filtered={list.isFiltered}
              onClear={list.clearFilters}
              emptyTitle="Nenhum produto cadastrado"
              emptyDescription="Cadastre as peças com saldo e estoque mínimo para controlar a reposição."
              notFoundTitle="Nenhum produto encontrado"
            />
          )}
          {query.data && query.data.totalCount > 0 && (
            <>
              {isPhone ? (
                <CardList
                  label="Produtos"
                  rows={query.data.items.map((p) => ({
                    id: p.id,
                    to: `/estoque/${p.id}`,
                    title: p.name,
                    aside: `${formatNumber(p.quantityOnHand)} ${p.unit}`,
                    details: [`${p.sku}${p.brand ? ` · ${p.brand}` : ''}`, `Venda ${formatCurrency(p.salePrice)}`],
                    badge: <StockLevelBadge product={p} />,
                    muted: !p.isActive,
                  }))}
                />
              ) : (
                <div className="rounded-lg border bg-card">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <SortableHead column="name" state={sorting}>
                          Produto
                        </SortableHead>
                        <SortableHead column="category" state={sorting} className="hidden md:table-cell">
                          Categoria
                        </SortableHead>
                        <SortableHead column="quantity" state={sorting} className="text-right">
                          Saldo
                        </SortableHead>
                        <SortableHead column="minimum" state={sorting} className="hidden text-right sm:table-cell">
                          Mínimo
                        </SortableHead>
                        <SortableHead column="cost" state={sorting} className="hidden text-right lg:table-cell" descendingFirst>
                          Custo
                        </SortableHead>
                        <SortableHead column="price" state={sorting} className="hidden text-right sm:table-cell" descendingFirst>
                          Venda
                        </SortableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {query.data.items.map((p) => (
                        <TableRow
                          key={p.id}
                          className={p.isActive ? 'cursor-pointer' : 'cursor-pointer opacity-60'}
                          onClick={() => navigate(`/estoque/${p.id}`)}
                        >
                          <TableCell>
                            <Link to={`/estoque/${p.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                              {p.name}
                            </Link>
                            <span className="block font-mono text-xs text-muted-foreground">
                              {p.sku}
                              {p.brand ? ` · ${p.brand}` : ''}
                            </span>
                          </TableCell>
                          <TableCell className="hidden md:table-cell">{p.categoryName}</TableCell>
                          <TableCell className="text-right">
                            <span className="font-medium tabular-nums">
                              {formatNumber(p.quantityOnHand)} {p.unit}
                            </span>
                            <div className="mt-0.5">
                              <StockLevelBadge product={p} />
                            </div>
                          </TableCell>
                          <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatNumber(p.minimumStock)}</TableCell>
                          <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatCurrency(p.costPrice)}</TableCell>
                          <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatCurrency(p.salePrice)}</TableCell>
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
        </TabsContent>

        <TabsContent value="movimentacoes">
          <MovementsTable />
        </TabsContent>
      </Tabs>

      {creating && <ProductFormDialog product={null} onClose={() => setCreating(false)} />}
    </>
  )
}
