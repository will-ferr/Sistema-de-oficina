import {
  BarChart3,
  Boxes,
  CalendarDays,
  CalendarClock,
  Car,
  ShoppingCart,
  ClipboardList,
  HardHat,
  LayoutDashboard,
  type LucideIcon,
  ShieldCheck,
  Truck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react'
import { Permissions } from '@/utils/permissions'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  permission: string
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const navigation: NavGroup[] = [
  {
    label: 'Operação',
    items: [
      { label: 'Painel', to: '/painel', icon: LayoutDashboard, permission: Permissions.dashboardView },
      { label: 'Agenda', to: '/agenda', icon: CalendarDays, permission: Permissions.workOrdersView },
      { label: 'Ordens de serviço', to: '/ordens-servico', icon: ClipboardList, permission: Permissions.workOrdersView },
      { label: 'Revisões', to: '/revisoes', icon: CalendarClock, permission: Permissions.vehiclesView },
    ],
  },
  {
    label: 'Cadastros',
    items: [
      { label: 'Clientes', to: '/clientes', icon: Users, permission: Permissions.customersView },
      { label: 'Veículos', to: '/veiculos', icon: Car, permission: Permissions.vehiclesView },
      { label: 'Serviços', to: '/servicos', icon: Wrench, permission: Permissions.catalogView },
      { label: 'Funcionários', to: '/funcionarios', icon: HardHat, permission: Permissions.employeesView },
      { label: 'Fornecedores', to: '/fornecedores', icon: Truck, permission: Permissions.suppliersView },
    ],
  },
  {
    label: 'Gestão',
    items: [
      { label: 'Estoque', to: '/estoque', icon: Boxes, permission: Permissions.stockView },
      { label: 'Compras', to: '/compras', icon: ShoppingCart, permission: Permissions.stockView },
      { label: 'Financeiro', to: '/financeiro', icon: Wallet, permission: Permissions.financeView },
      { label: 'Relatórios', to: '/relatorios', icon: BarChart3, permission: Permissions.reportsView },
    ],
  },
  {
    label: 'Administração',
    items: [{ label: 'Usuários', to: '/usuarios', icon: ShieldCheck, permission: Permissions.usersManage }],
  },
]

export function visibleNavigation(can: (permission: string) => boolean): NavGroup[] {
  return navigation
    .map((group) => ({ ...group, items: group.items.filter((i) => can(i.permission)) }))
    .filter((group) => group.items.length > 0)
}
