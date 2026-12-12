import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { refreshAccessToken, setAccessToken } from '../../lib/api-client'
import { fetchCurrentUser, logIn as apiLogIn, logOut as apiLogOut, signUp as apiSignUp } from './auth.api'
import type { User } from './auth.api'

interface AuthContextValue {
  user: User | null
  loading: boolean
  logIn: (email: string, password: string) => Promise<void>
  signUp: (name: string, email: string, password: string) => Promise<void>
  logOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // restore the session from the refresh cookie on first load
  useEffect(() => {
    let cancelled = false
    async function restore() {
      const token = await refreshAccessToken()
      if (!token || cancelled) {
        if (!cancelled) {
          setLoading(false)
        }
        return
      }
      try {
        const me = await fetchCurrentUser()
        if (!cancelled) {
          setUser(me)
        }
      } catch {
        setAccessToken(null)
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }
    void restore()
    return () => {
      cancelled = true
    }
  }, [])

  const logIn = useCallback(async (email: string, password: string) => {
    const result = await apiLogIn({ email, password })
    setAccessToken(result.accessToken)
    setUser(result.user)
  }, [])

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    const result = await apiSignUp({ name, email, password })
    setAccessToken(result.accessToken)
    setUser(result.user)
  }, [])

  const logOut = useCallback(async () => {
    try {
      await apiLogOut()
    } finally {
      setAccessToken(null)
      setUser(null)
    }
  }, [])

  const value = useMemo(
    () => ({ user, loading, logIn, signUp, logOut }),
    [user, loading, logIn, signUp, logOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return value
}
