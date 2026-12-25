import { lazy, Suspense, useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { createBrowserRouter, Link, Navigate, Outlet, RouterProvider } from 'react-router-dom'
import type { RouteObject } from 'react-router-dom'
import { anyDirtyForm } from '../features/notes/NoteEditorPage'
import { AuthProvider, useAuth } from '../features/auth/AuthContext'
import { LoginPage } from '../features/auth/LoginPage'
import { ProtectedRoute } from '../features/auth/ProtectedRoute'
import { SignupPage } from '../features/auth/SignupPage'
import { NotesDashboard } from '../features/notes/NotesDashboard'

// the editor is a large library, so it is only loaded when a note is opened
const NoteEditorPage = lazy(() =>
  import('../features/notes/NoteEditorPage').then((module) => ({ default: module.NoteEditorPage })),
)

function noteEditor(mode: 'create' | 'edit') {
  return (
    <Suspense fallback={<p role="status">loading the editor...</p>}>
      <NoteEditorPage mode={mode} />
    </Suspense>
  )
}

// a data router, rather than BrowserRouter, because only a data router can
// block navigation, which the editor uses to protect unsaved changes
const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  { path: '/signup', element: <SignupPage /> },
  {
    path: '/',
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <NotesDashboard /> },
          { path: 'notes/new', element: noteEditor('create') },
          { path: 'notes/:id', element: noteEditor('edit') },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]

// the signed in pages share this top bar with the account on it
function AppShell() {
  const { user, logOut } = useAuth()
  const [logoutError, setLogoutError] = useState<string | null>(null)

  async function handleLogout(): Promise<void> {
    setLogoutError(null)
    // an open editor registers its unsaved state, so logging out asks first
    if (anyDirtyForm() && !window.confirm('you have unsaved changes. log out anyway?')) {
      return
    }
    try {
      await logOut()
    } catch {
      setLogoutError('could not log out, check your connection and try again')
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="mb-8 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="font-semibold">
            notes
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-slate-600">signed in as {user?.email}</span>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100"
            >
              log out
            </button>
          </div>
        </div>
        {logoutError ? (
          <p role="alert" className="bg-red-50 px-4 py-2 text-sm text-red-700">
            {logoutError}
          </p>
        ) : null}
      </header>
      <main className="mx-auto max-w-5xl px-4">
        <Outlet />
      </main>
    </div>
  )
}

function RoutedApp() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [router] = useState(() => createBrowserRouter(routes))

  // the cache holds one account's notes. it is dropped on sign out, while no
  // signed in page is mounted, so the next account on this browser never sees them
  useEffect(() => {
    if (user === null) {
      queryClient.clear()
    }
  }, [user, queryClient])

  return <RouterProvider router={router} />
}

export function App() {
  // one query client for the whole app, created once
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  )

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RoutedApp />
      </AuthProvider>
    </QueryClientProvider>
  )
}
