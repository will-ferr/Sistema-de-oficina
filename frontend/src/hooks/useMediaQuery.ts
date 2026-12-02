import { useSyncExternalStore } from 'react'

/** Live result of a CSS media query (re-renders when it changes). */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/** Phone-sized screens (below Tailwind's `sm` breakpoint), where wide tables become card lists. */
export const useIsPhone = () => useMediaQuery('(max-width: 639px)')
