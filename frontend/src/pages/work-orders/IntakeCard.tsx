import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera, ClipboardList, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { FormField } from '@/components/shared/FormField'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/contexts/useAuth'
import { fuelLevelLabels, intakeService, type FuelLevel, type Inspection, type Photo } from '@/services/intake'
import type { WorkOrderDetails } from '@/types/workOrders'
import { formatDateTime } from '@/utils/format'
import { notifyError } from '@/utils/form'
import { Permissions } from '@/utils/permissions'

const MAX_BYTES = 10 * 1024 * 1024

/** Vehicle entry: checklist and photos of how the vehicle arrived. Frozen after delivery or cancellation. */
export function IntakeCard({ order }: { order: WorkOrderDetails }) {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const fileInput = useRef<HTMLInputElement>(null)
  const [editing, setEditing] = useState(false)
  const [viewing, setViewing] = useState<Photo | null>(null)
  const [removing, setRemoving] = useState<Photo | null>(null)
  const editable = order.status !== 'Delivered' && order.status !== 'Canceled'
  const canRecord = editable && (can(Permissions.workOrdersManage) || can(Permissions.workOrdersExecute))

  const inspection = useQuery({ queryKey: ['inspection', order.id], queryFn: () => intakeService.inspection(order.id) })
  const photos = useQuery({ queryKey: ['photos', order.id], queryFn: () => intakeService.photos(order.id) })

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) await intakeService.upload(order.id, file, null)
    },
    onSuccess: (_, files) => toast.success(files.length === 1 ? 'Foto enviada.' : `${files.length} fotos enviadas.`),
    onError: notifyError,
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['photos', order.id] }),
  })
  const remove = useMutation({
    mutationFn: (photo: Photo) => intakeService.removePhoto(order.id, photo.id),
    onSuccess: () => {
      setRemoving(null)
      void queryClient.invalidateQueries({ queryKey: ['photos', order.id] })
    },
    onError: notifyError,
  })

  const pickFiles = (list: FileList | null) => {
    const files = Array.from(list ?? [])
    const tooBig = files.filter((f) => f.size > MAX_BYTES)
    if (tooBig.length) toast.error(`Fotos acima de 10 MB foram ignoradas: ${tooBig.map((f) => f.name).join(', ')}`)
    const ok = files.filter((f) => f.size <= MAX_BYTES)
    if (ok.length) upload.mutate(ok)
    if (fileInput.current) fileInput.current.value = ''
  }

  const i = inspection.data
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>Entrada do veículo</CardTitle>
        {canRecord && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              <ClipboardList aria-hidden /> Checklist
            </Button>
            <Button size="sm" variant="outline" disabled={upload.isPending} onClick={() => fileInput.current?.click()}>
              <Camera aria-hidden /> {upload.isPending ? 'Enviando…' : 'Fotos'}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              multiple
              className="hidden"
              aria-label="Enviar fotos do veículo"
              onChange={(e) => pickFiles(e.target.files)}
            />
          </div>
        )}
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        {i &&
          (i.updatedAt ? (
            <div className="grid gap-2">
              <dl className="grid gap-2 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Combustível</dt>
                  <dd>{i.fuelLevel ? fuelLevelLabels[i.fuelLevel] : '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Itens presentes</dt>
                  <dd>{i.presentItems.length ? i.presentItems.join(', ') : 'Nenhum marcado'}</dd>
                </div>
                {i.damages && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">Avarias</dt>
                    <dd className="whitespace-pre-wrap">{i.damages}</dd>
                  </div>
                )}
                {i.belongings && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">Pertences do cliente</dt>
                    <dd>{i.belongings}</dd>
                  </div>
                )}
              </dl>
              <p className="text-xs text-muted-foreground">
                Vistoria por {i.inspectedBy ?? '—'} em {formatDateTime(i.updatedAt)}
              </p>
            </div>
          ) : (
            <p className="text-muted-foreground">Checklist de entrada ainda não preenchido.</p>
          ))}

        {photos.data && photos.data.length > 0 && (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.data.map((p) => (
              <li key={p.id} className="group relative">
                <button
                  type="button"
                  className="block w-full"
                  onClick={() => setViewing(p)}
                  aria-label={`Ver foto${p.caption ? `: ${p.caption}` : ''}`}
                >
                  <PhotoImage orderId={order.id} photo={p} className="aspect-square w-full rounded-md border object-cover" />
                </button>
                {editable && can(Permissions.workOrdersManage) && (
                  <Button
                    variant="secondary"
                    size="icon-xs"
                    className="absolute top-1 right-1 opacity-90"
                    aria-label="Excluir foto"
                    onClick={() => setRemoving(p)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      {editing && i && <InspectionDialog orderId={order.id} inspection={i} onClose={() => setEditing(false)} />}
      {viewing && (
        <Dialog open onOpenChange={(open) => !open && setViewing(null)} disablePointerDismissal={false}>
          <DialogContent className="sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle>{viewing.caption ?? 'Foto do veículo'}</DialogTitle>
            </DialogHeader>
            <PhotoImage orderId={order.id} photo={viewing} className="max-h-[70svh] w-full rounded-md object-contain" />
            <p className="text-xs text-muted-foreground">
              Enviada por {viewing.uploadedBy ?? '—'} em {formatDateTime(viewing.createdAt)}
            </p>
          </DialogContent>
        </Dialog>
      )}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Excluir foto?"
        description="A foto será removida desta ordem de serviço."
        confirmLabel="Excluir"
        destructive
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
      />
    </Card>
  )
}

/** Data URLs are released with the query cache, unlike object URLs that must be revoked by hand. */
function toDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

function PhotoImage({ orderId, photo, className }: { orderId: string; photo: Photo; className: string }) {
  const image = useQuery({
    queryKey: ['photo', photo.id],
    queryFn: async () => toDataUrl(await intakeService.photoBlob(orderId, photo.id)),
    staleTime: Infinity,
  })
  const url = image.data

  if (!url) return <div className={`${className} animate-pulse bg-muted`} role="status" aria-label="Carregando foto" />
  return <img src={url} alt={photo.caption ?? 'Foto do veículo'} className={className} />
}

function InspectionDialog({ orderId, inspection, onClose }: { orderId: string; inspection: Inspection; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [fuel, setFuel] = useState<FuelLevel | ''>(inspection.fuelLevel ?? '')
  const [items, setItems] = useState<string[]>(inspection.presentItems)
  const [damages, setDamages] = useState(inspection.damages ?? '')
  const [belongings, setBelongings] = useState(inspection.belongings ?? '')

  const save = useMutation({
    mutationFn: () =>
      intakeService.saveInspection(orderId, {
        fuelLevel: fuel || null,
        presentItems: items,
        damages: damages.trim() || null,
        belongings: belongings.trim() || null,
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['inspection', orderId], saved)
      toast.success('Checklist salvo.')
      onClose()
    },
    onError: notifyError,
  })

  const toggle = (item: string) => setItems(items.includes(item) ? items.filter((i) => i !== item) : [...items, item])

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Checklist de entrada</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <FormField label="Nível de combustível" htmlFor="fuelLevel">
            <NativeSelect id="fuelLevel" value={fuel} onChange={(e) => setFuel(e.target.value as FuelLevel | '')}>
              <option value="">Não informado</option>
              {Object.entries(fuelLevelLabels).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Itens presentes no veículo</legend>
            <div className="grid grid-cols-2 gap-2">
              {inspection.checklistItems.map((item) => (
                <label
                  key={item}
                  className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-accent"
                >
                  <input type="checkbox" className="accent-primary" checked={items.includes(item)} onChange={() => toggle(item)} />
                  {item}
                </label>
              ))}
            </div>
          </fieldset>
          <FormField label="Avarias encontradas" htmlFor="damages" hint="Riscos, amassados, vidros trincados, luzes acesas no painel…">
            <Textarea id="damages" rows={3} maxLength={2000} value={damages} onChange={(e) => setDamages(e.target.value)} />
          </FormField>
          <FormField label="Pertences do cliente no veículo" htmlFor="belongings">
            <Textarea id="belongings" rows={2} maxLength={1000} value={belongings} onChange={(e) => setBelongings(e.target.value)} />
          </FormField>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Salvando…' : 'Salvar checklist'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
