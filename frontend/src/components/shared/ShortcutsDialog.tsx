import type { ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { goShortcuts } from '@/hooks/useKeyboardShortcuts'

function Keys({ children }: { children: ReactNode }) {
  return <span className="flex shrink-0 gap-1">{children}</span>
}

function Key({ children }: { children: ReactNode }) {
  return <kbd className="min-w-6 rounded border bg-muted px-1.5 py-0.5 text-center font-mono text-xs">{children}</kbd>
}

function Row({ keys, label }: { keys: ReactNode; label: string }) {
  return (
    <li className="flex items-center justify-between gap-4 py-1.5 text-sm">
      <span>{label}</span>
      {keys}
    </li>
  )
}

export function ShortcutsDialog({
  open,
  onOpenChange,
  allowed,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  allowed: (to: string) => boolean
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal={false}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Atalhos de teclado</DialogTitle>
          <DialogDescription>Funcionam fora dos campos de texto.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <section>
            <h3 className="mb-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">Geral</h3>
            <ul className="divide-y">
              <Row
                label="Buscar placa, OS, cliente ou página"
                keys={
                  <Keys>
                    <Key>Ctrl</Key>
                    <Key>K</Key>
                  </Keys>
                }
              />
              <Row
                label="Novo registro da página (Nova OS, Novo cliente…)"
                keys={
                  <Keys>
                    <Key>N</Key>
                  </Keys>
                }
              />
              <Row
                label="Ir para a busca da lista"
                keys={
                  <Keys>
                    <Key>/</Key>
                  </Keys>
                }
              />
              <Row
                label="Mostrar esta lista"
                keys={
                  <Keys>
                    <Key>?</Key>
                  </Keys>
                }
              />
            </ul>
          </section>
          <section>
            <h3 className="mb-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">Ir para</h3>
            <ul className="divide-y">
              {goShortcuts
                .filter((s) => allowed(s.to))
                .map((s) => (
                  <Row
                    key={s.key}
                    label={s.label}
                    keys={
                      <Keys>
                        <Key>G</Key>
                        <Key>{s.key.toUpperCase()}</Key>
                      </Keys>
                    }
                  />
                ))}
            </ul>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  )
}
