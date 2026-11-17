import { zodResolver } from '@hookform/resolvers/zod'
import { Wrench } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useLocation, useNavigate } from 'react-router'
import { z } from 'zod'
import { FormField } from '@/components/shared/FormField'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { toApiError } from '@/services/api'
import { emailSchema } from '@/utils/validation'

const schema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Informe a senha.'),
})

type FormValues = z.infer<typeof schema>

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState<string | null>(null)
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } })
  const { errors, isSubmitting } = form.formState

  const onSubmit = async (values: FormValues) => {
    setError(null)
    try {
      await login(values.email, values.password)
      const from = (location.state as { from?: string } | null)?.from
      navigate(from && from !== '/login' ? from : '/', { replace: true })
    } catch (e) {
      setError(toApiError(e).message)
    }
  }

  return (
    <div className="grid min-h-svh lg:grid-cols-[1fr_480px]">
      <section
        aria-hidden
        className="relative hidden overflow-hidden bg-sidebar lg:flex lg:flex-col lg:justify-between lg:p-12"
        style={{
          backgroundImage:
            'repeating-linear-gradient(135deg, transparent 0 22px, color-mix(in oklch, var(--sidebar-primary) 9%, transparent) 22px 24px)',
        }}
      >
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
            <Wrench className="size-5" />
          </span>
          <span className="text-lg font-semibold text-sidebar-accent-foreground">Oficina</span>
        </div>
        <div className="max-w-md">
          <p className="text-3xl leading-tight font-semibold text-sidebar-accent-foreground">
            Da entrada do veículo à entrega, tudo no mesmo lugar.
          </p>
          <p className="mt-3 text-sidebar-foreground/70">
            Ordens de serviço, estoque, financeiro e histórico de manutenção para carros e motos.
          </p>
        </div>
        <p className="text-xs text-sidebar-foreground/50">Gestão para oficinas mecânicas</p>
      </section>

      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <span className="flex size-10 items-center justify-center rounded-md bg-sidebar text-sidebar-primary">
              <Wrench className="size-5" aria-hidden />
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Entrar</h1>
          <p className="mt-1 text-sm text-muted-foreground">Use o e-mail e a senha cadastrados pelo administrador.</p>

          <form className="mt-8 grid gap-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
            {error && (
              <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <FormField label="E-mail" htmlFor="email" error={errors.email?.message}>
              <Input id="email" type="email" autoComplete="username" autoFocus aria-invalid={!!errors.email} {...form.register('email')} />
            </FormField>
            <FormField label="Senha" htmlFor="password" error={errors.password?.message}>
              <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!errors.password} {...form.register('password')} />
            </FormField>
            <Button type="submit" size="lg" className="mt-2" disabled={isSubmitting}>
              {isSubmitting ? 'Entrando…' : 'Entrar'}
            </Button>
          </form>
        </div>
      </main>
    </div>
  )
}
