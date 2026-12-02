import { useQuery } from '@tanstack/react-query'
import { CardList } from '@/components/shared/CardList'
import { useIsPhone } from '@/hooks/useMediaQuery'
import { KeyRound, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { EmptyState, ErrorState, LoadingRows, PageHeader } from '@/components/shared/PageStates'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { usersService } from '@/services/users'
import type { User } from '@/types/auth'
import { formatDateTime } from '@/utils/format'
import { RoleLabels } from '@/utils/permissions'
import { ResetPasswordDialog } from './ResetPasswordDialog'
import { UserFormDialog } from './UserFormDialog'

export function UsersPage() {
  const isPhone = useIsPhone()
  const query = useQuery({ queryKey: ['users'], queryFn: usersService.list })
  const [editing, setEditing] = useState<User | 'new' | null>(null)
  const [resetting, setResetting] = useState<User | null>(null)

  return (
    <>
      <PageHeader
        title="Usuários"
        description="Contas de acesso ao sistema e seus perfis."
        actions={
          <Button aria-keyshortcuts="n" onClick={() => setEditing('new')}>
            <Plus aria-hidden /> Novo usuário
          </Button>
        }
      />

      {query.isPending && <LoadingRows />}
      {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
      {query.data?.length === 0 && <EmptyState title="Nenhum usuário cadastrado" />}

      {query.data &&
        query.data.length > 0 &&
        (isPhone ? (
          <CardList
            label="Usuários"
            rows={query.data.map((user) => ({
              id: user.id,
              title: user.name,
              details: [user.email, `Último acesso: ${user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'nunca'}`],
              badge: (
                <>
                  {user.roles.map((role) => (
                    <Badge key={role} variant="secondary">
                      {RoleLabels[role] ?? role}
                    </Badge>
                  ))}
                  {!user.isActive && <Badge variant="destructive">Inativo</Badge>}
                </>
              ),
              muted: !user.isActive,
              actions: (
                <>
                  <Button variant="ghost" size="icon-sm" aria-label={`Editar ${user.name}`} onClick={() => setEditing(user)}>
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Redefinir senha de ${user.name}`} onClick={() => setResetting(user)}>
                    <KeyRound />
                  </Button>
                </>
              ),
            }))}
          />
        ) : (
          <div className="rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead className="hidden md:table-cell">E-mail</TableHead>
                  <TableHead>Perfis</TableHead>
                  <TableHead className="hidden sm:table-cell">Situação</TableHead>
                  <TableHead className="hidden lg:table-cell">Último acesso</TableHead>
                  <TableHead className="w-24 text-right">
                    <span className="sr-only">Ações</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.name}</TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">{user.email}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {user.roles.map((role) => (
                          <Badge key={role} variant="secondary">
                            {RoleLabels[role] ?? role}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Badge variant={user.isActive ? 'outline' : 'destructive'}>{user.isActive ? 'Ativo' : 'Inativo'}</Badge>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground lg:table-cell">
                      {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Nunca'}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon-sm" aria-label={`Editar ${user.name}`} onClick={() => setEditing(user)}>
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Redefinir senha de ${user.name}`}
                        onClick={() => setResetting(user)}
                      >
                        <KeyRound />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ))}

      {editing && <UserFormDialog user={editing === 'new' ? null : editing} open onOpenChange={(open) => !open && setEditing(null)} />}
      {resetting && <ResetPasswordDialog user={resetting} open onOpenChange={(open) => !open && setResetting(null)} />}
    </>
  )
}
