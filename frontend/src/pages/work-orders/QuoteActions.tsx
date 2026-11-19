import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Copy, FileDown, Send } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useWorkshop, WhatsAppButton } from '@/components/shared/WhatsAppButton'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { quotesService } from '@/services/quotes'
import type { WorkOrderDetails } from '@/types/workOrders'
import { formatCurrency, formatDateTime } from '@/utils/format'
import { notifyError } from '@/utils/form'
import { messages } from '@/utils/whatsapp'
import { formatOrderNumber } from './WorkOrderStatusBadge'

export function QuotePdfButton({ order }: { order: WorkOrderDetails }) {
  const download = useMutation({ mutationFn: () => quotesService.downloadPdf(order.id, order.number), onError: notifyError })
  return (
    <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
      <FileDown aria-hidden /> Orçamento (PDF)
    </Button>
  )
}

/** Generates the personal approval link and hands it to WhatsApp. */
export function SendQuoteDialog({ order, onClose }: { order: WorkOrderDetails; onClose: () => void }) {
  const queryClient = useQueryClient()
  const workshop = useWorkshop()
  const [url, setUrl] = useState<string | null>(null)

  const issue = useMutation({
    mutationFn: () => quotesService.issueLink(order.id),
    onSuccess: (link) => {
      setUrl(`${window.location.origin}${link.path}`)
      void queryClient.invalidateQueries({ queryKey: ['work-order', order.id] })
    },
    onError: notifyError,
  })

  const copy = async () => {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Link copiado.')
    } catch {
      toast.error('Não foi possível copiar. Selecione o link e copie manualmente.')
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Enviar orçamento para aprovação</DialogTitle>
          <DialogDescription>
            O cliente abre o link no celular, vê o orçamento de {formatCurrency(order.total)} e aprova ou recusa. O link vale por 7 dias e
            deixa de aceitar aprovação se o orçamento for alterado.
          </DialogDescription>
        </DialogHeader>

        {!url ? (
          <p className="text-sm text-muted-foreground">
            {order.quoteExpiresAt
              ? `Já existe um link válido até ${formatDateTime(order.quoteExpiresAt)}. Gerar outro invalida o anterior.`
              : 'Gere o link e envie pelo WhatsApp ou copie para outro canal.'}
          </p>
        ) : (
          <div className="grid gap-3">
            <div className="flex gap-2">
              <Input readOnly value={url} aria-label="Link do orçamento" onFocus={(e) => e.target.select()} />
              <Button variant="outline" size="icon" aria-label="Copiar link" onClick={() => void copy()}><Copy /></Button>
            </div>
            <WhatsAppButton
              variant="default"
              phone={order.customerWhatsApp ?? order.customerPhone}
              label="Enviar pelo WhatsApp"
              message={messages.quoteLink({
                workshop: workshop.name, customer: order.customerName, brand: order.vehicleBrand, model: order.vehicleModel,
                order: formatOrderNumber(order.number), total: order.total, url,
              })}
            />
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          {!url && (
            <Button disabled={issue.isPending} onClick={() => issue.mutate()}>
              <Send aria-hidden /> {issue.isPending ? 'Gerando…' : 'Gerar link'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
