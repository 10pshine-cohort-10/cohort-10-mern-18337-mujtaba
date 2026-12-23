import { apiFetch } from '../../lib/api-client'

export interface User {
  id: string
  email: string
  name: string
  createdAt: string
  updatedAt: string
}

interface AuthResponse {
  user: User
  accessToken: string
}

export async function signUp(input: { name: string; email: string; password: string }): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/api/auth/signup', { method: 'POST', body: input })
}

export async function logIn(input: { email: string; password: string }): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/api/auth/login', { method: 'POST', body: input })
}

export async function logOut(): Promise<void> {
  await apiFetch<void>('/api/auth/logout', { method: 'POST' })
}

export async function fetchCurrentUser(): Promise<User> {
  return apiFetch<User>('/api/auth/me')
}
