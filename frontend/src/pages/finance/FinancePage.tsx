import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { SortableHead } from '@/components/shared/SortableHead'
import { CardList } from '@/components/shared/CardList'
import { useIsPhone } from '@/hooks/useMediaQuery'
import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ChartCard, ColumnChart, type ChartSeries } from '@/components/shared/Charts'
import { chartColors } from '@/components/shared/chartColors'
import { FormField } from '@/components/shared/FormField'
import { Pagination, SearchBar } from '@/components/shared/ListControls'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { ErrorState, ListEmptyState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/contexts/useAuth'
import { useListState, useTabParam } from '@/hooks/useListState'
import { financeService } from '@/services/finance'
import type { TransactionType } from '@/types/finance'
import { formatCurrency, formatDate, todayIso } from '@/utils/format'
import { Permissions } from '@/utils/permissions'
import { fillCashFlowDays } from './cashFlow'
import { NewTransactionDialog, TransactionDetailsDialog } from './TransactionDialogs'
import { TransactionStatusBadge } from './TransactionStatusBadge'

const cashFlowSeries: ChartSeries[] = [
  { key: 'inflow', label: 'Entradas', color: chartColors.inflow },
  { key: 'outflow', label: 'Saídas', color: chartColors.outflow },
]

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <Card size="sm">
      <CardContent>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-1 font-heading text-2xl leading-none font-semibold tabular-nums">{formatCurrency(value)}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  )
}

