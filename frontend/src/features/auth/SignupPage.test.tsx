import '@testing-library/jest-dom'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './AuthContext'
import { SignupPage } from './SignupPage'

function renderSignupPage() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/signup']}>
        <Routes>
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/" element={<p>notes dashboard</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
}

describe('signup page', () => {
  const fetchMock = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()

  beforeEach(() => {
    fetchMock.mockReset()
    globalThis.fetch = fetchMock
  })

  function jsonBody(status: number, body: unknown): Response {
    return { ok: status >= 200 && status < 300, status, json: async () => body } as Response
  }

  it('shows the signup form', () => {
    renderSignupPage()

    expect(screen.getByLabelText('name')).toBeInTheDocument()
    expect(screen.getByLabelText('email')).toBeInTheDocument()
    expect(screen.getByLabelText('password')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'sign up' })).toBeInTheDocument()
  })

  it('blocks submission when the password is too short', async () => {
    const user = userEvent.setup()
    renderSignupPage()

    await user.type(screen.getByLabelText('name'), 'Amina')
    await user.type(screen.getByLabelText('email'), 'amina@example.com')
    await user.type(screen.getByLabelText('password'), 'short')
    await user.click(screen.getByRole('button', { name: 'sign up' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('at least 8 characters')
    })
    const signupCalls = fetchMock.mock.calls.filter(([path]) => path === '/api/auth/signup')
    expect(signupCalls).toHaveLength(0)
  })

  it('creates the account and lands on the dashboard', async () => {
    const user = userEvent.setup()
    // the first call is the session restore, which fails for a signed out visitor
    fetchMock
      .mockResolvedValueOnce(jsonBody(401, { error: { code: 'AUTHENTICATION_ERROR', message: 'no session' } }))
      .mockResolvedValueOnce(
        jsonBody(201, {
          user: { id: 'u2', email: 'bilal@example.com', name: 'Bilal', createdAt: '', updatedAt: '' },
          accessToken: 'access-token',
        }),
      )

    renderSignupPage()
    await user.type(screen.getByLabelText('name'), 'Bilal')
    await user.type(screen.getByLabelText('email'), 'bilal@example.com')
    await user.type(screen.getByLabelText('password'), 'long enough password')
    await user.click(screen.getByRole('button', { name: 'sign up' }))

    await waitFor(() => {
      expect(screen.getByText('notes dashboard')).toBeInTheDocument()
    })
  })
})
