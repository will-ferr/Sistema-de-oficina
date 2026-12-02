import { zodResolver } from '@hookform/resolvers/zod'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { FormField, FormSection } from '@/components/shared/FormField'
import { NativeSelect } from '@/components/shared/NativeSelect'
import { ErrorState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { customersService } from '@/services/registry'
import type { CustomerDetails, CustomerInput } from '@/types/registry'
import { formatCep, formatDocument, formatPhone } from '@/utils/format'
import { handleFormError } from '@/utils/form'
import { optionsOf, personTypeLabels } from '@/utils/labels'
import { isValidCnpj, isValidCpf, onlyDigits, optionalEmailSchema } from '@/utils/validation'
import { maskCep, maskDocument, maskPhone, withMask } from '@/utils/masks'

const UFS = 'AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' ')

const phone = (required: boolean) =>
  z.string().refine((v) => (!required && v.trim() === '') || [10, 11].includes(onlyDigits(v).length), {
    message: required ? 'Informe DDD + número.' : 'Telefone inválido. Informe DDD + número.',
  })

const schema = z
  .object({
    type: z.enum(['Individual', 'Company']),
    name: z.string().trim().min(1, 'Informe o nome.').max(150),
    tradeName: z.string().max(150),
    document: z.string().min(1, 'Informe o CPF/CNPJ.'),
    phone: phone(true),
    whatsApp: phone(false),
    email: optionalEmailSchema,
    street: z.string().max(150),
    number: z.string().max(20),
    complement: z.string().max(100),
    district: z.string().max(100),
    city: z.string().max(100),
    state: z.string(),
    zipCode: z.string(),
    notes: z.string().max(1000),
  })
  .superRefine((v, ctx) => {
    const valid = v.type === 'Individual' ? isValidCpf(v.document) : isValidCnpj(v.document)
    if (v.document && !valid)
      ctx.addIssue({ code: 'custom', path: ['document'], message: v.type === 'Individual' ? 'CPF inválido.' : 'CNPJ inválido.' })

    // The address is optional, but once started it must be complete.
    const fields = ['street', 'number', 'district', 'city', 'state', 'zipCode'] as const
    if (fields.some((f) => v[f].trim() !== '') || v.complement.trim() !== '') {
      for (const f of fields)
        if (v[f].trim() === '') ctx.addIssue({ code: 'custom', path: [f], message: 'Obrigatório para completar o endereço.' })
      if (v.zipCode && onlyDigits(v.zipCode).length !== 8) ctx.addIssue({ code: 'custom', path: ['zipCode'], message: 'CEP inválido.' })
    }
  })

type FormValues = z.infer<typeof schema>

const empty: FormValues = {
  type: 'Individual',
  name: '',
  tradeName: '',
  document: '',
  phone: '',
  whatsApp: '',
  email: '',
  street: '',
  number: '',
  complement: '',
  district: '',
  city: '',
  state: '',
  zipCode: '',
  notes: '',
}

function toForm(c: CustomerDetails): FormValues {
  return {
    type: c.type,
    name: c.name,
    tradeName: c.tradeName ?? '',
    document: formatDocument(c.document),
    phone: formatPhone(c.phone),
    whatsApp: c.whatsApp ? formatPhone(c.whatsApp) : '',
    email: c.email ?? '',
    street: c.address?.street ?? '',
    number: c.address?.number ?? '',
    complement: c.address?.complement ?? '',
    district: c.address?.district ?? '',
    city: c.address?.city ?? '',
    state: c.address?.state ?? '',
    zipCode: c.address ? formatCep(c.address.zipCode) : '',
    notes: c.notes ?? '',
  }
}

const nullable = (v: string) => (v.trim() === '' ? null : v.trim())

function toInput(v: FormValues): CustomerInput {
  return {
    type: v.type,
    name: v.name,
    tradeName: v.type === 'Company' ? nullable(v.tradeName) : null,
    document: onlyDigits(v.document),
    phone: onlyDigits(v.phone),
    whatsApp: nullable(onlyDigits(v.whatsApp)),
    email: nullable(v.email),
    address: v.street.trim()
      ? {
          street: v.street,
          number: v.number,
          complement: nullable(v.complement),
          district: v.district,
          city: v.city,
          state: v.state,
          zipCode: onlyDigits(v.zipCode),
        }
      : null,
    notes: nullable(v.notes),
  }
}

export function CustomerFormPage() {
  const { id } = useParams()
  const query = useQuery({ queryKey: ['customer', id], queryFn: () => customersService.get(id!), enabled: !!id })

  if (id && query.isPending) return <LoadingRows rows={8} />
  if (id && query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  return <CustomerForm customer={query.data} />
}

function CustomerForm({ customer }: { customer?: CustomerDetails }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: customer ? toForm(customer) : empty })
  const { errors } = form.formState
  const unsaved = useUnsavedChanges(form.formState.isDirty)
  const type = useWatch({ control: form.control, name: 'type' })

  const mutation = useMutation({
    mutationFn: (v: FormValues) => (customer ? customersService.update(customer.id, toInput(v)) : customersService.create(toInput(v))),
    onSuccess: (saved) => {
      toast.success(customer ? 'Cliente atualizado.' : 'Cliente cadastrado.')
      void queryClient.invalidateQueries({ queryKey: ['customers'] })
      queryClient.setQueryData(['customer', saved.id], saved)
      unsaved.allowLeaving()
      navigate(`/clientes/${saved.id}`)
    },
    onError: (error) => handleFormError(error, form.setError),
  })

  const field = (name: keyof FormValues) => ({ id: name, 'aria-invalid': !!errors[name], ...form.register(name) })

  return (
    <>
      <PageHeader title={customer ? 'Editar cliente' : 'Novo cliente'} description={customer?.name} />
      {unsaved.dialog}
      <form className="grid gap-5" onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
        <FormSection title="Identificação">
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Tipo" htmlFor="type" required>
              <NativeSelect {...field('type')}>
                {optionsOf(personTypeLabels).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField
              label={type === 'Individual' ? 'CPF' : 'CNPJ'}
              htmlFor="document"
              error={errors.document?.message}
              required
              className="sm:col-span-2"
            >
              <Input
                inputMode="numeric"
                placeholder={type === 'Individual' ? '000.000.000-00' : '00.000.000/0000-00'}
                {...withMask(field('document'), maskDocument)}
                onBlur={(e) => form.setValue('document', formatDocument(e.target.value))}
              />
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={type === 'Individual' ? 'Nome completo' : 'Razão social'}
              htmlFor="name"
              error={errors.name?.message}
              required
            >
              <Input {...field('name')} />
            </FormField>
            {type === 'Company' && (
              <FormField label="Nome fantasia" htmlFor="tradeName" error={errors.tradeName?.message}>
                <Input {...field('tradeName')} />
              </FormField>
            )}
          </div>
        </FormSection>

        <FormSection title="Contato">
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Telefone" htmlFor="phone" error={errors.phone?.message} required>
              <Input
                inputMode="tel"
                placeholder="(11) 98765-4321"
                {...withMask(field('phone'), maskPhone)}
                onBlur={(e) => form.setValue('phone', formatPhone(e.target.value))}
              />
            </FormField>
            <FormField label="WhatsApp" htmlFor="whatsApp" error={errors.whatsApp?.message}>
              <Input
                inputMode="tel"
                {...withMask(field('whatsApp'), maskPhone)}
                onBlur={(e) => form.setValue('whatsApp', formatPhone(e.target.value))}
              />
            </FormField>
            <FormField label="E-mail" htmlFor="email" error={errors.email?.message}>
              <Input type="email" {...field('email')} />
            </FormField>
          </div>
        </FormSection>

        <FormSection title="Endereço" description="Opcional. Se preenchido, deve estar completo.">
          <div className="grid gap-4 sm:grid-cols-6">
            <FormField label="CEP" htmlFor="zipCode" error={errors.zipCode?.message} className="sm:col-span-2">
              <Input
                inputMode="numeric"
                {...withMask(field('zipCode'), maskCep)}
                onBlur={(e) => form.setValue('zipCode', formatCep(e.target.value))}
              />
            </FormField>
            <FormField label="Rua" htmlFor="street" error={errors.street?.message} className="sm:col-span-4">
              <Input {...field('street')} />
            </FormField>
            <FormField label="Número" htmlFor="number" error={errors.number?.message} className="sm:col-span-2">
              <Input {...field('number')} />
            </FormField>
            <FormField label="Complemento" htmlFor="complement" error={errors.complement?.message} className="sm:col-span-4">
              <Input {...field('complement')} />
            </FormField>
            <FormField label="Bairro" htmlFor="district" error={errors.district?.message} className="sm:col-span-2">
              <Input {...field('district')} />
            </FormField>
            <FormField label="Cidade" htmlFor="city" error={errors.city?.message} className="sm:col-span-3">
              <Input {...field('city')} />
            </FormField>
            <FormField label="UF" htmlFor="state" error={errors.state?.message}>
              <NativeSelect {...field('state')}>
                <option value="">—</option>
                {UFS.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
        </FormSection>

        <FormSection title="Observações">
          <FormField label="Observações" htmlFor="notes" error={errors.notes?.message}>
            <Textarea rows={3} {...field('notes')} />
          </FormField>
        </FormSection>

        <div className="flex justify-end gap-2">
          <Button variant="outline" render={<Link to={customer ? `/clientes/${customer.id}` : '/clientes'} />}>
            Cancelar
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Salvando…' : 'Salvar cliente'}
          </Button>
        </div>
      </form>
    </>
  )
}
