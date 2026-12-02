import { forwardRef, type ComponentProps } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/**
 * Amount in reais: "R$" inside the field, numeric keyboard with decimal separator on phones,
 * cents step and no negative values. Works with react-hook-form register() like a plain input.
 */
export const MoneyInput = forwardRef<HTMLInputElement, Omit<ComponentProps<typeof Input>, 'type'>>(({ className, ...props }, ref) => (
  <div className="relative">
    <span aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">
      R$
    </span>
    <Input ref={ref} type="number" step="0.01" min={0} inputMode="decimal" className={cn('pl-8 tabular-nums', className)} {...props} />
  </div>
))
MoneyInput.displayName = 'MoneyInput'
