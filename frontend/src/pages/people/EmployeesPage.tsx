import { zodResolver } from '@hookform/resolvers/zod'
import { CardList } from '@/components/shared/CardList'
import { useIsPhone } from '@/hooks/useMediaQuery'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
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
import { useAuth } from '@/contexts/useAuth'
import { useListState } from '@/hooks/useListState'
import { employeesService } from '@/services/registry'
import type { Employee } from '@/types/registry'
import { formatDate, formatDocument, formatPhone, todayIso } from '@/utils/format'
import { handleFormError, notifyError } from '@/utils/form'
import { employeeStatusLabels, optionsOf } from '@/utils/labels'
import { Permissions } from '@/utils/permissions'
import { isValidCpf, onlyDigits, optionalEmailSchema } from '@/utils/validation'
import { maskDocument, maskPhone, withMask } from '@/utils/masks'

export function EmployeesPage() {
  const isPhone = useIsPhone()
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const canManage = can(Permissions.employeesManage)
  const [editing, setEditing] = useState<Employee | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Employee | null>(null)
  const list = useListState({ status: '' })
  const query = useQuery({
    queryKey: ['employees', list.params],
    queryFn: () => employeesService.list(list.params),
    placeholderData: keepPreviousData,
  })

  const remove = useMutation({
    mutationFn: (id: string) => employeesService.remove(id),
    onSuccess: () => {
      toast.success('Funcionário excluído.')
      setDeleting(null)
      void queryClient.invalidateQueries({ queryKey: ['employees'] })
    },
    onError: (e) => {
      setDeleting(null)
      notifyError(e)
    },
  })

  return (
    <>
      <PageHeader
        title="Funcionários"
        description="Equipe da oficina. Mecânicos ativos podem ser vinculados às ordens de serviço."
        actions={
          canManage && (
            <Button aria-keyshortcuts="n" onClick={() => setEditing('new')}>
              <Plus aria-hidden /> Novo funcionário
            </Button>
          )
        }
      />
      <SearchBar value={list.search} onChange={list.setSearch} placeholder="Buscar por nome, cargo ou especialidade">
        <NativeSelect aria-label="Situação" value={list.filters.status} onChange={(e) => list.setFilter('status', e.target.value)}>
          <option value="">Todas as situações</option>
          {optionsOf(employeeStatusLabels).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </NativeSelect>
      </SearchBar>

      {query.isPending && <LoadingRows />}
      {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
      {query.data?.totalCount === 0 && (
        <ListEmptyState
          filtered={list.isFiltered}
          onClear={list.clearFilters}
          emptyTitle="Nenhum funcionário cadastrado"
          emptyDescription="Cadastre a equipe para atribuir mecânicos às ordens de serviço e à agenda."
          notFoundTitle="Nenhum funcionário encontrado"
        />
      )}
      {query.data && query.data.totalCount > 0 && (
        <>
          {isPhone ? (
            <CardList
              label="Funcionários"
              rows={query.data.items.map((e) => ({
                id: e.id,
                title: e.name,
                details: [e.specialty ? `${e.position} · ${e.specialty}` : e.position, e.phone ? formatPhone(e.phone) : null],
                badge: <Badge variant={e.status === 'Active' ? 'outline' : 'secondary'}>{employeeStatusLabels[e.status]}</Badge>,
                actions: canManage ? (
                  <>
                    <Button variant="ghost" size="icon-sm" aria-label={`Editar ${e.name}`} onClick={() => setEditing(e)}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Excluir ${e.name}`} onClick={() => setDeleting(e)}>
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
                    <TableHead>Nome</TableHead>
                    <TableHead>Cargo</TableHead>
                    <TableHead className="hidden md:table-cell">Telefone</TableHead>
                    <TableHead className="hidden lg:table-cell">Contratação</TableHead>
                    <TableHead className="hidden sm:table-cell">Situação</TableHead>
                    {canManage && (
                      <TableHead className="w-24 text-right">
                        <span className="sr-only">Ações</span>
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.items.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="font-medium">{e.name}</TableCell>
                      <TableCell>
                        {e.position}
                        {e.specialty && <span className="block text-xs text-muted-foreground">{e.specialty}</span>}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{formatPhone(e.phone)}</TableCell>
                      <TableCell className="hidden lg:table-cell">{formatDate(e.hireDate)}</TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <Badge variant={e.status === 'Active' ? 'outline' : 'secondary'}>{employeeStatusLabels[e.status]}</Badge>
                      </TableCell>
                      {canManage && (
                        <TableCell className="text-right">
                          <Button variant="ghost" size="icon-sm" aria-label={`Editar ${e.name}`} onClick={() => setEditing(e)}>
                            <Pencil />
                          </Button>
                          <Button variant="ghost" size="icon-sm" aria-label={`Excluir ${e.name}`} onClick={() => setDeleting(e)}>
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

      {editing && <EmployeeFormDialog employee={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Excluir funcionário?"
        description="O funcionário sairá das listagens. Para registrar um desligamento, prefira alterar a situação para Desligado."
        confirmLabel="Excluir"
        destructive
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </>
  )
}

const schema = z.object({
  name: z.string().trim().min(1, 'Informe o nome.').max(150),
  cpf: z.string().refine(isValidCpf, 'CPF inválido.'),
  phone: z.string().refine((v) => [10, 11].includes(onlyDigits(v).length), 'Informe DDD + número.'),
  email: optionalEmailSchema,
  position: z.string().trim().min(1, 'Informe o cargo.').max(80),
  specialty: z.string().max(120),
  hireDate: z.string().min(1, 'Informe a data de contratação.'),
  status: z.enum(['Active', 'OnLeave', 'Terminated']),
  commissionPercent: z.coerce
    .number<number>()
    .min(0, 'A comissão deve estar entre 0% e 100%.')
    .max(100, 'A comissão deve estar entre 0% e 100%.'),
})
type FormValues = z.infer<typeof schema>

function EmployeeFormDialog({ employee, onClose }: { employee: Employee | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: employee
      ? {
          ...employee,
          cpf: formatDocument(employee.cpf),
          phone: formatPhone(employee.phone),
          email: employee.email ?? '',
          specialty: employee.specialty ?? '',
        }
      : {
          name: '',
          cpf: '',
          phone: '',
          email: '',
          position: 'Mecânico',
          specialty: '',
          hireDate: todayIso(),
          status: 'Active',
          commissionPercent: 0,
        },
  })
  const { errors } = form.formState

  const mutation = useMutation({
    mutationFn: (v: FormValues) => {
      const input = {
        ...v,
        cpf: onlyDigits(v.cpf),
        phone: onlyDigits(v.phone),
        email: v.email.trim() || null,
        specialty: v.specialty.trim() || null,
      }
      return employee ? employeesService.update(employee.id, input) : employeesService.create(input)
    },
    onSuccess: () => {
      toast.success(employee ? 'Funcionário atualizado.' : 'Funcionário cadastrado.')
      void queryClient.invalidateQueries({ queryKey: ['employees'] })
      onClose()
    },
    onError: (e) => handleFormError(e, form.setError),
  })
  const field = (name: keyof FormValues) => ({ id: name, 'aria-invalid': !!errors[name], ...form.register(name) })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{employee ? 'Editar funcionário' : 'Novo funcionário'}</DialogTitle>
        </DialogHeader>
        <form id="employee-form" className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
          <FormField label="Nome" htmlFor="name" error={errors.name?.message} required className="sm:col-span-2">
            <Input {...field('name')} />
          </FormField>
          <FormField label="CPF" htmlFor="cpf" error={errors.cpf?.message} required>
            <Input
              inputMode="numeric"
              {...withMask(field('cpf'), maskDocument)}
              onBlur={(e) => form.setValue('cpf', formatDocument(e.target.value))}
            />
          </FormField>
          <FormField label="Telefone" htmlFor="phone" error={errors.phone?.message} required>
            <Input
              inputMode="tel"
              {...withMask(field('phone'), maskPhone)}
              onBlur={(e) => form.setValue('phone', formatPhone(e.target.value))}
            />
          </FormField>
          <FormField label="E-mail" htmlFor="email" error={errors.email?.message} className="sm:col-span-2">
            <Input type="email" {...field('email')} />
          </FormField>
          <FormField label="Cargo" htmlFor="position" error={errors.position?.message} required>
            <Input {...field('position')} />
          </FormField>
          <FormField label="Especialidade" htmlFor="specialty" error={errors.specialty?.message}>
            <Input placeholder="Ex.: injeção eletrônica" {...field('specialty')} />
          </FormField>
          <FormField label="Data de contratação" htmlFor="hireDate" error={errors.hireDate?.message} required>
            <Input type="date" {...field('hireDate')} />
          </FormField>
          <FormField label="Situação" htmlFor="status" required>
            <NativeSelect {...field('status')}>
              {optionsOf(employeeStatusLabels).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField
            label="Comissão (%)"
            htmlFor="commissionPercent"
            error={errors.commissionPercent?.message}
            hint="Sobre serviços e mão de obra executados. Use 0 se não houver."
          >
            <Input type="number" step="0.01" min={0} max={100} inputMode="decimal" {...field('commissionPercent')} />
          </FormField>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="employee-form" disabled={mutation.isPending}>
            {mutation.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
