import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'
import { Route, Routes } from 'react-router'
import { EmptyState, PageSkeleton } from '@/components/shared/PageStates'
import { RouteErrorBoundary } from '@/components/shared/RouteErrorBoundary'
import { AppLayout } from '@/layouts/AppLayout'
import { Permissions } from '@/utils/permissions'
import { HomeRedirect, RedirectIfAuthenticated, RequireAuth, RequirePermission } from './guards'

/**
 * Each page is its own chunk: the login screen does not download the whole system, and heavy
 * libraries (charts) are only loaded by the pages that use them.
 */
function page<T extends Record<string, unknown>>(loader: () => Promise<T>, name: keyof T) {
  return lazy(async () => ({ default: (await loader())[name] as ComponentType }))
}

const LoginPage = page(() => import('@/pages/LoginPage'), 'LoginPage')
const PublicQuotePage = page(() => import('@/pages/PublicQuotePage'), 'PublicQuotePage')
const DashboardPage = page(() => import('@/pages/dashboard/DashboardPage'), 'DashboardPage')
const AgendaPage = page(() => import('@/pages/agenda/AgendaPage'), 'AgendaPage')
const WorkOrdersPage = page(() => import('@/pages/work-orders/WorkOrdersPage'), 'WorkOrdersPage')
const NewWorkOrderPage = page(() => import('@/pages/work-orders/NewWorkOrderPage'), 'NewWorkOrderPage')
const WorkOrderDetailsPage = page(() => import('@/pages/work-orders/WorkOrderDetailsPage'), 'WorkOrderDetailsPage')
const RemindersPage = page(() => import('@/pages/maintenance/RemindersPage'), 'RemindersPage')
const CustomersPage = page(() => import('@/pages/customers/CustomersPage'), 'CustomersPage')
const CustomerFormPage = page(() => import('@/pages/customers/CustomerFormPage'), 'CustomerFormPage')
const CustomerDetailsPage = page(() => import('@/pages/customers/CustomerDetailsPage'), 'CustomerDetailsPage')
const VehiclesPage = page(() => import('@/pages/vehicles/VehiclesPage'), 'VehiclesPage')
const VehicleDetailsPage = page(() => import('@/pages/vehicles/VehicleDetailsPage'), 'VehicleDetailsPage')
const ServicesPage = page(() => import('@/pages/catalog/ServicesPage'), 'ServicesPage')
const EmployeesPage = page(() => import('@/pages/people/EmployeesPage'), 'EmployeesPage')
const SuppliersPage = page(() => import('@/pages/people/SuppliersPage'), 'SuppliersPage')
const StockPage = page(() => import('@/pages/inventory/StockPage'), 'StockPage')
const ProductDetailsPage = page(() => import('@/pages/inventory/ProductDetailsPage'), 'ProductDetailsPage')
const PurchaseOrdersPage = page(() => import('@/pages/purchasing/PurchaseOrdersPage'), 'PurchaseOrdersPage')
const NewPurchaseOrderPage = page(() => import('@/pages/purchasing/NewPurchaseOrderPage'), 'NewPurchaseOrderPage')
const PurchaseOrderDetailsPage = page(() => import('@/pages/purchasing/PurchaseOrderDetailsPage'), 'PurchaseOrderDetailsPage')
const FinancePage = page(() => import('@/pages/finance/FinancePage'), 'FinancePage')
const ReportsPage = page(() => import('@/pages/reports/ReportsPage'), 'ReportsPage')
const UsersPage = page(() => import('@/pages/users/UsersPage'), 'UsersPage')

const guarded = (permission: string, element: ReactNode) => <RequirePermission permission={permission}>{element}</RequirePermission>

/** Pages outside the app layout (login, customer quote) get their own loading and error handling. */
const standalone = (element: ReactNode) => (
  <RouteErrorBoundary>
    <Suspense
      fallback={
        <div className="p-6">
          <PageSkeleton />
        </div>
      }
    >
      {element}
    </Suspense>
  </RouteErrorBoundary>
)

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={standalone(
          <RedirectIfAuthenticated>
            <LoginPage />
          </RedirectIfAuthenticated>,
        )}
      />
      {/* Opened by the customer from the WhatsApp link: no login. */}
      <Route path="/orcamento/:token" element={standalone(<PublicQuotePage />)} />
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<HomeRedirect />} />

        <Route path="painel" element={guarded(Permissions.dashboardView, <DashboardPage />)} />
        <Route path="agenda" element={guarded(Permissions.workOrdersView, <AgendaPage />)} />
        <Route path="ordens-servico" element={guarded(Permissions.workOrdersView, <WorkOrdersPage />)} />
        <Route path="ordens-servico/nova" element={guarded(Permissions.workOrdersManage, <NewWorkOrderPage />)} />
        <Route path="ordens-servico/:id" element={guarded(Permissions.workOrdersView, <WorkOrderDetailsPage />)} />

        <Route path="revisoes" element={guarded(Permissions.vehiclesView, <RemindersPage />)} />

        <Route path="clientes" element={guarded(Permissions.customersView, <CustomersPage />)} />
        <Route path="clientes/novo" element={guarded(Permissions.customersManage, <CustomerFormPage />)} />
        <Route path="clientes/:id" element={guarded(Permissions.customersView, <CustomerDetailsPage />)} />
        <Route path="clientes/:id/editar" element={guarded(Permissions.customersManage, <CustomerFormPage />)} />

        <Route path="veiculos" element={guarded(Permissions.vehiclesView, <VehiclesPage />)} />
        <Route path="veiculos/:id" element={guarded(Permissions.vehiclesView, <VehicleDetailsPage />)} />

        <Route path="servicos" element={guarded(Permissions.catalogView, <ServicesPage />)} />
        <Route path="funcionarios" element={guarded(Permissions.employeesView, <EmployeesPage />)} />
        <Route path="fornecedores" element={guarded(Permissions.suppliersView, <SuppliersPage />)} />
        <Route path="estoque" element={guarded(Permissions.stockView, <StockPage />)} />
        <Route path="estoque/:id" element={guarded(Permissions.stockView, <ProductDetailsPage />)} />
        <Route path="compras" element={guarded(Permissions.stockView, <PurchaseOrdersPage />)} />
        <Route path="compras/novo" element={guarded(Permissions.stockManage, <NewPurchaseOrderPage />)} />
        <Route path="compras/:id" element={guarded(Permissions.stockView, <PurchaseOrderDetailsPage />)} />
        <Route path="financeiro" element={guarded(Permissions.financeView, <FinancePage />)} />
        <Route path="relatorios" element={guarded(Permissions.reportsView, <ReportsPage />)} />
        <Route path="usuarios" element={guarded(Permissions.usersManage, <UsersPage />)} />

        <Route path="*" element={<EmptyState title="Página não encontrada" description="O endereço acessado não existe." />} />
      </Route>
    </Routes>
  )
}
