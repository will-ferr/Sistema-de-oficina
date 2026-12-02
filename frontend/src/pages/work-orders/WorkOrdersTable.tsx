import { Link, useNavigate } from 'react-router'
import { SortableHead, type SortState } from '@/components/shared/SortableHead'
import { CardList } from '@/components/shared/CardList'
import { useIsPhone } from '@/hooks/useMediaQuery'
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table'
import type { WorkOrderListItem } from '@/types/workOrders'
import { formatCurrency, formatDate, formatPlate } from '@/utils/format'
import { WorkOrderStatusBadge } from './WorkOrderStatusBadge'
import { formatOrderNumber } from '@/pages/work-orders/workOrderLabels'

export function WorkOrdersTable({
  orders,
  hideCustomer,
  sorting,
}: {
  orders: WorkOrderListItem[]
  hideCustomer?: boolean
  /** Sortable headers (the full list); without it the headers are plain. */
  sorting?: SortState
}) {
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  if (isPhone) {
    return (
      <CardList
        label="Ordens de serviço"
        rows={orders.map((o) => ({
          id: o.id,
          to: `/ordens-servico/${o.id}`,
          title: <span className="font-mono">{formatOrderNumber(o.number)}</span>,
          aside: formatCurrency(o.total),
          details: [`${formatPlate(o.vehiclePlate)} · ${o.vehicleBrand} ${o.vehicleModel}`, hideCustomer ? null : o.customerName],
          badge: <WorkOrderStatusBadge status={o.status} />,
        }))}
      />
    )
  }
  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <SortableHead column="number" state={sorting} descendingFirst>
              Número
            </SortableHead>
            {!hideCustomer && (
              <SortableHead column="customer" state={sorting} className="hidden md:table-cell">
                Cliente
              </SortableHead>
            )}
            <SortableHead column="vehicle" state={sorting}>
              Veículo
            </SortableHead>
            <SortableHead column="status" state={sorting}>
              Situação
            </SortableHead>
            <SortableHead column="createdAt" state={sorting} className="hidden lg:table-cell" descendingFirst>
              Abertura
            </SortableHead>
            <SortableHead column="expectedDeliveryAt" state={sorting} className="hidden lg:table-cell">
              Previsão
            </SortableHead>
            <SortableHead column="total" state={sorting} className="text-right" descendingFirst>
              Total
            </SortableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {orders.map((o) => (
            <TableRow key={o.id} className="cursor-pointer" onClick={() => navigate(`/ordens-servico/${o.id}`)}>
              <TableCell>
                <Link
                  to={`/ordens-servico/${o.id}`}
                  className="font-mono text-sm font-semibold hover:underline"
                  onClick={(e) => e.stopPropagation()}
                >
                  {formatOrderNumber(o.number)}
                </Link>
              </TableCell>
              {!hideCustomer && <TableCell className="hidden md:table-cell">{o.customerName}</TableCell>}
              <TableCell>
                <span className="font-mono text-xs font-semibold">{formatPlate(o.vehiclePlate)}</span>
                <span className="block text-xs text-muted-foreground">
                  {o.vehicleBrand} {o.vehicleModel}
                </span>
              </TableCell>
              <TableCell>
                <WorkOrderStatusBadge status={o.status} />
              </TableCell>
              <TableCell className="hidden text-muted-foreground lg:table-cell">{formatDate(o.createdAt)}</TableCell>
              <TableCell className="hidden text-muted-foreground lg:table-cell">
                {o.expectedDeliveryAt ? formatDate(o.expectedDeliveryAt) : '—'}
              </TableCell>
              <TableCell className="text-right font-medium tabular-nums">{formatCurrency(o.total)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
