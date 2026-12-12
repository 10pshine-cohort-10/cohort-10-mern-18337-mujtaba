import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { getAccessToken, refreshAccessToken, setAccessToken } from '../../lib/api-client'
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
  // bumped whenever a login or signup succeeds, so a still pending
  // session restore from before cannot overwrite the newer session
  const sessionGenerationRef = useRef(0)

  useEffect(() => {
    const generation = sessionGenerationRef.current

    async function restore() {
      try {
        await refreshAccessToken()
        // a refresh that failed temporarily may have kept an existing token,
        // so the session can still be valid even without a fresh token
        const token = getAccessToken()
        if (sessionGenerationRef.current !== generation || !token) {
          return
        }
        const me = await fetchCurrentUser()
        if (sessionGenerationRef.current !== generation) {
          return
        }
        setUser(me)
      } catch {
        if (sessionGenerationRef.current === generation) {
          setAccessToken(null)
          setUser(null)
        }
      } finally {
        setLoading(false)
      }
    }
    void restore()
  }, [])

  const logIn = useCallback(async (email: string, password: string) => {
    sessionGenerationRef.current += 1
    const result = await apiLogIn({ email, password })
    setAccessToken(result.accessToken)
    setUser(result.user)
  }, [])

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    sessionGenerationRef.current += 1
    const result = await apiSignUp({ name, email, password })
    setAccessToken(result.accessToken)
    setUser(result.user)
  }, [])

  const logOut = useCallback(async () => {
    // local state is cleared only after the server confirmed the logout,
    // so an offline visitor stays signed in and sees the failure instead
    await apiLogOut()
    setAccessToken(null)
    setUser(null)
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
