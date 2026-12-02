import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { FormField } from '@/components/shared/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { usersService } from '@/services/users'
import type { User } from '@/types/auth'
import { handleFormError } from '@/utils/form'
import { passwordSchema } from '@/utils/validation'

const schema = z.object({ newPassword: passwordSchema })

export function ResetPasswordDialog({ user, open, onOpenChange }: { user: User; open: boolean; onOpenChange: (open: boolean) => void }) {
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { newPassword: '' } })

  const mutation = useMutation({
    mutationFn: ({ newPassword }: z.infer<typeof schema>) => usersService.resetPassword(user.id, newPassword),
    onSuccess: () => {
      toast.success('Senha redefinida. As sessões abertas do usuário foram encerradas.')
      onOpenChange(false)
    },
    onError: (error) => handleFormError(error, form.setError),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Redefinir senha</DialogTitle>
          <DialogDescription>Defina uma nova senha para {user.name}. As sessões abertas serão encerradas.</DialogDescription>
        </DialogHeader>
        <form id="reset-password" onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
          <FormField label="Nova senha" htmlFor="newPassword" error={form.formState.errors.newPassword?.message}>
            <Input id="newPassword" type="password" autoComplete="new-password" {...form.register('newPassword')} />
          </FormField>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="reset-password" disabled={mutation.isPending}>
            {mutation.isPending ? 'Salvando…' : 'Redefinir'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
