import type { ReactNode } from 'react'
import { Route, Routes } from 'react-router'
import { EmptyState } from '@/components/shared/PageStates'
import { AppLayout } from '@/layouts/AppLayout'
import { AgendaPage } from '@/pages/agenda/AgendaPage'
import { ServicesPage } from '@/pages/catalog/ServicesPage'
import { CustomerDetailsPage } from '@/pages/customers/CustomerDetailsPage'
import { CustomerFormPage } from '@/pages/customers/CustomerFormPage'
import { CustomersPage } from '@/pages/customers/CustomersPage'
import { DashboardPage } from '@/pages/dashboard/DashboardPage'
import { FinancePage } from '@/pages/finance/FinancePage'
import { ProductDetailsPage } from '@/pages/inventory/ProductDetailsPage'
import { StockPage } from '@/pages/inventory/StockPage'
import { LoginPage } from '@/pages/LoginPage'
import { PublicQuotePage } from '@/pages/PublicQuotePage'
import { RemindersPage } from '@/pages/maintenance/RemindersPage'
import { NewPurchaseOrderPage } from '@/pages/purchasing/NewPurchaseOrderPage'
import { PurchaseOrderDetailsPage } from '@/pages/purchasing/PurchaseOrderDetailsPage'
import { PurchaseOrdersPage } from '@/pages/purchasing/PurchaseOrdersPage'
import { EmployeesPage } from '@/pages/people/EmployeesPage'
import { SuppliersPage } from '@/pages/people/SuppliersPage'
import { ReportsPage } from '@/pages/reports/ReportsPage'
import { UsersPage } from '@/pages/users/UsersPage'
import { VehicleDetailsPage } from '@/pages/vehicles/VehicleDetailsPage'
import { VehiclesPage } from '@/pages/vehicles/VehiclesPage'
import { NewWorkOrderPage } from '@/pages/work-orders/NewWorkOrderPage'
import { WorkOrderDetailsPage } from '@/pages/work-orders/WorkOrderDetailsPage'
import { WorkOrdersPage } from '@/pages/work-orders/WorkOrdersPage'
import { Permissions } from '@/utils/permissions'
import { HomeRedirect, RedirectIfAuthenticated, RequireAuth, RequirePermission } from './guards'

const guarded = (permission: string, page: ReactNode) => <RequirePermission permission={permission}>{page}</RequirePermission>

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<RedirectIfAuthenticated><LoginPage /></RedirectIfAuthenticated>} />
      {/* Opened by the customer from the WhatsApp link: no login. */}
      <Route path="/orcamento/:token" element={<PublicQuotePage />} />
      <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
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
