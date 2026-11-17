import type { AuthResponse, CurrentUser } from '@/types/auth'
import { api } from './api'

export const authService = {
  login: (email: string, password: string) =>
    api.post<AuthResponse>('/api/auth/login', { email, password }).then((r) => r.data),
  refresh: () => api.post<AuthResponse>('/api/auth/refresh').then((r) => r.data),
  logout: () => api.post('/api/auth/logout'),
  me: () => api.get<CurrentUser>('/api/auth/me').then((r) => r.data),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post('/api/auth/change-password', { currentPassword, newPassword }),
}
