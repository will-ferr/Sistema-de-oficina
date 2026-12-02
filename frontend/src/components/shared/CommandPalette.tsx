import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Car, ClipboardList, CornerDownLeft, Plus, Search, User, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useAuth } from '@/contexts/AuthContext'
import { useDebouncedValue } from '@/hooks/useListState'
import { visibleNavigation } from '@/layouts/navigation'
import { cn } from '@/lib/utils'
import { formatOrderNumber, statusLabels } from '@/pages/work-orders/WorkOrderStatusBadge'
import { customersService, vehiclesService } from '@/services/registry'
import { workOrdersService } from '@/services/workOrders'
import { formatPlate } from '@/utils/format'
import { Permissions } from '@/utils/permissions'

interface Entry {
  id: string
  group: string
  label: string
  detail?: string
  icon: LucideIcon
  to: string
}

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Opens with Ctrl+K / ⌘K (or the search button): pages, quick actions and records in one place. */
export function useCommandPalette() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((current) => !current)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return { open, setOpen }
}

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal={false}>
      <DialogContent showCloseButton={false} className="top-[12svh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">Buscar no sistema</DialogTitle>
        {open && <PaletteBody onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function PaletteBody({ onClose }: { onClose: () => void }) {
  const { can } = useAuth()
  const navigate = useNavigate()
  const [term, setTerm] = useState('')
  const [selected, setActive] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)
  const debounced = useDebouncedValue(term.trim(), 250)
  const searching = debounced.length >= 2

  const orders = useQuery({
    queryKey: ['palette', 'orders', debounced],
    queryFn: () => workOrdersService.list({ search: debounced, pageSize: 5 }),
    enabled: searching && can(Permissions.workOrdersView),
  })
  const vehicles = useQuery({
    queryKey: ['palette', 'vehicles', debounced],
    queryFn: () => vehiclesService.list({ search: debounced, pageSize: 5 }),
    enabled: searching && can(Permissions.vehiclesView),
  })
  const customers = useQuery({
    queryKey: ['palette', 'customers', debounced],
    queryFn: () => customersService.list({ search: debounced, pageSize: 5 }),
    enabled: searching && can(Permissions.customersView),
  })

  const entries = useMemo<Entry[]>(() => {
    const query = normalize(term.trim())
    const actions: Entry[] = [
      ...(can(Permissions.workOrdersManage) ? [{ id: 'new-order', group: 'Ações', label: 'Nova ordem de serviço', icon: Plus, to: '/ordens-servico/nova' }] : []),
      ...(can(Permissions.customersManage) ? [{ id: 'new-customer', group: 'Ações', label: 'Novo cliente', icon: Plus, to: '/clientes/novo' }] : []),
    ]
    const pages: Entry[] = visibleNavigation(can).flatMap((g) =>
      g.items.map((i) => ({ id: `page-${i.to}`, group: 'Páginas', label: i.label, detail: g.label, icon: i.icon, to: i.to })),
    )
    const local = [...actions, ...pages].filter((e) => !query || normalize(e.label).includes(query))

    const found: Entry[] = searching
      ? [
          ...(orders.data?.items ?? []).map((o) => ({
            id: `wo-${o.id}`, group: 'Ordens de serviço', label: `${formatOrderNumber(o.number)} · ${formatPlate(o.vehiclePlate)}`,
            detail: `${o.customerName} · ${statusLabels[o.status]}`, icon: ClipboardList, to: `/ordens-servico/${o.id}`,
          })),
          ...(vehicles.data?.items ?? []).map((v) => ({
            id: `v-${v.id}`, group: 'Veículos', label: `${formatPlate(v.plate)} · ${v.brand} ${v.model}`, detail: v.customerName, icon: Car, to: `/veiculos/${v.id}`,
          })),
          ...(customers.data?.items ?? []).map((c) => ({
            id: `c-${c.id}`, group: 'Clientes', label: c.name, detail: c.documentMasked, icon: User, to: `/clientes/${c.id}`,
          })),
        ]
      : []
    return [...found, ...local]
  }, [term, searching, orders.data, vehicles.data, customers.data, can])

  // Results change while typing: keep the highlight inside the list.
  const active = Math.max(0, Math.min(selected, entries.length - 1))
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [active])

  const go = (entry: Entry | undefined) => {
    if (!entry) return
    onClose()
    navigate(entry.to)
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive(Math.min(active + 1, entries.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive(Math.max(active - 1, 0))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      go(entries[active])
    }
  }

  const loading = searching && (orders.isFetching || vehicles.isFetching || customers.isFetching)
  let lastGroup = ''

  return (
    <div onKeyDown={onKeyDown}>
      <div className="flex items-center gap-2 border-b px-3">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls="palette-results"
          aria-activedescendant={entries[active] ? `palette-${entries[active].id}` : undefined}
          aria-label="Buscar placa, OS, cliente ou página"
          placeholder="Buscar placa, OS, cliente ou página…"
          className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          value={term}
          onChange={(e) => {
            setTerm(e.target.value)
            setActive(0)
          }}
        />
        {loading && <span className="text-xs text-muted-foreground" role="status">Buscando…</span>}
      </div>

      <ul id="palette-results" role="listbox" ref={listRef} className="max-h-[min(60svh,420px)] overflow-y-auto p-1.5">
        {entries.length === 0 && (
          <li className="px-3 py-8 text-center text-sm text-muted-foreground">
            {searching && !loading ? 'Nada encontrado.' : 'Digite ao menos 2 letras para buscar registros.'}
          </li>
        )}
        {entries.map((entry, index) => {
          const header = entry.group !== lastGroup ? entry.group : null
          lastGroup = entry.group
          return (
            <li key={entry.id} role="presentation">
              {header && <p className="px-2.5 pt-2.5 pb-1 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">{header}</p>}
              <div
                id={`palette-${entry.id}`}
                role="option"
                aria-selected={index === active}
                data-index={index}
                onMouseMove={() => setActive(index)}
                onClick={() => go(entry)}
                className={cn('flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-sm', index === active && 'bg-accent text-accent-foreground')}
              >
                <entry.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{entry.label}</span>
                  {entry.detail && <span className="block truncate text-xs text-muted-foreground">{entry.detail}</span>}
                </span>
                {index === active ? <CornerDownLeft className="size-3.5 text-muted-foreground" aria-hidden /> : <ArrowRight className="size-3.5 opacity-0" aria-hidden />}
              </div>
            </li>
          )
        })}
      </ul>

      <p className="border-t px-3 py-2 text-[11px] text-muted-foreground">
        <kbd className="rounded border px-1">↑</kbd> <kbd className="rounded border px-1">↓</kbd> navegar · <kbd className="rounded border px-1">Enter</kbd> abrir ·{' '}
        <kbd className="rounded border px-1">Esc</kbd> fechar
      </p>
    </div>
  )
}
