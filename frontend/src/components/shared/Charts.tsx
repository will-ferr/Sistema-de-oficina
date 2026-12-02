import { Table2, BarChart3 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatCurrency } from '@/utils/format'

export interface ChartSeries {
  key: string
  label: string
  color: string
}

const compactCurrency = new Intl.NumberFormat('pt-BR', {
  notation: 'compact',
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 1,
})

const axisTick = { fill: 'var(--muted-foreground)', fontSize: 12 }

interface TooltipPayload {
  dataKey?: string | number
  value?: number | string
  color?: string
  name?: string
}

function ChartTooltip({
  active,
  label,
  payload,
  format,
}: {
  active?: boolean
  label?: string | number
  payload?: TooltipPayload[]
  format: (v: number) => string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium text-popover-foreground">{label}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2 text-muted-foreground">
          <span className="size-2 rounded-sm" style={{ background: p.color }} aria-hidden />
          <span>{p.name}</span>
          <span className="ml-auto pl-3 font-medium text-popover-foreground tabular-nums">{format(Number(p.value))}</span>
        </p>
      ))}
    </div>
  )
}

/** Card with title, legend (two or more series) and a switch between the chart and an accessible table. */
export function ChartCard({
  title,
  description,
  series,
  rows,
  categoryLabel,
  format = formatCurrency,
  empty,
  children,
}: {
  title: string
  description?: string
  series: ChartSeries[]
  rows: (Record<string, string | number> & { label: string })[]
  categoryLabel: string
  format?: (value: number) => string
  empty?: string
  children: ReactNode
}) {
  const [showTable, setShowTable] = useState(false)
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {rows.length > 0 && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={showTable ? 'Ver gráfico' : 'Ver tabela'}
            onClick={() => setShowTable(!showTable)}
          >
            {showTable ? <BarChart3 /> : <Table2 />}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">{empty ?? 'Sem dados no período.'}</p>
        ) : showTable ? (
          <div className="max-h-72 overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{categoryLabel}</TableHead>
                  {series.map((s) => (
                    <TableHead key={s.key} className="text-right">
                      {s.label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.label}>
                    <TableCell>{row.label}</TableCell>
                    {series.map((s) => (
                      <TableCell key={s.key} className="text-right tabular-nums">
                        {format(Number(row[s.key]))}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <>
            {series.length > 1 && (
              <ul className="mb-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
                {series.map((s) => (
                  <li key={s.key} className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-sm" style={{ background: s.color }} aria-hidden />
                    {s.label}
                  </li>
                ))}
              </ul>
            )}
            {children}
          </>
        )}
      </CardContent>
    </Card>
  )
}

/** Vertical bars grouped by category (time series). */
export function ColumnChart({
  rows,
  series,
  format = formatCurrency,
}: {
  rows: (Record<string, string | number> & { label: string })[]
  series: ChartSeries[]
  format?: (value: number) => string
}) {
  return (
    <div className="h-64" role="img" aria-label={`Gráfico de colunas: ${series.map((s) => s.label).join(' e ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} barGap={2} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: 'var(--border)' }} minTickGap={16} />
          <YAxis tick={axisTick} tickLine={false} axisLine={false} width={64} tickFormatter={(v: number) => compactCurrency.format(v)} />
          <Tooltip cursor={{ fill: 'var(--muted)', opacity: 0.6 }} content={<ChartTooltip format={format} />} />
          {series.map((s) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              fill={s.color}
              maxBarSize={24}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Horizontal bars for rankings, with long names readable on the left. */
export function RankingChart({
  rows,
  series,
  format = formatCurrency,
}: {
  rows: (Record<string, string | number> & { label: string })[]
  series: ChartSeries
  format?: (value: number) => string
}) {
  return (
    <div style={{ height: Math.max(120, rows.length * 36) }} role="img" aria-label={`Ranking: ${series.label}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: 'var(--border)' }} width={150} />
          <Tooltip cursor={{ fill: 'var(--muted)', opacity: 0.6 }} content={<ChartTooltip format={format} />} />
          <Bar
            dataKey={series.key}
            name={series.label}
            fill={series.color}
            maxBarSize={20}
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
