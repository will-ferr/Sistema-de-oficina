import type { Role, User } from '@/types/auth'
import { api } from './api'

export interface UserInput {
  name: string
  email: string
  roles: string[]
  isActive: boolean
  password?: string
}

export const usersService = {
  list: () => api.get<User[]>('/api/users').then((r) => r.data),
  roles: () => api.get<Role[]>('/api/users/roles').then((r) => r.data),
  create: (input: UserInput) => api.post<User>('/api/users', input).then((r) => r.data),
  update: (id: string, input: UserInput) => api.put<User>(`/api/users/${id}`, input).then((r) => r.data),
  resetPassword: (id: string, newPassword: string) =>
    api.post(`/api/users/${id}/reset-password`, { newPassword }),
}
