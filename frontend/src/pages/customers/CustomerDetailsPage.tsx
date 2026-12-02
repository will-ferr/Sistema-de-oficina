import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bike, Car, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { EmptyState, ErrorState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/contexts/useAuth'
import { customersService } from '@/services/registry'
import { formatCep, formatDocument, formatNumber, formatPhone, formatPlate } from '@/utils/format'
import { notifyError } from '@/utils/form'
import { personTypeLabels } from '@/utils/labels'
import { Permissions } from '@/utils/permissions'
import { VehicleFormDialog } from '../vehicles/VehicleFormDialog'
import { CustomerHistory } from './CustomerHistory'

export function CustomerDetailsPage() {
  const { id } = useParams()
  const { can } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [addingVehicle, setAddingVehicle] = useState(false)
  const query = useQuery({ queryKey: ['customer', id], queryFn: () => customersService.get(id!) })

  const remove = useMutation({
    mutationFn: () => customersService.remove(id!),
    onSuccess: () => {
      toast.success('Cliente excluído.')
      void queryClient.invalidateQueries({ queryKey: ['customers'] })
      navigate('/clientes')
    },
    onError: (error) => {
      setConfirmDelete(false)
      notifyError(error)
    },
  })

  if (query.isPending) return <LoadingRows rows={6} />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  const c = query.data
  const canManage = can(Permissions.customersManage)

  return (
    <>
      <PageHeader
        title={c.name}
        description={`${personTypeLabels[c.type]} · ${formatDocument(c.document)}`}
        actions={
          canManage && (
            <>
              <Button variant="outline" render={<Link to={`/clientes/${c.id}/editar`} />}>
                <Pencil aria-hidden /> Editar
              </Button>
              <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2 aria-hidden /> Excluir
              </Button>
            </>
          )
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Dados de contato</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm">
              {c.tradeName && <Info label="Nome fantasia" value={c.tradeName} />}
              <Info label="Telefone" value={formatPhone(c.phone)} />
              <Info label="WhatsApp" value={c.whatsApp ? formatPhone(c.whatsApp) : '—'} />
              <Info label="E-mail" value={c.email ?? '—'} />
              <Info
                label="Endereço"
                value={
                  c.address
                    ? `${c.address.street}, ${c.address.number}${c.address.complement ? ` – ${c.address.complement}` : ''}, ${c.address.district}, ${c.address.city}/${c.address.state} – CEP ${formatCep(c.address.zipCode)}`
                    : '—'
                }
              />
              {c.notes && <Info label="Observações" value={c.notes} />}
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Veículos</CardTitle>
            {can(Permissions.vehiclesManage) && (
              <Button size="sm" variant="outline" onClick={() => setAddingVehicle(true)}>
                <Plus aria-hidden /> Adicionar veículo
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {c.vehicles.length === 0 ? (
              <EmptyState title="Nenhum veículo vinculado" />
            ) : (
              <ul className="divide-y">
                {c.vehicles.map((v) => (
                  <li key={v.id}>
                    <Link to={`/veiculos/${v.id}`} className="flex items-center gap-3 py-2.5 hover:bg-muted/50">
                      {v.type === 'Car' ? (
                        <Car className="size-4 text-muted-foreground" aria-hidden />
                      ) : (
                        <Bike className="size-4 text-muted-foreground" aria-hidden />
                      )}
                      <span className="font-mono text-sm font-semibold">{formatPlate(v.plate)}</span>
                      <span className="flex-1 text-sm">
                        {v.brand} {v.model} {v.modelYear}
                      </span>
                      <Badge variant="outline" className="tabular-nums">
                        {formatNumber(v.currentMileage)} km
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <CustomerHistory customerId={c.id} />

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Excluir cliente?"
        description="O cliente e seus veículos deixarão de aparecer nas listagens. O histórico de ordens de serviço é preservado."
        confirmLabel="Excluir"
        destructive
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
      {addingVehicle && (
        <VehicleFormDialog
          open
          onOpenChange={setAddingVehicle}
          customer={{ id: c.id, name: c.name }}
          onSaved={() => void queryClient.invalidateQueries({ queryKey: ['customer', c.id] })}
        />
      )}
    </>
  )
}

export function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words">{value}</dd>
    </div>
  )
}
