import { zodResolver } from '@hookform/resolvers/zod'
import { CardList } from '@/components/shared/CardList'
import { useIsPhone } from '@/hooks/useMediaQuery'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { FormField } from '@/components/shared/FormField'
import { Pagination, SearchBar } from '@/components/shared/ListControls'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { ErrorState, ListEmptyState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/contexts/useAuth'
import { useListState } from '@/hooks/useListState'
import { categoriesService, serviceOfferingsService } from '@/services/registry'
import type { ServiceOffering } from '@/types/registry'
import { formatCurrency } from '@/utils/format'
import { handleFormError, notifyError } from '@/utils/form'
import { applicabilityLabels, formatMinutes, optionsOf } from '@/utils/labels'
import { Permissions } from '@/utils/permissions'
import { CategoriesDialog } from './CategoriesDialog'
import { MoneyInput } from '@/components/shared/MoneyInput'

export function ServicesPage() {
  const isPhone = useIsPhone()
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const canManage = can(Permissions.catalogManage)
  const [editing, setEditing] = useState<ServiceOffering | 'new' | null>(null)
  const [deleting, setDeleting] = useState<ServiceOffering | null>(null)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const list = useListState({ categoryId: '', isActive: '' })
  const categories = useQuery({ queryKey: ['categories', 'Service'], queryFn: () => categoriesService.list('Service') })
  const query = useQuery({
    queryKey: ['services', list.params],
    queryFn: () => serviceOfferingsService.list(list.params),
    placeholderData: keepPreviousData,
  })

  const remove = useMutation({
    mutationFn: (id: string) => serviceOfferingsService.remove(id),
    onSuccess: () => {
      toast.success('Serviço excluído.')
      setDeleting(null)
      void queryClient.invalidateQueries({ queryKey: ['services'] })
    },
    onError: (e) => {
      setDeleting(null)
      notifyError(e)
    },
  })

  return (
    <>
      <PageHeader
        title="Serviços"
        description="Catálogo de serviços oferecidos, com valor padrão e tempo estimado."
        actions={
          canManage && (
            <>
              <Button variant="outline" onClick={() => setCategoriesOpen(true)}>
                <Tags aria-hidden /> Categorias
              </Button>
              <Button aria-keyshortcuts="n" onClick={() => setEditing('new')}>
                <Plus aria-hidden /> Novo serviço
              </Button>
            </>
          )
        }
      />

      <SearchBar value={list.search} onChange={list.setSearch} placeholder="Buscar serviço ou categoria">
        <NativeSelect aria-label="Categoria" value={list.filters.categoryId} onChange={(e) => list.setFilter('categoryId', e.target.value)}>
          <option value="">Todas as categorias</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Situação" value={list.filters.isActive} onChange={(e) => list.setFilter('isActive', e.target.value)}>
          <option value="">Ativos e inativos</option>
          <option value="true">Ativos</option>
          <option value="false">Inativos</option>
        </NativeSelect>
      </SearchBar>

      {query.isPending && <LoadingRows />}
      {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
      {query.data?.totalCount === 0 && (
        <ListEmptyState
          filtered={list.isFiltered}
          onClear={list.clearFilters}
          emptyTitle="Nenhum serviço cadastrado"
          emptyDescription="Com preço e tempo de cada serviço, o orçamento da OS fica mais rápido."
          notFoundTitle="Nenhum serviço encontrado"
        />
      )}

      {query.data && query.data.totalCount > 0 && (
        <>
          {isPhone ? (
            <CardList
              label="Serviços"
              rows={query.data.items.map((s) => ({
                id: s.id,
                title: s.name,
                aside: formatCurrency(s.defaultPrice),
                details: [`${s.categoryName} · ${formatMinutes(s.estimatedMinutes)}`, applicabilityLabels[s.applicability]],
                badge: s.isActive ? undefined : <Badge variant="outline">Inativo</Badge>,
                muted: !s.isActive,
                actions: canManage ? (
                  <>
                    <Button variant="ghost" size="icon-sm" aria-label={`Editar ${s.name}`} onClick={() => setEditing(s)}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Excluir ${s.name}`} onClick={() => setDeleting(s)}>
                      <Trash2 />
                    </Button>
                  </>
                ) : undefined,
              }))}
            />
          ) : (
            <div className="rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Serviço</TableHead>
                    <TableHead className="hidden md:table-cell">Categoria</TableHead>
                    <TableHead className="hidden lg:table-cell">Aplicação</TableHead>
                    <TableHead className="hidden sm:table-cell">Tempo</TableHead>
                    <TableHead className="text-right">Valor padrão</TableHead>
                    {canManage && (
                      <TableHead className="w-24 text-right">
                        <span className="sr-only">Ações</span>
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.items.map((s) => (
                    <TableRow key={s.id} className={s.isActive ? '' : 'opacity-60'}>
                      <TableCell>
                        <span className="font-medium">{s.name}</span>
                        {!s.isActive && (
                          <Badge variant="outline" className="ml-2">
                            Inativo
                          </Badge>
                        )}
                        {s.description && <p className="max-w-md truncate text-xs text-muted-foreground">{s.description}</p>}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{s.categoryName}</TableCell>
                      <TableCell className="hidden lg:table-cell">{applicabilityLabels[s.applicability]}</TableCell>
                      <TableCell className="hidden sm:table-cell">{formatMinutes(s.estimatedMinutes)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(s.defaultPrice)}</TableCell>
                      {canManage && (
                        <TableCell className="text-right">
                          <Button variant="ghost" size="icon-sm" aria-label={`Editar ${s.name}`} onClick={() => setEditing(s)}>
                            <Pencil />
                          </Button>
                          <Button variant="ghost" size="icon-sm" aria-label={`Excluir ${s.name}`} onClick={() => setDeleting(s)}>
                            <Trash2 />
                          </Button>
                        </TableCell>
                      )}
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

      {editing && <ServiceFormDialog service={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {categoriesOpen && <CategoriesDialog kind="Service" open onOpenChange={setCategoriesOpen} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Excluir serviço?"
        description={`"${deleting?.name}" sairá do catálogo. Ordens de serviço antigas mantêm os valores registrados. Para apenas deixar de oferecê-lo, prefira marcá-lo como inativo.`}
        confirmLabel="Excluir"
        destructive
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </>
  )
}

const schema = z.object({
  name: z.string().trim().min(1, 'Informe o nome.').max(120),
  description: z.string().max(1000),
  categoryId: z.string().min(1, 'Selecione a categoria.'),
  defaultPrice: z.coerce.number<number>().min(0, 'O valor não pode ser negativo.'),
  estimatedMinutes: z.coerce.number<number>().int().min(1, 'Informe o tempo em minutos.'),
  applicability: z.enum(['Car', 'Motorcycle', 'Both']),
  isActive: z.boolean(),
  recommendedIntervalKm: z
    .string()
    .refine((v) => v === '' || (Number.isInteger(Number(v)) && Number(v) >= 100), 'Informe ao menos 100 km.'),
  recommendedIntervalMonths: z
    .string()
    .refine((v) => v === '' || (Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 120), 'De 1 a 120 meses.'),
})
type FormValues = z.infer<typeof schema>

function ServiceFormDialog({ service, onClose }: { service: ServiceOffering | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const categories = useQuery({ queryKey: ['categories', 'Service'], queryFn: () => categoriesService.list('Service') })
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: service
      ? {
          ...service,
          description: service.description ?? '',
          recommendedIntervalKm: service.recommendedIntervalKm?.toString() ?? '',
          recommendedIntervalMonths: service.recommendedIntervalMonths?.toString() ?? '',
        }
      : {
          name: '',
          description: '',
          categoryId: '',
          defaultPrice: 0,
          estimatedMinutes: 60,
          applicability: 'Both',
          isActive: true,
          recommendedIntervalKm: '',
          recommendedIntervalMonths: '',
        },
  })
  const { errors } = form.formState

  const mutation = useMutation({
    mutationFn: (v: FormValues) => {
      const input = {
        ...v,
        description: v.description.trim() || null,
        recommendedIntervalKm: v.recommendedIntervalKm ? Number(v.recommendedIntervalKm) : null,
        recommendedIntervalMonths: v.recommendedIntervalMonths ? Number(v.recommendedIntervalMonths) : null,
      }
      return service ? serviceOfferingsService.update(service.id, input) : serviceOfferingsService.create(input)
    },
    onSuccess: () => {
      toast.success(service ? 'Serviço atualizado.' : 'Serviço cadastrado.')
      void queryClient.invalidateQueries({ queryKey: ['services'] })
      onClose()
    },
    onError: (e) => handleFormError(e, form.setError),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{service ? 'Editar serviço' : 'Novo serviço'}</DialogTitle>
        </DialogHeader>
        <form id="service-form" className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
          <FormField label="Nome" htmlFor="name" error={errors.name?.message} required className="sm:col-span-2">
            <Input id="name" aria-invalid={!!errors.name} {...form.register('name')} />
          </FormField>
          <FormField label="Categoria" htmlFor="categoryId" error={errors.categoryId?.message} required>
            <NativeSelect id="categoryId" aria-invalid={!!errors.categoryId} {...form.register('categoryId')}>
              <option value="">Selecione…</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Aplicação" htmlFor="applicability" required>
            <NativeSelect id="applicability" {...form.register('applicability')}>
              {optionsOf(applicabilityLabels).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Valor padrão" htmlFor="defaultPrice" error={errors.defaultPrice?.message} required>
            <MoneyInput id="defaultPrice" {...form.register('defaultPrice')} />
          </FormField>
          <FormField label="Tempo estimado (min)" htmlFor="estimatedMinutes" error={errors.estimatedMinutes?.message} required>
            <Input id="estimatedMinutes" type="number" min={1} inputMode="numeric" {...form.register('estimatedMinutes')} />
          </FormField>
          <FormField label="Descrição" htmlFor="description" error={errors.description?.message} className="sm:col-span-2">
            <Textarea id="description" rows={2} {...form.register('description')} />
          </FormField>
          <FormField
            label="Repetir a cada (km)"
            htmlFor="recommendedIntervalKm"
            error={errors.recommendedIntervalKm?.message}
            hint="Opcional. Gera lembrete de revisão."
          >
            <Input
              id="recommendedIntervalKm"
              type="number"
              min={100}
              step={500}
              inputMode="numeric"
              {...form.register('recommendedIntervalKm')}
            />
          </FormField>
          <FormField
            label="Repetir a cada (meses)"
            htmlFor="recommendedIntervalMonths"
            error={errors.recommendedIntervalMonths?.message}
            hint="Opcional. O que vencer primeiro vale."
          >
            <Input
              id="recommendedIntervalMonths"
              type="number"
              min={1}
              max={120}
              inputMode="numeric"
              {...form.register('recommendedIntervalMonths')}
            />
          </FormField>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" className="accent-primary" {...form.register('isActive')} /> Serviço ativo (aparece ao montar ordens de
            serviço)
          </label>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="service-form" disabled={mutation.isPending}>
            {mutation.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
