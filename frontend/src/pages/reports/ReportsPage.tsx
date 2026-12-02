import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { FileSpreadsheet, FileText } from 'lucide-react'
import { useState } from 'react'
import { FormField } from '@/components/shared/FormField'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { EmptyState, ErrorState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { reportCatalog, reportsService, type ReportColumnType } from '@/services/reports'
import { formatCurrency, formatDate, formatNumber, formatPlate, todayIso } from '@/utils/format'
import { notifyError } from '@/utils/form'

function formatCell(value: string | number | null, type: ReportColumnType, label: string) {
  if (value === null) return '—'
  if (type === 'Money') return formatCurrency(Number(value))
  if (type === 'Number') return formatNumber(Number(value))
  if (type === 'Date') return formatDate(String(value))
  return label === 'Placa' ? formatPlate(String(value)) : String(value)
}

export function ReportsPage() {
  const today = todayIso()
  const [kind, setKind] = useState<string>(reportCatalog[0].kind)
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`)
  const [to, setTo] = useState(today)
  const validPeriod = !!from && !!to && from <= to

  const query = useQuery({
    queryKey: ['report', kind, from, to],
    queryFn: () => reportsService.get(kind, from, to),
    enabled: validPeriod,
    placeholderData: keepPreviousData,
  })
  const exporting = useMutation({
    mutationFn: (format: 'pdf' | 'xlsx') => reportsService.export(kind, from, to, format),
    onError: notifyError,
  })
  const report = query.data
  const hasRows = !!report && report.rows.length > 0

  return (
    <>
      <PageHeader
        title="Relatórios"
        description="Escolha o relatório e o período. Os arquivos exportados trazem os mesmos números da tela."
        actions={
          <>
            <Button variant="outline" disabled={!hasRows || exporting.isPending} onClick={() => exporting.mutate('pdf')}>
              <FileText aria-hidden /> Exportar PDF
            </Button>
            <Button variant="outline" disabled={!hasRows || exporting.isPending} onClick={() => exporting.mutate('xlsx')}>
              <FileSpreadsheet aria-hidden /> Exportar Excel
            </Button>
          </>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <FormField label="Relatório" htmlFor="reportKind">
          <NativeSelect id="reportKind" value={kind} onChange={(e) => setKind(e.target.value)}>
            {reportCatalog.map((r) => (
              <option key={r.kind} value={r.kind}>
                {r.label}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label="De" htmlFor="reportFrom">
          <Input id="reportFrom" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </FormField>
        <FormField label="Até" htmlFor="reportTo">
          <Input id="reportTo" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </FormField>
      </div>

      {query.isPending && validPeriod && <LoadingRows />}
      {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
      {report && !hasRows && <EmptyState title="Sem dados no período" description="Tente ampliar as datas." />}
      {report && hasRows && (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                {report.columns.map((c) => (
                  <TableHead key={c.label} className={c.type === 'Money' || c.type === 'Number' ? 'text-right' : undefined}>
                    {c.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.rows.map((row, r) => (
                <TableRow key={r}>
                  {row.map((value, c) => {
                    const column = report.columns[c]
                    const numeric = column.type === 'Money' || column.type === 'Number'
                    return (
                      <TableCell key={c} className={numeric ? 'text-right tabular-nums' : 'whitespace-normal'}>
                        {formatCell(value, column.type, column.label)}
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  )
}
