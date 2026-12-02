import { useEffect, useRef } from 'react'
import { useBlocker } from 'react-router'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'

/**
 * Protects a form page: leaving it with unsaved changes (menu, link, back button) asks for
 * confirmation, and closing or reloading the tab triggers the browser's own warning.
 * Call `allowLeaving()` right before navigating away after a successful save.
 */
export function useUnsavedChanges(dirty: boolean) {
  const dirtyRef = useRef(dirty)
  const leavingRef = useRef(false)
  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirtyRef.current && !leavingRef.current && currentLocation.pathname !== nextLocation.pathname,
  )

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  const dialog = (
    <ConfirmDialog
      open={blocker.state === 'blocked'}
      onOpenChange={(open) => !open && blocker.state === 'blocked' && blocker.reset()}
      title="Descartar alterações?"
      description="O que foi preenchido nesta página ainda não foi salvo e será perdido."
      confirmLabel="Descartar e sair"
      destructive
      onConfirm={() => blocker.state === 'blocked' && blocker.proceed()}
    />
  )

  return {
    dialog,
    allowLeaving: () => {
      leavingRef.current = true
    },
  }
}
