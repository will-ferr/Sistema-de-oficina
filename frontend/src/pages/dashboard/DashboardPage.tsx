import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Car, CheckCircle2, ClipboardList, DollarSign, Hammer, Wrench, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { ChartCard, ColumnChart, RankingChart, type ChartSeries } from '@/components/shared/Charts'
import { chartColors } from '@/components/shared/chartColors'
import { ErrorState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/contexts/useAuth'
import { reportsService } from '@/services/reports'
import { formatCurrency, formatDateTime, formatNumber } from '@/utils/format'
import { Permissions } from '@/utils/permissions'
import { formatOrderNumber } from '@/pages/work-orders/workOrderLabels'
import { GettingStarted } from './GettingStarted'

const monthlySeries: ChartSeries[] = [
  { key: 'revenue', label: 'Receitas', color: chartColors.inflow },
  { key: 'expenses', label: 'Despesas', color: chartColors.outflow },
]
const servicesSeries: ChartSeries = { key: 'quantity', label: 'Quantidade', color: chartColors.inflow }

const monthNames = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const monthLabel = (month: string) => `${monthNames[Number(month.slice(5, 7)) - 1]}/${month.slice(2, 4)}`

function Tile({ label, value, icon: Icon, to }: { label: string; value: string; icon: LucideIcon; to?: string }) {
  const content = (
    <Card size="sm" className={to ? 'h-full transition-colors hover:bg-muted/40' : 'h-full'}>
      <CardContent className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="mt-1 font-heading text-[1.65rem] leading-none font-semibold tabular-nums">{value}</p>
        </div>
        <Icon className="size-4 text-muted-foreground" aria-hidden />
      </CardContent>
    </Card>
  )
  return to ? (
    <Link to={to} className="block rounded-xl">
      {content}
    </Link>
  ) : (
    content
  )
}

export function DashboardPage() {
  const { can, user } = useAuth()
  const query = useQuery({ queryKey: ['dashboard'], queryFn: reportsService.dashboard })

  if (query.isPending) return <LoadingRows rows={8} />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  const d = query.data
  const ordersLink = can(Permissions.workOrdersView) ? '/ordens-servico' : undefined
  const monthlyRows = (d.monthlyResults ?? []).map((m) => ({ label: monthLabel(m.month), revenue: m.revenue, expenses: m.expenses }))
  const serviceRows = d.topServices.map((s) => ({ label: s.name, quantity: s.quantity }))

  return (
    <>
      <PageHeader title={`Olá, ${user?.name.split(' ')[0]}`} description="Como está a oficina hoje." />
      <GettingStarted />

      {d.lowStockProducts > 0 && can(Permissions.stockView) && (
        <Link
          to="/estoque"
          className="mb-4 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          {d.lowStockProducts} {d.lowStockProducts === 1 ? 'produto com estoque baixo' : 'produtos com estoque baixo'}
        </Link>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {d.monthRevenue !== null && (
          <Tile
            label="Faturamento do mês"
            value={formatCurrency(d.monthRevenue)}
            icon={DollarSign}
            to={can(Permissions.financeView) ? '/financeiro' : undefined}
          />
        )}
        <Tile label="OS abertas" value={formatNumber(d.openOrders)} icon={ClipboardList} to={ordersLink} />
        <Tile label="OS em andamento" value={formatNumber(d.inProgressOrders)} icon={Hammer} to={ordersLink} />
        <Tile label="OS concluídas" value={formatNumber(d.completedOrders)} icon={CheckCircle2} />
        <Tile label="Serviços realizados" value={formatNumber(d.servicesPerformed)} icon={Wrench} />
        <Tile
          label="Veículos cadastrados"
          value={formatNumber(d.vehiclesRegistered)}
          icon={Car}
          to={can(Permissions.vehiclesView) ? '/veiculos' : undefined}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {d.monthlyResults && (
          <div className="lg:col-span-2">
            <ChartCard
              title="Faturamento e despesas"
              description="Valores efetivamente recebidos e pagos nos últimos 12 meses."
              series={monthlySeries}
              rows={monthlyRows}
              categoryLabel="Mês"
            >
              <ColumnChart rows={monthlyRows} series={monthlySeries} />
            </ChartCard>
          </div>
        )}

        <ChartCard
          title="Serviços mais realizados"
          description="Em ordens de serviço concluídas."
          series={[servicesSeries]}
          rows={serviceRows}
          categoryLabel="Serviço"
          format={formatNumber}
          empty="Nenhum serviço concluído ainda."
        >
          <RankingChart rows={serviceRows} series={servicesSeries} format={formatNumber} />
        </ChartCard>

        <Card>
          <CardHeader>
            <CardTitle>Movimentações recentes</CardTitle>
          </CardHeader>
          <CardContent>
            {d.recentActivity.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">Nenhuma movimentação ainda.</p>
            ) : (
              <ul className="divide-y text-sm">
                {d.recentActivity.map((a, index) => (
                  <li key={`${a.workOrderId}-${index}`} className="py-2">
                    <Link to={`/ordens-servico/${a.workOrderId}`} className="font-mono text-xs font-semibold hover:underline">
                      {formatOrderNumber(a.workOrderNumber)}
                    </Link>
                    <p className="mt-0.5">{a.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.userName ?? 'Sistema'} · {formatDateTime(a.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
