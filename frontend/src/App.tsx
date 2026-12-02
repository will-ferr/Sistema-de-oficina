import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from '@/contexts/AuthContext'
import { AppRoutes } from '@/routes/AppRoutes'
import { ApiError } from '@/services/api'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Client errors (validation, permission, not found) will not change by retrying.
      retry: (failureCount, error) =>
        failureCount < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
})

function Root() {
  return (
    <AuthProvider>
      <TooltipProvider>
        <AppRoutes />
        <Toaster richColors position="bottom-right" mobileOffset={{ bottom: 88 }} />
      </TooltipProvider>
    </AuthProvider>
  )
}

// A data router (needed for useBlocker, which guards unsaved forms); the routes stay declarative in AppRoutes.
const router = createBrowserRouter([{ path: '*', element: <Root /> }])

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}
