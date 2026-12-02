import { KeyRound, LogOut, Menu, Monitor, Moon, Search, Sun, Wrench } from 'lucide-react'
import { Suspense, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { ChangePasswordDialog } from '@/components/shared/ChangePasswordDialog'
import { CommandPalette } from '@/components/shared/CommandPalette'
import { useCommandPalette } from '@/hooks/useCommandPalette'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { ShortcutsDialog } from '@/components/shared/ShortcutsDialog'
import { PageSkeleton } from '@/components/shared/PageStates'
import { RouteErrorBoundary } from '@/components/shared/RouteErrorBoundary'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { useAuth } from '@/contexts/useAuth'
import { useIsDark, useTheme, type ThemePreference } from '@/hooks/useTheme'
import { cn } from '@/lib/utils'
import { RoleLabels } from '@/utils/permissions'
import { visibleNavigation } from './navigation'

function Brand() {
  return (
    <div className="flex h-14 items-center gap-2.5 px-4">
      <span className="flex size-8 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
        <Wrench className="size-4" aria-hidden />
      </span>
      <div className="leading-tight">
        <p className="text-sm font-semibold text-sidebar-accent-foreground">Oficina</p>
        <p className="text-[11px] tracking-wide text-sidebar-foreground/60 uppercase">Gestão automotiva</p>
      </div>
    </div>
  )
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { can } = useAuth()
  return (
    <nav aria-label="Navegação principal" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {visibleNavigation(can).map((group) => (
        <div key={group.label}>
          <p className="mb-1.5 px-2 text-[11px] font-medium tracking-wider text-sidebar-foreground/70 uppercase">{group.label}</p>
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors',
                      'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                      isActive
                        ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground shadow-[inset_3px_0_0_var(--sidebar-primary)]'
                        : 'text-sidebar-foreground',
                    )
                  }
                >
                  <item.icon className="size-4 shrink-0" aria-hidden />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function UserMenu() {
  const { user, logout } = useAuth()
  const [changingPassword, setChangingPassword] = useState(false)
  if (!user) return null
  const initials = user.name
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" className="h-9 gap-2 px-2" aria-label="Menu do usuário">
              <span className="flex size-7 items-center justify-center rounded-full bg-sidebar text-xs font-semibold text-sidebar-primary">
                {initials}
              </span>
              <span className="hidden text-sm sm:inline">{user.name}</span>
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              <p className="truncate font-medium text-foreground">{user.name}</p>
              <p className="truncate text-xs font-normal">{user.roles.map((r) => RoleLabels[r] ?? r).join(', ')}</p>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setChangingPassword(true)}>
            <KeyRound aria-hidden /> Alterar senha
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={() => void logout()}>
            <LogOut aria-hidden /> Sair
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChangePasswordDialog open={changingPassword} onOpenChange={setChangingPassword} />
    </>
  )
}

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const palette = useCommandPalette()
  const { can } = useAuth()
  const canOpen = (to: string) => visibleNavigation(can).some((group) => group.items.some((item) => item.to === to))
  const shortcuts = useKeyboardShortcuts(canOpen)

  return (
    <div className="flex min-h-svh bg-background">
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Pular para o conteúdo
      </a>
      <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col bg-sidebar lg:flex">
        <Brand />
        <SidebarNav />
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-64 bg-sidebar p-0 text-sidebar-foreground">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <Brand />
          <SidebarNav onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Abrir menu" onClick={() => setMobileOpen(true)}>
            <Menu />
          </Button>
          <button
            type="button"
            onClick={() => palette.setOpen(true)}
            className="flex h-9 flex-1 items-center gap-2 rounded-lg border bg-muted/40 px-3 text-sm text-muted-foreground transition-colors hover:bg-muted sm:max-w-sm"
          >
            <Search className="size-4" aria-hidden />
            <span className="flex-1 truncate text-left">Buscar placa, OS, cliente…</span>
            <kbd className="hidden rounded border bg-background px-1.5 font-sans text-[11px] sm:inline">Ctrl K</kbd>
          </button>
          <div className="flex-1" />
          <ThemeToggle />
          <UserMenu />
        </header>
        <main id="conteudo" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 p-4 outline-none sm:p-6">
          <RouteErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </RouteErrorBoundary>
        </main>
      </div>
      <CommandPalette open={palette.open} onOpenChange={palette.setOpen} />
      <ShortcutsDialog open={shortcuts.helpOpen} onOpenChange={shortcuts.setHelpOpen} allowed={canOpen} />
    </div>
  )
}

const themes: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Tema claro', icon: Sun },
  { value: 'dark', label: 'Tema escuro', icon: Moon },
  { value: 'system', label: 'Tema do sistema', icon: Monitor },
]

function ThemeToggle() {
  const { preference, setPreference } = useTheme()
  const dark = useIsDark()
  const current = themes.find((t) => t.value === preference)!
  // The button shows the theme in use (sun or moon), even when it follows the system.
  const Icon = dark ? Moon : Sun
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" aria-label={`Alterar tema (atual: ${current.label.toLowerCase()})`} title="Alterar tema" />
        }
      >
        <Icon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuRadioGroup value={preference} onValueChange={(value) => setPreference(value as ThemePreference)}>
          {themes.map((t) => (
            <DropdownMenuRadioItem key={t.value} value={t.value}>
              <t.icon aria-hidden /> {t.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
