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
import { ErrorState, ListEmptyState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/contexts/useAuth'
import { useListState } from '@/hooks/useListState'
import { suppliersService } from '@/services/registry'
import type { Supplier } from '@/types/registry'
import { formatDocument, formatPhone } from '@/utils/format'
import { handleFormError, notifyError } from '@/utils/form'
import { Permissions } from '@/utils/permissions'
import { isValidCnpj, isValidCpf, onlyDigits, optionalEmailSchema } from '@/utils/validation'
import { maskDocument, maskPhone, withMask } from '@/utils/masks'

export function SuppliersPage() {
  const isPhone = useIsPhone()
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const canManage = can(Permissions.suppliersManage)
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Supplier | null>(null)
  const list = useListState()
  const query = useQuery({
    queryKey: ['suppliers', list.params],
    queryFn: () => suppliersService.list(list.params),
    placeholderData: keepPreviousData,
  })

  const remove = useMutation({
    mutationFn: (id: string) => suppliersService.remove(id),
    onSuccess: () => {
      toast.success('Fornecedor excluído.')
      setDeleting(null)
      void queryClient.invalidateQueries({ queryKey: ['suppliers'] })
    },
    onError: (e) => {
      setDeleting(null)
      notifyError(e)
    },
  })

  return (
    <>
      <PageHeader
        title="Fornecedores"
        description="Fornecedores de peças e produtos."
        actions={
          canManage && (
            <Button aria-keyshortcuts="n" onClick={() => setEditing('new')}>
              <Plus aria-hidden /> Novo fornecedor
            </Button>
          )
        }
      />
      <SearchBar value={list.search} onChange={list.setSearch} placeholder="Buscar por nome, contato ou CNPJ" />

      {query.isPending && <LoadingRows />}
      {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
      {query.data?.totalCount === 0 && (
        <ListEmptyState
          filtered={list.isFiltered}
          onClear={list.clearFilters}
          emptyTitle="Nenhum fornecedor cadastrado"
          emptyDescription="Cadastre os fornecedores para registrar compras e fazer pedidos."
          notFoundTitle="Nenhum fornecedor encontrado"
        />
      )}
      {query.data && query.data.totalCount > 0 && (
        <>
          {isPhone ? (
            <CardList
              label="Fornecedores"
              rows={query.data.items.map((s) => ({
                id: s.id,
                title: s.name,
                details: [[s.contactName, s.phone ? formatPhone(s.phone) : null].filter(Boolean).join(' · ') || null, s.email],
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
                    <TableHead>Nome</TableHead>
                    <TableHead className="hidden md:table-cell">CNPJ/CPF</TableHead>
                    <TableHead className="hidden sm:table-cell">Contato</TableHead>
                    <TableHead className="hidden lg:table-cell">E-mail</TableHead>
                    {canManage && (
                      <TableHead className="w-24 text-right">
                        <span className="sr-only">Ações</span>
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.items.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell className="hidden font-mono text-xs md:table-cell">
                        {s.document ? formatDocument(s.document) : '—'}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {s.contactName ?? '—'}
                        {s.phone && <span className="block text-xs text-muted-foreground">{formatPhone(s.phone)}</span>}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground lg:table-cell">{s.email ?? '—'}</TableCell>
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

      {editing && <SupplierFormDialog supplier={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Excluir fornecedor?"
        description={`"${deleting?.name}" sairá das listagens. Produtos e lançamentos já vinculados são preservados.`}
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
  document: z.string().refine((v) => v.trim() === '' || isValidCnpj(v) || isValidCpf(v), 'CNPJ/CPF inválido.'),
  contactName: z.string().max(150),
  phone: z.string().refine((v) => v.trim() === '' || [10, 11].includes(onlyDigits(v).length), 'Informe DDD + número.'),
  email: optionalEmailSchema,
  notes: z.string().max(1000),
})
type FormValues = z.infer<typeof schema>

function SupplierFormDialog({ supplier, onClose }: { supplier: Supplier | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: supplier?.name ?? '',
      document: supplier?.document ? formatDocument(supplier.document) : '',
      contactName: supplier?.contactName ?? '',
      phone: supplier?.phone ? formatPhone(supplier.phone) : '',
      email: supplier?.email ?? '',
      notes: supplier?.notes ?? '',
    },
  })
  const { errors } = form.formState

  const mutation = useMutation({
    mutationFn: (v: FormValues) => {
      const blank = (s: string) => s.trim() || null
      const input = {
        name: v.name,
        document: blank(onlyDigits(v.document)),
        contactName: blank(v.contactName),
        phone: blank(onlyDigits(v.phone)),
        email: blank(v.email),
        notes: blank(v.notes),
      }
      return supplier ? suppliersService.update(supplier.id, input) : suppliersService.create(input)
    },
    onSuccess: () => {
      toast.success(supplier ? 'Fornecedor atualizado.' : 'Fornecedor cadastrado.')
      void queryClient.invalidateQueries({ queryKey: ['suppliers'] })
      onClose()
    },
    onError: (e) => handleFormError(e, form.setError),
  })
  const field = (name: keyof FormValues) => ({ id: name, 'aria-invalid': !!errors[name], ...form.register(name) })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{supplier ? 'Editar fornecedor' : 'Novo fornecedor'}</DialogTitle>
        </DialogHeader>
        <form id="supplier-form" className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
          <FormField label="Nome / razão social" htmlFor="name" error={errors.name?.message} required className="sm:col-span-2">
            <Input {...field('name')} />
          </FormField>
          <FormField label="CNPJ/CPF" htmlFor="document" error={errors.document?.message}>
            <Input
              inputMode="numeric"
              {...withMask(field('document'), maskDocument)}
              onBlur={(e) => form.setValue('document', formatDocument(e.target.value))}
            />
          </FormField>
          <FormField label="Contato" htmlFor="contactName" error={errors.contactName?.message}>
            <Input {...field('contactName')} />
          </FormField>
          <FormField label="Telefone" htmlFor="phone" error={errors.phone?.message}>
            <Input
              inputMode="tel"
              {...withMask(field('phone'), maskPhone)}
              onBlur={(e) => form.setValue('phone', formatPhone(e.target.value))}
            />
          </FormField>
          <FormField label="E-mail" htmlFor="email" error={errors.email?.message}>
            <Input type="email" {...field('email')} />
          </FormField>
          <FormField label="Observações" htmlFor="notes" error={errors.notes?.message} className="sm:col-span-2">
            <Textarea rows={2} {...field('notes')} />
          </FormField>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="supplier-form" disabled={mutation.isPending}>
            {mutation.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
