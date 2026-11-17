import { Route, Routes } from 'react-router'
import { EmptyState } from '@/components/shared/PageStates'
import { AppLayout } from '@/layouts/AppLayout'
import { LoginPage } from '@/pages/LoginPage'
import { UsersPage } from '@/pages/users/UsersPage'
import { Permissions } from '@/utils/permissions'
import { HomeRedirect, RedirectIfAuthenticated, RequireAuth, RequirePermission } from './guards'

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <RedirectIfAuthenticated>
            <LoginPage />
          </RedirectIfAuthenticated>
        }
      />
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<HomeRedirect />} />
        <Route
          path="usuarios"
          element={
            <RequirePermission permission={Permissions.usersManage}>
              <UsersPage />
            </RequirePermission>
          }
        />
        <Route path="*" element={<EmptyState title="Página não encontrada" description="O endereço acessado não existe." />} />
      </Route>
    </Routes>
  )
}
