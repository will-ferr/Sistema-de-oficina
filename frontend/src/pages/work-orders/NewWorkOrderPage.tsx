import { zodResolver } from '@hookform/resolvers/zod'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { CustomerPicker } from '@/components/shared/CustomerPicker'
import { FormField, FormSection } from '@/components/shared/FormField'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { PageHeader } from '@/components/shared/PageStates'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { customersService } from '@/services/registry'
import { workOrdersService } from '@/services/workOrders'
import { formatNumber, formatPlate } from '@/utils/format'
import { handleFormError } from '@/utils/form'

const schema = z.object({
  customer: z
    .object({ id: z.string(), name: z.string() })
    .nullable()
    .refine((c) => c !== null, 'Selecione o cliente.'),
  vehicleId: z.string().min(1, 'Selecione o veículo.'),
  entryMileage: z.coerce.number<number>().int('Informe um número inteiro.').min(0, 'A quilometragem não pode ser negativa.'),
  reportedProblem: z.string().trim().min(1, 'Descreva o problema relatado pelo cliente.').max(2000),
  expectedDeliveryAt: z.string(),
  internalNotes: z.string().max(2000),
})
type FormInput = z.input<typeof schema>
type FormValues = z.output<typeof schema>

export function NewWorkOrderPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const form = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { customer: null, vehicleId: '', entryMileage: 0, reportedProblem: '', expectedDeliveryAt: '', internalNotes: '' },
  })
  const { errors } = form.formState
  const unsaved = useUnsavedChanges(form.formState.isDirty)
  const customer = useWatch({ control: form.control, name: 'customer' })
  const vehicleId = useWatch({ control: form.control, name: 'vehicleId' })

  const details = useQuery({
    queryKey: ['customer', customer?.id],
    queryFn: () => customersService.get(customer!.id),
    enabled: !!customer,
  })
  const vehicles = details.data?.vehicles ?? []

  // Suggest the last known mileage when the vehicle is chosen.
  useEffect(() => {
    const vehicle = details.data?.vehicles.find((v) => v.id === vehicleId)
    if (vehicle) form.setValue('entryMileage', vehicle.currentMileage)
  }, [vehicleId, details.data, form])

  const mutation = useMutation({
    mutationFn: (v: FormValues) =>
      workOrdersService.create({
        customerId: v.customer!.id,
        vehicleId: v.vehicleId,
        entryMileage: v.entryMileage,
        reportedProblem: v.reportedProblem,
        expectedDeliveryAt: v.expectedDeliveryAt || null,
        internalNotes: v.internalNotes.trim() || null,
      }),
    onSuccess: (order) => {
      toast.success('Ordem de serviço aberta.')
      void queryClient.invalidateQueries({ queryKey: ['work-orders'] })
      queryClient.setQueryData(['work-order', order.id], order)
      unsaved.allowLeaving()
      navigate(`/ordens-servico/${order.id}`)
    },
    onError: (e) => handleFormError(e, form.setError),
  })

  return (
    <>
      <PageHeader title="Nova ordem de serviço" description="Registre a entrada do veículo. Serviços e peças são adicionados em seguida." />
      {unsaved.dialog}
      <form className="grid max-w-4xl gap-5" onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
        <FormSection title="Cliente e veículo">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Cliente" htmlFor="customer" error={errors.customer?.message} required>
              <Controller
                control={form.control}
                name="customer"
                render={({ field }) => (
                  <CustomerPicker
                    id="customer"
                    value={field.value}
                    invalid={!!errors.customer}
                    onChange={(c) => {
                      field.onChange(c)
                      form.setValue('vehicleId', '')
                    }}
                  />
                )}
              />
            </FormField>
            <FormField
              label="Veículo"
              htmlFor="vehicleId"
              error={errors.vehicleId?.message}
              required
              hint={
                customer && details.data && vehicles.length === 0
                  ? 'Este cliente não tem veículos. Cadastre um na página do cliente.'
                  : undefined
              }
            >
              <NativeSelect
                id="vehicleId"
                disabled={!customer || vehicles.length === 0}
                aria-invalid={!!errors.vehicleId}
                {...form.register('vehicleId')}
              >
                <option value="">{customer ? 'Selecione…' : 'Selecione o cliente primeiro'}</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {formatPlate(v.plate)} · {v.brand} {v.model} {v.modelYear} ({formatNumber(v.currentMileage)} km)
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Quilometragem de entrada" htmlFor="entryMileage" error={errors.entryMileage?.message} required>
              <Input
                id="entryMileage"
                type="number"
                min={0}
                inputMode="numeric"
                aria-invalid={!!errors.entryMileage}
                {...form.register('entryMileage')}
              />
            </FormField>
            <FormField label="Previsão de entrega" htmlFor="expectedDeliveryAt" error={errors.expectedDeliveryAt?.message}>
              <Input id="expectedDeliveryAt" type="date" {...form.register('expectedDeliveryAt')} />
            </FormField>
          </div>
        </FormSection>

        <FormSection title="Atendimento">
          <FormField label="Problema relatado pelo cliente" htmlFor="reportedProblem" error={errors.reportedProblem?.message} required>
            <Textarea id="reportedProblem" rows={4} aria-invalid={!!errors.reportedProblem} {...form.register('reportedProblem')} />
          </FormField>
          <FormField
            label="Observações internas"
            htmlFor="internalNotes"
            error={errors.internalNotes?.message}
            hint="Visíveis somente para a equipe."
          >
            <Textarea id="internalNotes" rows={2} {...form.register('internalNotes')} />
          </FormField>
        </FormSection>

        <div className="flex justify-end gap-2">
          <Button variant="outline" render={<Link to="/ordens-servico" />}>
            Cancelar
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Abrindo…' : 'Abrir ordem de serviço'}
          </Button>
        </div>
      </form>
    </>
  )
}
