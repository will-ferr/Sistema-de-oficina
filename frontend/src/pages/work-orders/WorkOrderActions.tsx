import { EllipsisVertical } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

export interface OrderAction {
  key: string
  label: string
  icon: ReactNode
  /** What the action does, or the external link it opens (WhatsApp). */
  run?: () => void
  href?: string
  /** The step's main action: filled button, and the one kept in the phone bar. */
  primary?: boolean
  destructive?: boolean
  disabled?: boolean
}

function ActionButton({ action, className }: { action: OrderAction; className?: string }) {
  const variant = action.primary ? 'default' : 'outline'
  if (action.href)
    return (
      <Button variant={variant} className={className} render={<a href={action.href} target="_blank" rel="noopener noreferrer" />}>
        {action.icon} {action.label}
      </Button>
    )
  return (
    <Button variant={variant} className={className} disabled={action.disabled} onClick={action.run}>
      {action.icon} {action.label}
    </Button>
  )
}

/** Desktop: every action as a button next to the title. */
export function OrderActionButtons({ actions }: { actions: OrderAction[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((action) => (
        <ActionButton key={action.key} action={action} />
      ))}
    </div>
  )
}

/**
 * Phone: the step's main action stays within thumb reach at the bottom of the screen;
 * the others go to a menu instead of piling up above the content.
 */
export function OrderActionBar({ actions }: { actions: OrderAction[] }) {
  if (actions.length === 0) return null
  const main = actions.find((a) => a.primary)
  const others = actions.filter((a) => a !== main)

  return (
    <>
      {/* Keeps the end of the page visible above the bar. */}
      <div className="h-20" aria-hidden />
      <div
        role="toolbar"
        aria-label="Ações da ordem de serviço"
        className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur"
      >
        {main && <ActionButton action={main} className="h-11 flex-1 text-base" />}
        {others.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                main ? (
                  <Button variant="outline" size="icon" className="size-11" aria-label="Mais ações">
                    <EllipsisVertical />
                  </Button>
                ) : (
                  <Button variant="outline" className="h-11 flex-1 text-base">
                    <EllipsisVertical aria-hidden /> Ações
                  </Button>
                )
              }
            />
            <DropdownMenuContent align="end" side="top" className="w-60">
              {others.map((action) => (
                <DropdownMenuItem
                  key={action.key}
                  variant={action.destructive ? 'destructive' : 'default'}
                  disabled={action.disabled}
                  className="py-2"
                  onClick={action.run}
                  render={action.href ? <a href={action.href} target="_blank" rel="noopener noreferrer" /> : undefined}
                >
                  {action.icon} {action.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </>
  )
}
