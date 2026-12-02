import { Link, useNavigate } from 'react-router'
import { CardList } from '@/components/shared/CardList'
import { useIsPhone } from '@/hooks/useMediaQuery'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { WorkOrderListItem } from '@/types/workOrders'
import { formatCurrency, formatDate, formatPlate } from '@/utils/format'
import { WorkOrderStatusBadge } from './WorkOrderStatusBadge'
import { formatOrderNumber } from '@/pages/work-orders/workOrderLabels'

export function WorkOrdersTable({ orders, hideCustomer }: { orders: WorkOrderListItem[]; hideCustomer?: boolean }) {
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
            <TableHead>Número</TableHead>
            {!hideCustomer && <TableHead className="hidden md:table-cell">Cliente</TableHead>}
            <TableHead>Veículo</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="hidden lg:table-cell">Abertura</TableHead>
            <TableHead className="hidden lg:table-cell">Previsão</TableHead>
            <TableHead className="text-right">Total</TableHead>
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
