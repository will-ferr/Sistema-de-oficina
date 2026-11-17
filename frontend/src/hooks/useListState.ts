import { useEffect, useState } from 'react'

export function useDebouncedValue<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(id)
  }, [value, delay])
  return debounced
}

/**
 * State of a paginated, searchable list. The search is debounced and changing any filter
 * goes back to page 1.
 */
export function useListState<F extends Record<string, string>>(initialFilters: F = {} as F) {
  const [search, setSearchValue] = useState('')
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState<F>(initialFilters)
  const debouncedSearch = useDebouncedValue(search)

  return {
    search,
    setSearch: (value: string) => {
      setSearchValue(value)
      setPage(1)
    },
    page,
    setPage,
    filters,
    setFilter: <K extends keyof F>(key: K, value: F[K]) => {
      setFilters((current) => ({ ...current, [key]: value }))
      setPage(1)
    },
    params: { search: debouncedSearch, page, pageSize: 20, ...filters },
  }
}
