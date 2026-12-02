import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { FormField } from '@/components/shared/FormField'
import { EmptyState, ErrorState, LoadingRows } from '@/components/shared/PageStates'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/contexts/useAuth'
import { workOrdersService } from '@/services/workOrders'
import { formatCurrency, formatDate, formatNumber, todayIso } from '@/utils/format'
import { notifyError } from '@/utils/form'
import { Permissions } from '@/utils/permissions'
import { formatOrderNumber } from '@/pages/work-orders/workOrderLabels'

/** Maintenance history of the vehicle: delivered work orders plus services done elsewhere. */
export function VehicleHistory({ vehicleId }: { vehicleId: string }) {
  const { can } = useAuth()
  const [adding, setAdding] = useState(false)
  const query = useQuery({ queryKey: ['vehicle-history', vehicleId], queryFn: () => workOrdersService.vehicleHistory(vehicleId) })

  return (
    <section className="mt-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-semibold">Histórico de manutenção</h2>
        {can(Permissions.vehiclesManage) && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus aria-hidden /> Registrar manutenção externa
          </Button>
        )}
      </div>
      {query.isPending && <LoadingRows rows={3} />}
      {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
      {query.data?.length === 0 && <EmptyState title="Nenhuma manutenção registrada" />}
      {query.data && query.data.length > 0 && (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead className="text-right">Km</TableHead>
                <TableHead>Serviços</TableHead>
                <TableHead>Origem</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap">{formatDate(r.date)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(r.mileage)}</TableCell>
                  <TableCell className="max-w-md whitespace-normal">{r.summary}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {r.workOrderId ? (
                      <Link to={`/ordens-servico/${r.workOrderId}`} className="font-mono text-xs font-semibold hover:underline">
                        {formatOrderNumber(r.workOrderNumber!)}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">Externa</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">
                    {r.total !== null ? formatCurrency(r.total) : '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {adding && <ExternalMaintenanceDialog vehicleId={vehicleId} onClose={() => setAdding(false)} />}
    </section>
  )
}

function ExternalMaintenanceDialog({ vehicleId, onClose }: { vehicleId: string; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [date, setDate] = useState(todayIso())
  const [mileage, setMileage] = useState('')
  const [summary, setSummary] = useState('')
  const valid = date && mileage !== '' && Number(mileage) >= 0 && summary.trim()

  const save = useMutation({
    mutationFn: () => workOrdersService.addVehicleHistory(vehicleId, { date, mileage: Number(mileage), summary }),
    onSuccess: () => {
      toast.success('Manutenção registrada.')
      void queryClient.invalidateQueries({ queryKey: ['vehicle-history', vehicleId] })
      void queryClient.invalidateQueries({ queryKey: ['vehicle', vehicleId] })
      onClose()
    },
    onError: notifyError,
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Manutenção externa</DialogTitle>
          <DialogDescription>Serviço feito em outra oficina, para manter o histórico do veículo completo.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Data" htmlFor="maintenanceDate" required>
            <Input id="maintenanceDate" type="date" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} />
          </FormField>
          <FormField label="Quilometragem" htmlFor="maintenanceKm" required>
            <Input id="maintenanceKm" type="number" min={0} value={mileage} onChange={(e) => setMileage(e.target.value)} />
          </FormField>
          <FormField label="Serviço realizado" htmlFor="maintenanceSummary" required className="sm:col-span-2">
            <Textarea id="maintenanceSummary" rows={3} maxLength={1000} value={summary} onChange={(e) => setSummary(e.target.value)} />
          </FormField>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!valid || save.isPending} onClick={() => save.mutate()}>
            Registrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
