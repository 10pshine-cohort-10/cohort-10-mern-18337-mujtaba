import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from '../features/auth/AuthContext'
import { LoginPage } from '../features/auth/LoginPage'
import { ProtectedRoute } from '../features/auth/ProtectedRoute'
import { SignupPage } from '../features/auth/SignupPage'

// the real dashboard arrives with the notes ui pr
function DashboardPlaceholder() {
  const { user, logOut } = useAuth()
  const [logoutError, setLogoutError] = useState<string | null>(null)

  async function handleLogout() {
    setLogoutError(null)
    try {
      await logOut()
    } catch {
      setLogoutError('could not log out, check your connection and try again')
    }
  }

  return (
    <main>
      <p>signed in as {user?.email}</p>
      <p>your notes will live here</p>
      {logoutError ? <p role="alert">{logoutError}</p> : null}
      <button type="button" onClick={() => void handleLogout()}>
        log out
      </button>
    </main>
  )
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<DashboardPlaceholder />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
