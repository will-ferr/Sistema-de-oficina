import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

export function useDebouncedValue<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(id)
  }, [value, delay])
  return debounced
}

/**
 * State of a paginated, searchable, sortable list, kept in the URL (?busca=...&pagina=2&ordem=-total&status=...):
 * the back button restores the list as it was, a reload keeps it and the link can be shared.
 * Lists that share a page (tabs) pass a `prefix` so their parameters do not collide.
 * Changing the search or a filter goes back to page 1.
 */
export function useListState<F extends Record<string, string>>(defaults: F = {} as F, prefix = '') {
  const [params, setParams] = useSearchParams()
  const key = (name: string) => (prefix ? `${prefix}_${name}` : name)

  const urlSearch = params.get(key('busca')) ?? ''
  const [search, setSearchValue] = useState(urlSearch)
  const debouncedSearch = useDebouncedValue(search)
  const page = Math.max(1, Number(params.get(key('pagina'))) || 1)
  const sort = params.get(key('ordem')) ?? ''
  const filters = Object.fromEntries(Object.entries(defaults).map(([name, fallback]) => [name, params.get(key(name)) ?? fallback])) as F

  /** Values equal to the default are left out of the URL, so a clean list has a clean address. */
  const write = (changes: Record<string, string | number>, replace: boolean) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [name, value] of Object.entries(changes)) {
          const isDefault =
            name === 'pagina' ? Number(value) === 1 : name === 'busca' || name === 'ordem' ? value === '' : value === defaults[name]
          if (isDefault) next.delete(key(name))
          else next.set(key(name), String(value))
        }
        return next
      },
      { replace },
    )

  // Typing updates the URL after the debounce, replacing the entry (one history step per search, not per key).
  useEffect(() => {
    if (debouncedSearch !== urlSearch) write({ busca: debouncedSearch, pagina: 1 }, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch])

  // Back/forward to an address with another search: show it in the box.
  useEffect(() => {
    if (urlSearch !== debouncedSearch) setSearchValue(urlSearch)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSearch])

  return {
    search,
    setSearch: setSearchValue,
    page,
    setPage: (value: number) => write({ pagina: value }, false),
    /** Column sent to the API ("total", "-total" for descending); empty means the list's default order. */
    sort,
    setSort: (value: string) => write({ ordem: value, pagina: 1 }, false),
    filters,
    setFilter: <K extends keyof F & string>(name: K, value: F[K]) => write({ [name]: value, pagina: 1 }, false),
    /** Several filters at once (separate calls in the same event would overwrite each other). */
    setFilters: (changes: Partial<F>) => write({ ...(changes as Record<string, string>), pagina: 1 }, false),
    /** A search or a filter other than the default is narrowing the list (empty result = "nothing found"). */
    isFiltered: urlSearch !== '' || Object.entries(defaults).some(([name, fallback]) => filters[name] !== fallback),
    clearFilters: () => {
      setSearchValue('')
      write({ busca: '', pagina: 1, ...defaults }, false)
    },
    params: { search: urlSearch, page, pageSize: 20, sort, ...filters },
  }
}

/** Active tab kept in the URL (?aba=...), so reloading or going back keeps the user on the same tab. */
export function useTabParam(fallback: string, name = 'aba') {
  const [params, setParams] = useSearchParams()
  const value = params.get(name) ?? fallback
  const setValue = (next: string) =>
    setParams(
      (current) => {
        const updated = new URLSearchParams(current)
        if (next === fallback) updated.delete(name)
        else updated.set(name, next)
        return updated
      },
      { replace: true },
    )
  return [value, setValue] as const
}
