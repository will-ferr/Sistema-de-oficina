import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { authService } from '@/services/auth'
import { handleFormError } from '@/utils/form'
import { passwordSchema } from '@/utils/validation'
import { FormField } from './FormField'

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Informe a senha atual.'),
    newPassword: passwordSchema,
    confirmation: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmation, { path: ['confirmation'], message: 'As senhas não conferem.' })

type FormValues = z.infer<typeof schema>

export function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', confirmation: '' },
  })
  const { errors } = form.formState

  const mutation = useMutation({
    mutationFn: (v: FormValues) => authService.changePassword(v.currentPassword, v.newPassword),
    onSuccess: () => {
      toast.success('Senha alterada com sucesso.')
      form.reset()
      onOpenChange(false)
    },
    onError: (error) => handleFormError(error, form.setError),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Alterar senha</DialogTitle>
        </DialogHeader>
        <form id="change-password" className="grid gap-4" onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
          <FormField label="Senha atual" htmlFor="currentPassword" error={errors.currentPassword?.message}>
            <Input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              aria-invalid={!!errors.currentPassword}
              {...form.register('currentPassword')}
            />
          </FormField>
          <FormField
            label="Nova senha"
            htmlFor="newPassword"
            error={errors.newPassword?.message}
            hint="Mínimo de 8 caracteres, com maiúscula, minúscula e número."
          >
            <Input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              aria-invalid={!!errors.newPassword}
              {...form.register('newPassword')}
            />
          </FormField>
          <FormField label="Confirmar nova senha" htmlFor="confirmation" error={errors.confirmation?.message}>
            <Input
              id="confirmation"
              type="password"
              autoComplete="new-password"
              aria-invalid={!!errors.confirmation}
              {...form.register('confirmation')}
            />
          </FormField>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="change-password" disabled={mutation.isPending}>
            {mutation.isPending ? 'Salvando…' : 'Alterar senha'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
