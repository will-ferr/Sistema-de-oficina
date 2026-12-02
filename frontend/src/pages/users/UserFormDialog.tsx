import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { FormField } from '@/components/shared/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { usersService } from '@/services/users'
import type { User } from '@/types/auth'
import { handleFormError } from '@/utils/form'
import { RoleLabels } from '@/utils/permissions'
import { emailSchema, passwordSchema } from '@/utils/validation'

const baseSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome.').max(150),
  email: emailSchema,
  roles: z.array(z.string()).min(1, 'Selecione ao menos um perfil.'),
  isActive: z.boolean(),
  password: z.string().optional(),
})

const createSchema = baseSchema.extend({ password: passwordSchema })

type FormValues = z.infer<typeof baseSchema>

interface Props {
  user: User | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function UserFormDialog({ user, open, onOpenChange }: Props) {
  const queryClient = useQueryClient()
  const isNew = user === null
  const form = useForm<FormValues>({
    resolver: zodResolver(isNew ? createSchema : baseSchema),
    defaultValues: {
      name: user?.name ?? '',
      email: user?.email ?? '',
      roles: user?.roles ?? [],
      isActive: user?.isActive ?? true,
      password: '',
    },
  })
  const { errors } = form.formState

  const mutation = useMutation({
    mutationFn: (values: FormValues) => (isNew ? usersService.create(values) : usersService.update(user.id, values)),
    onSuccess: () => {
      toast.success(isNew ? 'Usuário criado.' : 'Usuário atualizado.')
      void queryClient.invalidateQueries({ queryKey: ['users'] })
      onOpenChange(false)
    },
    onError: (error) => handleFormError(error, form.setError),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isNew ? 'Novo usuário' : 'Editar usuário'}</DialogTitle>
        </DialogHeader>
        <form id="user-form" className="grid gap-4" onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
          <FormField label="Nome" htmlFor="name" error={errors.name?.message} required>
            <Input id="name" aria-invalid={!!errors.name} {...form.register('name')} />
          </FormField>
          <FormField label="E-mail" htmlFor="email" error={errors.email?.message} required>
            <Input id="email" type="email" aria-invalid={!!errors.email} {...form.register('email')} />
          </FormField>
          {isNew && (
            <FormField
              label="Senha inicial"
              htmlFor="password"
              error={errors.password?.message}
              required
              hint="Mínimo de 8 caracteres, com maiúscula, minúscula e número."
            >
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                aria-invalid={!!errors.password}
                {...form.register('password')}
              />
            </FormField>
          )}
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Perfis *</legend>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(RoleLabels).map(([value, label]) => (
                <label
                  key={value}
                  className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-accent"
                >
                  <input type="checkbox" value={value} className="accent-primary" {...form.register('roles')} />
                  {label}
                </label>
              ))}
            </div>
            {errors.roles && (
              <p role="alert" className="text-xs text-destructive">
                {errors.roles.message}
              </p>
            )}
          </fieldset>
          {!isNew && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-primary" {...form.register('isActive')} />
              Usuário ativo (pode entrar no sistema)
            </label>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="user-form" disabled={mutation.isPending}>
            {mutation.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
