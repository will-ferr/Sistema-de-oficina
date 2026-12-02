import { onTestFinished, vi } from 'vitest'

/** Makes the phone media query match for the current test (lists render as cards). */
export function asPhone() {
  const original = window.matchMedia
  const spy = vi
    .spyOn(window, 'matchMedia')
    .mockImplementation((query) => ({ ...original(query), matches: query === '(max-width: 639px)' }))
  onTestFinished(() => spy.mockRestore())
}
