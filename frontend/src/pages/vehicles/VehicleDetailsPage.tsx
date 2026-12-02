import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { ErrorState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/contexts/useAuth'
import { vehiclesService } from '@/services/registry'
import { formatNumber, formatPhone, formatPlate } from '@/utils/format'
import { notifyError } from '@/utils/form'
import { fuelLabels, vehicleTypeLabels } from '@/utils/labels'
import { Permissions } from '@/utils/permissions'
import { Info } from '../customers/CustomerDetailsPage'
import { VehicleFormDialog } from './VehicleFormDialog'
import { RemindersTable } from '../maintenance/RemindersTable'
import { VehicleHistory } from './VehicleHistory'

export function VehicleDetailsPage() {
  const { id } = useParams()
  const { can } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const query = useQuery({ queryKey: ['vehicle', id], queryFn: () => vehiclesService.get(id!) })

  const remove = useMutation({
    mutationFn: () => vehiclesService.remove(id!),
    onSuccess: () => {
      toast.success('Veículo excluído.')
      void queryClient.invalidateQueries({ queryKey: ['vehicles'] })
      navigate('/veiculos')
    },
    onError: (error) => {
      setConfirmDelete(false)
      notifyError(error)
    },
  })

  if (query.isPending) return <LoadingRows rows={6} />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  const v = query.data

  return (
    <>
      <PageHeader
        title={`${formatPlate(v.plate)} · ${v.brand} ${v.model}`}
        description={`${vehicleTypeLabels[v.type]} ${v.manufactureYear}/${v.modelYear}`}
        actions={
          can(Permissions.vehiclesManage) && (
            <>
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil aria-hidden /> Editar
              </Button>
              <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2 aria-hidden /> Excluir
              </Button>
            </>
          )
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Dados do veículo</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">Proprietário</dt>
              <dd className="mt-0.5">
                <Link to={`/clientes/${v.customerId}`} className="font-medium hover:underline">
                  {v.customerName}
                </Link>
                <span className="block text-muted-foreground">{formatPhone(v.customerPhone)}</span>
              </dd>
            </div>
            <Info label="Quilometragem atual" value={`${formatNumber(v.currentMileage)} km`} />
            <Info label="Combustível" value={fuelLabels[v.fuel]} />
            <Info label="Cor" value={v.color ?? '—'} />
            <Info label="Chassi" value={v.vin ?? '—'} />
            {v.notes && <Info label="Observações" value={v.notes} />}
          </dl>
        </CardContent>
      </Card>

      <section className="mt-6">
        <h2 className="mb-3 text-base font-semibold">Revisões previstas</h2>
        <RemindersTable vehicleId={v.id} />
      </section>

      <VehicleHistory vehicleId={v.id} />

      {editing && <VehicleFormDialog open onOpenChange={setEditing} vehicle={v} />}
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Excluir veículo?"
        description="O veículo deixará de aparecer nas listagens. O histórico de manutenção é preservado."
        confirmLabel="Excluir"
        destructive
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </>
  )
}
