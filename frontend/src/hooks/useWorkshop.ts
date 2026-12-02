import { useQuery } from '@tanstack/react-query'
import { api } from '@/services/api'

interface Workshop {
  name: string
  document: string | null
  phone: string | null
  address: string | null
}

/** Workshop identification, used to sign the customer messages. */
export function useWorkshop() {
  const query = useQuery({
    queryKey: ['workshop'],
    queryFn: () => api.get<Workshop>('/api/workshop').then((r) => r.data),
    staleTime: Infinity,
  })
  return query.data ?? { name: 'oficina', document: null, phone: null, address: null }
}
