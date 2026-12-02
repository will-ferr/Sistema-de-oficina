import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

/** "G" then a letter: go to a page. Only pages the user can open are reachable (the route guards still apply). */
export const goShortcuts: { key: string; to: string; label: string }[] = [
  { key: 'p', to: '/painel', label: 'Painel' },
  { key: 'a', to: '/agenda', label: 'Agenda' },
  { key: 'o', to: '/ordens-servico', label: 'Ordens de serviço' },
  { key: 'c', to: '/clientes', label: 'Clientes' },
  { key: 'v', to: '/veiculos', label: 'Veículos' },
  { key: 'e', to: '/estoque', label: 'Estoque' },
  { key: 'f', to: '/financeiro', label: 'Financeiro' },
]

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

/** First element that declares the shortcut with aria-keyshortcuts, skipping hidden ones (inactive tabs). */
function shortcutTarget(key: string) {
  return [...document.querySelectorAll<HTMLElement>(`[aria-keyshortcuts="${key}"]`)].find((el) => !el.closest('[hidden]'))
}

/**
 * Single-key shortcuts for people who use the system all day. They never fire while typing,
 * with a modifier pressed or with a dialog open, so they cannot hijack normal input.
 */
export function useKeyboardShortcuts(allowed: (to: string) => boolean) {
  const navigate = useNavigate()
  const [helpOpen, setHelpOpen] = useState(false)
  const pendingGo = useRef<number | undefined>(undefined)
  const allowedRef = useRef(allowed)
  useEffect(() => {
    allowedRef.current = allowed
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || typing(event.target)) return
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return
      const key = event.key.toLowerCase()

      if (pendingGo.current !== undefined) {
        window.clearTimeout(pendingGo.current)
        pendingGo.current = undefined
        const target = goShortcuts.find((s) => s.key === key)
        if (target && allowedRef.current(target.to)) {
          event.preventDefault()
          navigate(target.to)
        }
        return
      }

      if (key === 'g') {
        pendingGo.current = window.setTimeout(() => (pendingGo.current = undefined), 1500)
      } else if (event.key === '?') {
        event.preventDefault()
        setHelpOpen(true)
      } else if (key === 'n' || key === '/') {
        const target = shortcutTarget(key)
        if (!target) return
        event.preventDefault()
        if (key === '/') target.focus()
        else target.click()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(pendingGo.current)
    }
  }, [navigate])

  return { helpOpen, setHelpOpen }
}
