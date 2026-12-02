import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Link } from 'react-router'
import { Pagination, SearchBar } from '@/components/shared/ListControls'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { ErrorState, ListEmptyState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/useAuth'
import { useListState } from '@/hooks/useListState'
import { workOrdersService } from '@/services/workOrders'
import { Permissions } from '@/utils/permissions'
import { statusLabels } from '@/pages/work-orders/workOrderLabels'
import { WorkOrdersTable } from './WorkOrdersTable'

export function WorkOrdersPage() {
  const { can } = useAuth()
  const list = useListState({ status: '', openOnly: 'true' })
  const query = useQuery({
    queryKey: ['work-orders', list.params],
    queryFn: () => workOrdersService.list(list.params),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <PageHeader
        title="Ordens de serviço"
        description="Acompanhe cada veículo da entrada à entrega."
        actions={
          can(Permissions.workOrdersManage) && (
            <Button aria-keyshortcuts="n" render={<Link to="/ordens-servico/nova" />}>
              <Plus aria-hidden /> Nova OS
            </Button>
          )
        }
      />
      <SearchBar value={list.search} onChange={list.setSearch} placeholder="Buscar por número, placa ou cliente">
        <NativeSelect
          aria-label="Situação"
          value={list.filters.status || (list.filters.openOnly ? 'open' : '')}
          onChange={(e) => {
            const value = e.target.value
            list.setFilters({ openOnly: value === 'open' ? 'true' : '', status: value === 'open' ? '' : value })
          }}
        >
          <option value="open">Em aberto</option>
          <option value="">Todos os status</option>
          {Object.entries(statusLabels).map(([value, label]) => (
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
          emptyTitle="Nenhuma ordem de serviço em aberto"
          emptyDescription="Abra uma OS na entrada do veículo ou pelo agendamento, na agenda."
          notFoundTitle="Nenhuma ordem de serviço encontrada"
        />
      )}
      {query.data && query.data.totalCount > 0 && (
        <>
          <WorkOrdersTable orders={query.data.items} sorting={{ sort: list.sort, setSort: list.setSort, defaultSort: '-number' }} />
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
