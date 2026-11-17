export interface CurrentUser {
  id: string
  name: string
  email: string
  roles: string[]
  permissions: string[]
}

export interface AuthResponse {
  accessToken: string
  expiresAt: string
  user: CurrentUser
}

export interface User {
  id: string
  name: string
  email: string
  isActive: boolean
  roles: string[]
  lastLoginAt: string | null
}

export interface Role {
  name: string
  permissions: string[]
}
