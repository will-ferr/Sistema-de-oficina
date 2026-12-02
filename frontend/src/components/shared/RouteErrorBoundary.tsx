import { AlertTriangle, RotateCw } from 'lucide-react'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'

interface Props {
  children: ReactNode
  /** Changing this value clears the error (the layout passes the current path, so navigating away recovers). */
  resetKey?: string
}

interface State {
  error: Error | null
  resetKey?: string
}

/**
 * Keeps a crash in one page from blanking the whole application. A failed lazy chunk usually means a new
 * version was deployed while the tab was open, so the message asks for a reload instead of blaming the user.
 */
export class RouteErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erro ao exibir a página', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    const newVersion = /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(error.message)
    return (
      <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-lg border border-dashed p-8 text-center">
        <AlertTriangle className="size-8 text-destructive" aria-hidden />
        <p className="font-medium">{newVersion ? 'O sistema foi atualizado' : 'Não foi possível exibir esta página'}</p>
        <p className="text-sm text-muted-foreground">
          {newVersion
            ? 'Recarregue a página para usar a versão mais recente.'
            : 'Ocorreu um erro inesperado. Recarregue a página; se continuar, avise o suporte informando o que estava fazendo.'}
        </p>
        <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
          <RotateCw aria-hidden /> Recarregar
        </Button>
      </div>
    )
  }
}
