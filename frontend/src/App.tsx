import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SystemStatusPage } from '@/pages/SystemStatusPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false },
  },
})

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SystemStatusPage />
    </QueryClientProvider>
  )
}
