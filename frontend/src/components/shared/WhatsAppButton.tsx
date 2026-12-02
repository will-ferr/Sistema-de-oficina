import { useQuery } from '@tanstack/react-query'
import { MessageCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api } from '@/services/api'
import { whatsAppUrl } from '@/utils/whatsapp'

interface Workshop {
  name: string
  document: string | null
  phone: string | null
  address: string | null
}

/** Workshop identification, used to sign the customer messages. */
export function useWorkshop() {
  const query = useQuery({
    queryKey: ['workshop'],
    queryFn: () => api.get<Workshop>('/api/workshop').then((r) => r.data),
    staleTime: Infinity,
  })
  return query.data ?? { name: 'oficina', document: null, phone: null, address: null }
}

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
