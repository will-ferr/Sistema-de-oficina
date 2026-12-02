import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { CustomerPicker, type PickedCustomer } from '@/components/shared/CustomerPicker'
import { FormField } from '@/components/shared/FormField'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { vehiclesService } from '@/services/registry'
import type { VehicleDetails } from '@/types/registry'
import { formatPlate } from '@/utils/format'
import { handleFormError } from '@/utils/form'
import { fuelLabels, optionsOf, vehicleTypeLabels } from '@/utils/labels'
import { isValidPlate } from '@/utils/validation'
import { maskPlate, withMask } from '@/utils/masks'

const currentYear = new Date().getFullYear()

const schema = z
  .object({
    customer: z
      .object({ id: z.string(), name: z.string() })
      .nullable()
      .refine((c) => c !== null, 'Selecione o cliente.'),
    type: z.enum(['Car', 'Motorcycle']),
    brand: z.string().trim().min(1, 'Informe a marca.').max(60),
    model: z.string().trim().min(1, 'Informe o modelo.').max(80),
    manufactureYear: z.coerce
      .number<number>()
      .int()
      .min(1900, 'Ano inválido.')
      .max(currentYear + 1, 'Ano inválido.'),
    modelYear: z.coerce.number<number>().int(),
    plate: z.string().refine(isValidPlate, 'Placa inválida. Use ABC1234 ou ABC1D23.'),
    color: z.string().max(40),
    currentMileage: z.coerce.number<number>().int('Informe um número inteiro.').min(0, 'A quilometragem não pode ser negativa.'),
    vin: z
      .string()
      .refine((v) => v.trim() === '' || /^[A-HJ-NPR-Z0-9]{17}$/i.test(v.trim()), 'Chassi deve ter 17 caracteres (sem I, O ou Q).'),
    fuel: z.enum(['Gasoline', 'Ethanol', 'Flex', 'Diesel', 'Cng', 'Electric', 'Hybrid']),
    notes: z.string().max(1000),
  })
  .refine((v) => v.modelYear === v.manufactureYear || v.modelYear === v.manufactureYear + 1, {
    path: ['modelYear'],
    message: 'Deve ser o ano de fabricação ou o seguinte.',
  })

type FormInput = z.input<typeof schema>
type FormValues = z.output<typeof schema>

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  vehicle?: VehicleDetails
  /** Pre-selected (and fixed) customer, when adding a vehicle from the customer page. */
  customer?: PickedCustomer
  onSaved?: (vehicle: VehicleDetails) => void
}

