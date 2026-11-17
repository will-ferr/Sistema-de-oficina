/** Mirrors Oficina.Application.Auth.Permissions. The backend is the authority; the UI only hides what the user cannot do. */
export const Permissions = {
  dashboardView: 'dashboard.view',
  usersManage: 'users.manage',
  customersView: 'customers.view',
  customersManage: 'customers.manage',
  vehiclesView: 'vehicles.view',
  vehiclesManage: 'vehicles.manage',
  employeesView: 'employees.view',
  employeesManage: 'employees.manage',
  suppliersView: 'suppliers.view',
  suppliersManage: 'suppliers.manage',
  catalogView: 'catalog.view',
  catalogManage: 'catalog.manage',
  stockView: 'stock.view',
  stockManage: 'stock.manage',
  stockAdjust: 'stock.adjust',
  workOrdersView: 'workorders.view',
  workOrdersManage: 'workorders.manage',
  workOrdersExecute: 'workorders.execute',
  workOrdersApprove: 'workorders.approve',
  workOrdersCancel: 'workorders.cancel',
  workOrdersReopen: 'workorders.reopen',
  financeView: 'finance.view',
  financeManage: 'finance.manage',
  reportsView: 'reports.view',
} as const

export type Permission = (typeof Permissions)[keyof typeof Permissions]

export const RoleLabels: Record<string, string> = {
  Admin: 'Administrador',
  Manager: 'Gerente',
  Attendant: 'Atendente',
  Mechanic: 'Mecânico',
  Financial: 'Financeiro',
}
