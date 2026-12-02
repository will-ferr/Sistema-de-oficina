import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useDebouncedValue } from '@/hooks/useListState'
import { customersService } from '@/services/registry'

export interface PickedCustomer {
  id: string
  name: string
}

/** Searchable customer selector (combobox). Searches the API as the user types. */
export function CustomerPicker({
  id,
  value,
  onChange,
  invalid,
  disabled,
}: {
  id: string
  value: PickedCustomer | null
  onChange: (customer: PickedCustomer | null) => void
  invalid?: boolean
  disabled?: boolean
}) {
  const [term, setTerm] = useState('')
  const [open, setOpen] = useState(false)
  const debounced = useDebouncedValue(term)
  const listId = useId()

  const query = useQuery({
    queryKey: ['customers', 'picker', debounced],
    queryFn: () => customersService.list({ search: debounced, pageSize: 8 }),
    enabled: open && debounced.trim().length >= 2,
  })

  if (value) {
    return (
      <div className="flex h-8 items-center justify-between rounded-lg border bg-muted/40 pr-1 pl-2.5 text-sm">
        <span className="truncate font-medium">{value.name}</span>
        {!disabled && (
          <Button variant="ghost" size="icon-xs" aria-label="Trocar cliente" onClick={() => onChange(null)}>
            <X />
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="relative">
      <Input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-invalid={invalid}
        placeholder="Digite nome, CPF/CNPJ ou telefone"
        value={term}
        onChange={(e) => {
          setTerm(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && term.trim().length >= 2 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-lg border bg-popover p-1 text-sm shadow-md"
        >
          {query.isFetching && <li className="px-2 py-1.5 text-muted-foreground">Buscando…</li>}
          {query.data?.items.length === 0 && <li className="px-2 py-1.5 text-muted-foreground">Nenhum cliente encontrado.</li>}
          {query.data?.items.map((c) => (
            <li
              key={c.id}
              role="option"
              aria-selected={false}
              className="cursor-pointer rounded-md px-2 py-1.5 hover:bg-accent"
              onMouseDown={(e) => {
                e.preventDefault()
                onChange({ id: c.id, name: c.name })
                setTerm('')
                setOpen(false)
              }}
            >
              <span className="font-medium">{c.name}</span>
              <span className="ml-2 font-mono text-xs text-muted-foreground">{c.documentMasked}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
