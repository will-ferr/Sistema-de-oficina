import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Pagination } from '@/components/shared/ListControls'
import { EmptyState, ErrorState, LoadingRows } from '@/components/shared/PageStates'
import { useAuth } from '@/contexts/AuthContext'
import { workOrdersService } from '@/services/workOrders'
import { Permissions } from '@/utils/permissions'
import { WorkOrdersTable } from '../work-orders/WorkOrdersTable'

/** Service history of the customer: all their work orders. */
export function CustomerHistory({ customerId }: { customerId: string }) {
  const { can } = useAuth()
  const [page, setPage] = useState(1)
  const params = { customerId, page, pageSize: 10 }
  const query = useQuery({
    queryKey: ['work-orders', params],
    queryFn: () => workOrdersService.list(params),
    enabled: can(Permissions.workOrdersView),
  })

  if (!can(Permissions.workOrdersView)) return null

  return (
    <section className="mt-6">
      <h2 className="mb-3 text-base font-semibold">Histórico de serviços</h2>
      {query.isPending && <LoadingRows rows={3} />}
      {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
      {query.data?.totalCount === 0 && <EmptyState title="Nenhuma ordem de serviço para este cliente" />}
      {query.data && query.data.totalCount > 0 && (
        <>
          <WorkOrdersTable orders={query.data.items} hideCustomer />
          <Pagination page={query.data.page} totalPages={query.data.totalPages} totalCount={query.data.totalCount} onPageChange={setPage} />
        </>
      )}
    </section>
  )
}
