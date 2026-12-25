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

// the backend wraps the profile as { user }, so unwrap it here.
// returning the envelope instead left the app with a user that has no email
export async function fetchCurrentUser(): Promise<User> {
  const response = await apiFetch<{ user: User }>('/api/auth/me')
  return response.user
}
