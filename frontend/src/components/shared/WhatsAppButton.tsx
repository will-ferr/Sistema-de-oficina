import { MessageCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { whatsAppUrl } from '@/utils/whatsapp'

/** Opens WhatsApp with the message ready to send. Hidden when there is no phone to send to. */
export function WhatsAppButton({
  phone,
  message,
  label,
  size = 'default',
  variant = 'outline',
  iconOnly = false,
}: {
  phone: string | null | undefined
  message: string
  label: string
  size?: 'default' | 'sm'
  variant?: 'outline' | 'default'
  /** Compact version (phone cards): only the icon, with the label for screen readers. */
  iconOnly?: boolean
}) {
  if (!phone) return null
  return (
    <Button
      variant={variant}
      size={iconOnly ? 'icon-sm' : size}
      aria-label={iconOnly ? label : undefined}
      render={<a href={whatsAppUrl(phone, message)} target="_blank" rel="noopener noreferrer" />}
    >
      <MessageCircle aria-hidden /> {!iconOnly && label}
    </Button>
  )
}