function Overview() {
  const today = todayIso()
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`)
  const [to, setTo] = useState(today)
  const valid = from && to && from <= to

  const summary = useQuery({
    queryKey: ['finance', 'summary', from, to],
    queryFn: () => financeService.summary(from, to),
    enabled: !!valid,
    placeholderData: keepPreviousData,
  })
  const cashFlow = useQuery({
    queryKey: ['finance', 'cash-flow', from, to],
    queryFn: () => financeService.cashFlow(from, to),
    enabled: !!valid,
    placeholderData: keepPreviousData,
  })

  const rows = useMemo(() => {
    if (!cashFlow.data) return []
    const filled = fillCashFlowDays(cashFlow.data.from, cashFlow.data.to, cashFlow.data.days)
    return filled.some((r) => r.inflow || r.outflow) ? filled : []
  }, [cashFlow.data])

  const s = summary.data
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-3">
        <FormField label="De" htmlFor="periodFrom">
          <Input id="periodFrom" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </FormField>
        <FormField label="Até" htmlFor="periodTo">
          <Input id="periodTo" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </FormField>
      </div>

      {summary.isPending && <LoadingRows rows={3} />}
      {summary.isError && <ErrorState error={summary.error} onRetry={() => summary.refetch()} />}
      {s && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Recebido no período" value={s.received} />
            <Stat label="Pago no período" value={s.paid} />
            <Stat
              label="Lucro estimado"
              value={s.estimatedProfit}
              hint={`Peças ${formatCurrency(s.partsCost)} · despesas ${formatCurrency(s.operatingExpenses)}`}
            />
            <Stat label="Saldo do período" value={s.received - s.paid} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Previsto" value={s.forecast} hint="Orçamentos aguardando aprovação" />
            <Stat label="Aprovado" value={s.approved} hint="OS aprovadas ainda não faturadas" />
            <Stat label="A receber" value={s.receivableOpen} hint={`${formatCurrency(s.receivableOverdue)} vencido`} />
            <Stat label="A pagar" value={s.payableOpen} hint={`${formatCurrency(s.payableOverdue)} vencido`} />
          </div>
        </>
      )}

      <ChartCard
        title="Fluxo de caixa"
        description={cashFlow.data ? `Saldo acumulado ao fim do período: ${formatCurrency(cashFlow.data.closingBalance)}` : undefined}
        series={cashFlowSeries}
        rows={rows}
        categoryLabel="Dia"
        empty="Nenhum pagamento registrado no período."
      >
        <ColumnChart rows={rows} series={cashFlowSeries} />
      </ChartCard>
    </div>
  )
}

function TransactionsTab({ type }: { type: TransactionType }) {
  const isPhone = useIsPhone()
  const [selected, setSelected] = useState<string | null>(null)
  const list = useListState({ situation: 'pending' }, type === 'Receivable' ? 'receber' : 'pagar')
  const sorting = { sort: list.sort, setSort: list.setSort, defaultSort: 'dueDate' }
  const { situation } = list.filters
  const params = {
    search: list.params.search,
    page: list.params.page,
    pageSize: list.params.pageSize,
    sort: list.sort,
    type,
    status: ['Open', 'PartiallyPaid', 'Paid', 'Canceled'].includes(situation) ? situation : undefined,
    overdue: situation === 'overdue' ? true : undefined,
    pending: situation === 'pending' ? true : undefined,
  }
  const query = useQuery({
    queryKey: ['finance', 'transactions', params],
    queryFn: () => financeService.list(params),
    placeholderData: keepPreviousData,
  })
  const items = query.data?.items

  return (
    <>
      <SearchBar
        value={list.search}
        onChange={list.setSearch}
        placeholder={type === 'Receivable' ? 'Buscar por descrição ou cliente' : 'Buscar por descrição ou fornecedor'}
      >
        <NativeSelect aria-label="Situação" value={situation} onChange={(e) => list.setFilter('situation', e.target.value)}>
          <option value="pending">Pendentes</option>
          <option value="overdue">Vencidas</option>
          <option value="Open">Em aberto</option>
          <option value="PartiallyPaid">Parciais</option>
          <option value="Paid">Quitadas</option>
          <option value="Canceled">Canceladas</option>
          <option value="all">Todas</option>
        </NativeSelect>
      </SearchBar>

      {query.isPending && <LoadingRows />}
      {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
      {items?.length === 0 && (
        <ListEmptyState
          filtered={list.isFiltered}
          onClear={list.clearFilters}
          emptyTitle={type === 'Receivable' ? 'Nenhuma conta a receber pendente' : 'Nenhuma conta a pagar pendente'}
          emptyDescription="As contas são criadas ao faturar uma OS, ao receber uma compra ou pelo botão Nova conta."
          notFoundTitle="Nenhuma conta encontrada"
        />
      )}
      {query.data && items && items.length > 0 && (
        <>
          {isPhone ? (
            <CardList
              label={type === 'Receivable' ? 'Contas a receber' : 'Contas a pagar'}
              rows={items.map((t) => ({
                id: t.id,
                onSelect: () => setSelected(t.id),
                title: t.description,
                aside: formatCurrency(t.remaining),
                details: [t.customerName ?? t.supplierName ?? t.categoryName, `Vence em ${formatDate(t.dueDate)}`],
                badge: <TransactionStatusBadge transaction={t} />,
              }))}
            />
          ) : (
            <div className="rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableHead column="description" state={sorting}>
                      Descrição
                    </SortableHead>
                    <SortableHead column="dueDate" state={sorting}>
                      Vencimento
                    </SortableHead>
                    <SortableHead column="status" state={sorting}>
                      Situação
                    </SortableHead>
                    <SortableHead column="amount" state={sorting} className="hidden text-right md:table-cell" descendingFirst>
                      Valor
                    </SortableHead>
                    <SortableHead column="remaining" state={sorting} className="text-right" descendingFirst>
                      Saldo
                    </SortableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((t) => (
                    <TableRow key={t.id} className="cursor-pointer" onClick={() => setSelected(t.id)}>
                      <TableCell className="whitespace-normal">
                        <button
                          type="button"
                          className="text-left font-medium hover:underline"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelected(t.id)
                          }}
                        >
                          {t.description}
                        </button>
                        <span className="block text-xs text-muted-foreground">{t.customerName ?? t.supplierName ?? t.categoryName}</span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{formatDate(t.dueDate)}</TableCell>
                      <TableCell>
                        <TransactionStatusBadge transaction={t} />
                      </TableCell>
                      <TableCell className="hidden text-right tabular-nums md:table-cell">{formatCurrency(t.amount)}</TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{formatCurrency(t.remaining)}</TableCell>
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

      {selected && <TransactionDetailsDialog transactionId={selected} onClose={() => setSelected(null)} />}
    </>
  )
}

export function FinancePage() {
  const { can } = useAuth()
  const [tab, setTab] = useTabParam('resumo')
  const [creating, setCreating] = useState<TransactionType | null>(null)
  // The new account follows the open tab; on the summary there is no list to add to.
  const newType: TransactionType | null = tab === 'receber' ? 'Receivable' : tab === 'pagar' ? 'Payable' : null
  return (
    <>
      <PageHeader
        title="Financeiro"
        description="Contas, pagamentos, fluxo de caixa e resultado da oficina."
        actions={
          newType &&
          can(Permissions.financeManage) && (
            <Button aria-keyshortcuts="n" onClick={() => setCreating(newType)}>
              <Plus aria-hidden /> {newType === 'Receivable' ? 'Nova conta a receber' : 'Nova conta a pagar'}
            </Button>
          )
        }
      />
      <Tabs value={tab} onValueChange={(value) => setTab(String(value))}>
        <TabsList className="mb-4">
          <TabsTrigger value="resumo">Resumo</TabsTrigger>
          <TabsTrigger value="receber">A receber</TabsTrigger>
          <TabsTrigger value="pagar">A pagar</TabsTrigger>
        </TabsList>
        <TabsContent value="resumo">
          <Overview />
        </TabsContent>
        <TabsContent value="receber">
          <TransactionsTab type="Receivable" />
        </TabsContent>
        <TabsContent value="pagar">
          <TransactionsTab type="Payable" />
        </TabsContent>
      </Tabs>
      {creating && <NewTransactionDialog type={creating} onClose={() => setCreating(null)} />}
    </>
  )
}