export function VehicleFormDialog({ open, onOpenChange, vehicle, customer, onSaved }: Props) {
  const queryClient = useQueryClient()
  const form = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(schema),
    defaultValues: vehicle
      ? {
          customer: { id: vehicle.customerId, name: vehicle.customerName },
          type: vehicle.type,
          brand: vehicle.brand,
          model: vehicle.model,
          manufactureYear: vehicle.manufactureYear,
          modelYear: vehicle.modelYear,
          plate: formatPlate(vehicle.plate),
          color: vehicle.color ?? '',
          currentMileage: vehicle.currentMileage,
          vin: vehicle.vin ?? '',
          fuel: vehicle.fuel,
          notes: vehicle.notes ?? '',
        }
      : {
          customer: customer ?? null,
          type: 'Car',
          brand: '',
          model: '',
          manufactureYear: currentYear,
          modelYear: currentYear,
          plate: '',
          color: '',
          currentMileage: 0,
          vin: '',
          fuel: 'Flex',
          notes: '',
        },
  })
  const { errors } = form.formState

  const mutation = useMutation({
    mutationFn: (v: FormValues) => {
      const input = {
        customerId: v.customer!.id,
        type: v.type,
        brand: v.brand,
        model: v.model,
        manufactureYear: v.manufactureYear,
        modelYear: v.modelYear,
        plate: v.plate,
        color: v.color.trim() || null,
        currentMileage: v.currentMileage,
        vin: v.vin.trim() || null,
        fuel: v.fuel,
        notes: v.notes.trim() || null,
      }
      return vehicle ? vehiclesService.update(vehicle.id, input) : vehiclesService.create(input)
    },
    onSuccess: (saved) => {
      toast.success(vehicle ? 'Veículo atualizado.' : 'Veículo cadastrado.')
      void queryClient.invalidateQueries({ queryKey: ['vehicles'] })
      queryClient.setQueryData(['vehicle', saved.id], saved)
      onSaved?.(saved)
      onOpenChange(false)
    },
    onError: (error) => handleFormError(error, form.setError),
  })

  const field = (name: Exclude<keyof FormInput, 'customer'>) => ({ id: name, 'aria-invalid': !!errors[name], ...form.register(name) })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{vehicle ? 'Editar veículo' : 'Novo veículo'}</DialogTitle>
        </DialogHeader>
        <form id="vehicle-form" className="grid gap-4 sm:grid-cols-6" onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
          <FormField
            label="Cliente (proprietário)"
            htmlFor="customer"
            error={errors.customer?.message}
            required
            className="sm:col-span-6"
            hint={vehicle ? 'Trocar o cliente transfere o veículo para o novo proprietário.' : undefined}
          >
            <Controller
              control={form.control}
              name="customer"
              render={({ field: f }) => (
                <CustomerPicker id="customer" value={f.value} onChange={f.onChange} invalid={!!errors.customer} disabled={!!customer} />
              )}
            />
          </FormField>
          <FormField label="Tipo" htmlFor="type" required className="sm:col-span-2">
            <NativeSelect {...field('type')}>
              {optionsOf(vehicleTypeLabels).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Placa" htmlFor="plate" error={errors.plate?.message} required className="sm:col-span-2">
            <Input
              className="font-mono uppercase"
              {...withMask(field('plate'), maskPlate)}
              onBlur={(e) => form.setValue('plate', formatPlate(e.target.value))}
            />
          </FormField>
          <FormField label="Combustível" htmlFor="fuel" required className="sm:col-span-2">
            <NativeSelect {...field('fuel')}>
              {optionsOf(fuelLabels).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Marca" htmlFor="brand" error={errors.brand?.message} required className="sm:col-span-3">
            <Input {...field('brand')} />
          </FormField>
          <FormField label="Modelo" htmlFor="model" error={errors.model?.message} required className="sm:col-span-3">
            <Input {...field('model')} />
          </FormField>
          <FormField
            label="Ano fabricação"
            htmlFor="manufactureYear"
            error={errors.manufactureYear?.message}
            required
            className="sm:col-span-2"
          >
            <Input type="number" inputMode="numeric" {...field('manufactureYear')} />
          </FormField>
          <FormField label="Ano modelo" htmlFor="modelYear" error={errors.modelYear?.message} required className="sm:col-span-2">
            <Input type="number" inputMode="numeric" {...field('modelYear')} />
          </FormField>
          <FormField label="Cor" htmlFor="color" error={errors.color?.message} className="sm:col-span-2">
            <Input {...field('color')} />
          </FormField>
          <FormField
            label="Quilometragem atual"
            htmlFor="currentMileage"
            error={errors.currentMileage?.message}
            required
            className="sm:col-span-2"
          >
            <Input type="number" inputMode="numeric" min={0} {...field('currentMileage')} />
          </FormField>
          <FormField label="Chassi" htmlFor="vin" error={errors.vin?.message} className="sm:col-span-4">
            <Input className="font-mono uppercase" maxLength={17} {...field('vin')} />
          </FormField>
          <FormField label="Observações" htmlFor="notes" error={errors.notes?.message} className="sm:col-span-6">
            <Textarea rows={2} {...field('notes')} />
          </FormField>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="vehicle-form" disabled={mutation.isPending}>
            {mutation.isPending ? 'Salvando…' : 'Salvar veículo'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
