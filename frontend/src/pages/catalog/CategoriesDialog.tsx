import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { categoriesService } from '@/services/registry'
import type { Category, CategoryKind } from '@/types/registry'
import { notifyError } from '@/utils/form'
import { categoryKindLabels } from '@/utils/labels'

/** Inline management of the categories of one kind (create, rename, remove when unused). */
export function CategoriesDialog({
  kind,
  open,
  onOpenChange,
}: {
  kind: CategoryKind
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [newName, setNewName] = useState('')
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const query = useQuery({ queryKey: ['categories', kind], queryFn: () => categoriesService.list(kind) })
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['categories'] })

  const create = useMutation({
    mutationFn: () => categoriesService.create(kind, newName),
    onSuccess: () => {
      setNewName('')
      void invalidate()
    },
    onError: notifyError,
  })
  const rename = useMutation({
    mutationFn: (c: { id: string; name: string }) => categoriesService.rename(c.id, kind, c.name),
    onSuccess: () => {
      setEditing(null)
      void invalidate()
    },
    onError: notifyError,
  })
  const remove = useMutation({
    mutationFn: (c: Category) => categoriesService.remove(c.id),
    onSuccess: () => {
      toast.success('Categoria removida.')
      void invalidate()
    },
    onError: notifyError,
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Categorias de {categoryKindLabels[kind].toLowerCase()}</DialogTitle>
          <DialogDescription>Categorias em uso não podem ser removidas.</DialogDescription>
        </DialogHeader>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (newName.trim()) create.mutate()
          }}
        >
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nova categoria"
            aria-label="Nova categoria"
            maxLength={80}
          />
          <Button type="submit" size="icon" aria-label="Adicionar categoria" disabled={!newName.trim() || create.isPending}>
            <Plus />
          </Button>
        </form>
        <ul className="max-h-72 divide-y overflow-y-auto">
          {query.data?.map((c) => (
            <li key={c.id} className="flex items-center gap-2 py-1.5">
              {editing?.id === c.id ? (
                <>
                  <Input
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    aria-label="Nome da categoria"
                    autoFocus
                  />
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Salvar"
                    disabled={!editing.name.trim()}
                    onClick={() => rename.mutate(editing)}
                  >
                    <Check />
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Cancelar" onClick={() => setEditing(null)}>
                    <X />
                  </Button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-sm">{c.name}</span>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Renomear ${c.name}`}
                    onClick={() => setEditing({ id: c.id, name: c.name })}
                  >
                    <Pencil />
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label={`Remover ${c.name}`} onClick={() => remove.mutate(c)}>
                    <Trash2 />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
