import { PageHeader } from '@/components/shared/PageStates'
import { RemindersTable } from './RemindersTable'

export function RemindersPage() {
  return (
    <>
      <PageHeader
        title="Revisões"
        description="Veículos com manutenção preventiva vencida ou nos próximos 30 dias / 1.000 km. Ajuste os intervalos no catálogo de serviços."
      />
      <RemindersTable />
    </>
  )
}
