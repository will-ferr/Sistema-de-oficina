import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { SortableHead } from '@/components/shared/SortableHead'
import { CardList } from '@/components/shared/CardList'
import { useIsPhone } from '@/hooks/useMediaQuery'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Pagination, SearchBar } from '@/components/shared/ListControls'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { ErrorState, ListEmptyState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/contexts/useAuth'
import { useListState } from '@/hooks/useListState'
import { vehiclesService } from '@/services/registry'
import { formatNumber, formatPlate } from '@/utils/format'
import { optionsOf, vehicleTypeLabels } from '@/utils/labels'
import { Permissions } from '@/utils/permissions'
import { VehicleFormDialog } from './VehicleFormDialog'

export function VehiclesPage() {
  const isPhone = useIsPhone()
  const { can } = useAuth()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const list = useListState({ type: '' })
  const sorting = { sort: list.sort, setSort: list.setSort, defaultSort: 'plate' }
  const query = useQuery({
    queryKey: ['vehicles', list.params],
    queryFn: () => vehiclesService.list(list.params),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <PageHeader
        title="Veículos"
        description="Carros e motos atendidos, com o histórico de manutenção de cada um."
        actions={
          can(Permissions.vehiclesManage) && (
            <Button aria-keyshortcuts="n" onClick={() => setCreating(true)}>
              <Plus aria-hidden /> Novo veículo
            </Button>
          )
        }
      />

      <SearchBar value={list.search} onChange={list.setSearch} placeholder="Buscar por placa, marca, modelo ou cliente">
        <NativeSelect aria-label="Tipo de veículo" value={list.filters.type} onChange={(e) => list.setFilter('type', e.target.value)}>
          <option value="">Carros e motos</option>
          {optionsOf(vehicleTypeLabels).map((o) => (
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
          emptyTitle="Nenhum veículo cadastrado"
          emptyDescription="Cadastre o veículo aqui ou na ficha do cliente; o histórico de manutenção começa nele."
          notFoundTitle="Nenhum veículo encontrado"
        />
      )}

      {query.data && query.data.totalCount > 0 && (
        <>
          {isPhone ? (
            <CardList
              label="Veículos"
              rows={query.data.items.map((v) => ({
                id: v.id,
                to: `/veiculos/${v.id}`,
                title: <span className="font-mono">{formatPlate(v.plate)}</span>,
                aside: `${formatNumber(v.currentMileage)} km`,
                details: [`${v.brand} ${v.model} ${v.modelYear} · ${vehicleTypeLabels[v.type]}`, v.customerName],
              }))}
            />
          ) : (
            <div className="rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableHead column="plate" state={sorting}>
                      Placa
                    </SortableHead>
                    <SortableHead column="model" state={sorting}>
                      Veículo
                    </SortableHead>
                    <SortableHead column="customer" state={sorting} className="hidden md:table-cell">
                      Cliente
                    </SortableHead>
                    <SortableHead column="mileage" state={sorting} className="hidden text-right sm:table-cell" descendingFirst>
                      Quilometragem
                    </SortableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.items.map((v) => (
                    <TableRow key={v.id} className="cursor-pointer" onClick={() => navigate(`/veiculos/${v.id}`)}>
                      <TableCell>
                        <Link
                          to={`/veiculos/${v.id}`}
                          className="font-mono font-semibold hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {formatPlate(v.plate)}
                        </Link>
                      </TableCell>
                      <TableCell>
                        {v.brand} {v.model} {v.modelYear}
                        <Badge variant="outline" className="ml-2 text-[10px]">
                          {vehicleTypeLabels[v.type]}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{v.customerName}</TableCell>
                      <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatNumber(v.currentMileage)} km</TableCell>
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

      {creating && <VehicleFormDialog open onOpenChange={setCreating} onSaved={(v) => navigate(`/veiculos/${v.id}`)} />}
    </>
  )
}
