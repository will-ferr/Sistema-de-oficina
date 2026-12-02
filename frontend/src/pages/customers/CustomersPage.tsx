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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/contexts/useAuth'
import { useListState } from '@/hooks/useListState'
import { customersService } from '@/services/registry'
import { formatPhone } from '@/utils/format'
import { optionsOf, personTypeLabels } from '@/utils/labels'
import { Permissions } from '@/utils/permissions'

export function CustomersPage() {
  const isPhone = useIsPhone()
  const { can } = useAuth()
  const navigate = useNavigate()
  const list = useListState({ type: '' })
  const sorting = { sort: list.sort, setSort: list.setSort, defaultSort: 'name' }
  const query = useQuery({
    queryKey: ['customers', list.params],
    queryFn: () => customersService.list(list.params),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Pessoas físicas e jurídicas atendidas pela oficina."
        actions={
          can(Permissions.customersManage) && (
            <Button aria-keyshortcuts="n" render={<Link to="/clientes/novo" />}>
              <Plus aria-hidden /> Novo cliente
            </Button>
          )
        }
      />

      <SearchBar value={list.search} onChange={list.setSearch} placeholder="Buscar por nome, CPF/CNPJ, telefone ou e-mail">
        <NativeSelect aria-label="Tipo de pessoa" value={list.filters.type} onChange={(e) => list.setFilter('type', e.target.value)}>
          <option value="">Todos os tipos</option>
          {optionsOf(personTypeLabels).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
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
          emptyTitle="Nenhum cliente cadastrado"
          emptyDescription="Cadastre o primeiro cliente para abrir ordens de serviço."
          notFoundTitle="Nenhum cliente encontrado"
        />
      )}

      {query.data && query.data.totalCount > 0 && (
        <>
          {isPhone ? (
            <CardList
              label="Clientes"
              rows={query.data.items.map((c) => ({
                id: c.id,
                to: `/clientes/${c.id}`,
                title: c.name,
                aside: `${c.vehicleCount} ${c.vehicleCount === 1 ? 'veículo' : 'veículos'}`,
                details: [formatPhone(c.phone), c.documentMasked],
                badge: (
                  <Badge variant="outline" className="text-[10px]">
                    {personTypeLabels[c.type]}
                  </Badge>
                ),
              }))}
            />
          ) : (
            <div className="rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableHead column="name" state={sorting}>
                      Nome
                    </SortableHead>
                    <TableHead className="hidden md:table-cell">CPF/CNPJ</TableHead>
                    <TableHead className="hidden sm:table-cell">Telefone</TableHead>
                    <TableHead className="hidden lg:table-cell">E-mail</TableHead>
                    <SortableHead column="vehicles" state={sorting} className="text-right" descendingFirst>
                      Veículos
                    </SortableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.items.map((c) => (
                    <TableRow key={c.id} className="cursor-pointer" onClick={() => navigate(`/clientes/${c.id}`)}>
                      <TableCell>
                        <Link to={`/clientes/${c.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                          {c.name}
                        </Link>
                        <div className="mt-0.5">
                          <Badge variant="outline" className="text-[10px]">
                            {personTypeLabels[c.type]}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="hidden font-mono text-xs md:table-cell">{c.documentMasked}</TableCell>
                      <TableCell className="hidden sm:table-cell">{formatPhone(c.phone)}</TableCell>
                      <TableCell className="hidden text-muted-foreground lg:table-cell">{c.email ?? '—'}</TableCell>
                      <TableCell className="text-right tabular-nums">{c.vehicleCount}</TableCell>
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
