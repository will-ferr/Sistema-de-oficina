import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Clock, FileDown, Wrench, XCircle } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { toApiError } from '@/services/api'
import { quotesService, type PublicQuote, type QuoteState } from '@/services/quotes'
import { formatCurrency, formatDateTime, formatNumber, formatPhone, formatPlate } from '@/utils/format'

const stateMessages: Record<Exclude<QuoteState, 'Pending'>, { title: string; text: string; tone: 'ok' | 'info' | 'warn' }> = {
  Approved: { title: 'Orçamento aprovado', text: 'Obrigado! A oficina já foi avisada e vai dar andamento ao serviço.', tone: 'ok' },
  Rejected: { title: 'Orçamento recusado', text: 'Sua resposta foi registrada. Se mudar de ideia, fale com a oficina.', tone: 'info' },
  Expired: { title: 'Link expirado', text: 'O prazo para responder terminou. Peça um novo orçamento à oficina.', tone: 'warn' },
  Changed: {
    title: 'Orçamento atualizado',
    text: 'A oficina alterou este orçamento depois do envio. Peça o link atualizado.',
    tone: 'warn',
  },
  Unavailable: { title: 'Orçamento indisponível', text: 'Esta ordem de serviço foi encerrada. Fale com a oficina.', tone: 'warn' },
}

/** Page the customer opens from WhatsApp. No login and no app layout; works on any phone. */
export function PublicQuotePage() {
  const { token = '' } = useParams()
  const query = useQuery({ queryKey: ['public-quote', token], queryFn: () => quotesService.get(token), retry: false })

  return (
    <div className="min-h-svh bg-background px-4 py-8">
      <div className="mx-auto w-full max-w-xl">
        {query.isPending && (
          <p role="status" className="text-center text-muted-foreground">
            Carregando orçamento…
          </p>
        )}
        {query.isError && (
          <div role="alert" className="rounded-lg border bg-card p-6 text-center">
            <p className="font-medium">Orçamento não encontrado</p>
            <p className="mt-1 text-sm text-muted-foreground">O link pode ter sido substituído por um mais recente. Fale com a oficina.</p>
          </div>
        )}
        {query.data && <QuoteView token={token} quote={query.data} />}
      </div>
    </div>
  )
}

function QuoteView({ token, quote }: { token: string; quote: PublicQuote }) {
  const queryClient = useQueryClient()
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const update = (q: PublicQuote) => queryClient.setQueryData(['public-quote', token], q)
  const fail = (e: unknown) => {
    setError(toApiError(e).message)
    void queryClient.invalidateQueries({ queryKey: ['public-quote', token] })
  }
  const approve = useMutation({ mutationFn: () => quotesService.approve(token), onSuccess: update, onError: fail })
  const reject = useMutation({ mutationFn: () => quotesService.reject(token, reason), onSuccess: update, onError: fail })
  const busy = approve.isPending || reject.isPending

  return (
    <>
      <header className="mb-6 flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-md bg-sidebar text-sidebar-primary">
          <Wrench className="size-5" aria-hidden />
        </span>
        <div>
          <p className="font-semibold">{quote.workshopName}</p>
          {quote.workshopPhone && <p className="text-sm text-muted-foreground">{formatPhone(quote.workshopPhone)}</p>}
        </div>
      </header>

      <h1 className="text-2xl font-semibold tracking-tight">Olá, {quote.customerFirstName}!</h1>
      <p className="mt-1 text-muted-foreground">
        Este é o orçamento do seu {quote.vehicle} (placa {formatPlate(quote.plate)}), ordem de serviço OS-
        {String(quote.number).padStart(6, '0')}.
      </p>

      <section className="mt-6 rounded-lg border bg-card p-4 text-sm">
        <p>
          <span className="text-muted-foreground">Problema relatado:</span> {quote.reportedProblem}
        </p>
        {quote.diagnosis && (
          <p className="mt-2">
            <span className="text-muted-foreground">Diagnóstico:</span> {quote.diagnosis}
          </p>
        )}
      </section>

      <section className="mt-4 rounded-lg border bg-card">
        <ul className="divide-y">
          {quote.items.map((item, index) => (
            <li key={index} className="flex items-start justify-between gap-3 p-4 text-sm">
              <div>
                <p className="font-medium">{item.description}</p>
                <p className="text-muted-foreground">
                  {formatNumber(item.quantity)} × {formatCurrency(item.unitPrice)}
                </p>
              </div>
              <p className="font-medium tabular-nums">{formatCurrency(item.total)}</p>
            </li>
          ))}
        </ul>
        <div className="space-y-1 border-t p-4 text-sm">
          {quote.discount > 0 && (
            <>
              <p className="flex justify-between">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(quote.subtotal)}</span>
              </p>
              <p className="flex justify-between">
                <span>Desconto</span>
                <span className="tabular-nums">−{formatCurrency(quote.discount)}</span>
              </p>
            </>
          )}
          <p className="flex justify-between text-base font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{formatCurrency(quote.total)}</span>
          </p>
        </div>
      </section>

      <a
        href={quotesService.publicPdfUrl(token)}
        className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
      >
        <FileDown className="size-4" aria-hidden /> Baixar orçamento em PDF
      </a>

      {error && (
        <p role="alert" className="mt-4 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {quote.state === 'Pending' ? (
        <section className="mt-6 grid gap-3">
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock className="size-4" aria-hidden /> Responda até {formatDateTime(quote.expiresAt)}.
          </p>
          {!rejecting ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <Button size="lg" disabled={busy} onClick={() => approve.mutate()}>
                <CheckCircle2 aria-hidden /> {approve.isPending ? 'Enviando…' : 'Aprovar orçamento'}
              </Button>
              <Button size="lg" variant="outline" disabled={busy} onClick={() => setRejecting(true)}>
                <XCircle aria-hidden /> Recusar
              </Button>
            </div>
          ) : (
            <div className="grid gap-2">
              <label htmlFor="rejectReason" className="text-sm font-medium">
                Conte o motivo para a oficina
              </label>
              <Textarea id="rejectReason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
              <div className="grid gap-2 sm:grid-cols-2">
                <Button variant="outline" disabled={busy} onClick={() => setRejecting(false)}>
                  Voltar
                </Button>
                <Button variant="destructive" disabled={!reason.trim() || busy} onClick={() => reject.mutate()}>
                  Confirmar recusa
                </Button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <StateNotice state={quote.state} />
      )}
    </>
  )
}

function StateNotice({ state }: { state: Exclude<QuoteState, 'Pending'> }) {
  const notice = stateMessages[state]
  const style =
    notice.tone === 'ok'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-100'
      : notice.tone === 'warn'
        ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100'
        : 'border-border bg-muted text-foreground'
  return (
    <div role="status" className={`mt-6 rounded-lg border p-4 ${style}`}>
      <p className="font-semibold">{notice.title}</p>
      <p className="mt-1 text-sm">{notice.text}</p>
    </div>
  )
}
