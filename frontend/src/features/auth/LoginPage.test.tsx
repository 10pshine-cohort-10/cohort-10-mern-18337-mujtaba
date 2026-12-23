import '@testing-library/jest-dom'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './AuthContext'
import { LoginPage } from './LoginPage'

function renderLoginPage() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<p>notes dashboard</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
}

describe('login page', () => {
  const fetchMock = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()

  beforeEach(() => {
    fetchMock.mockReset()
    globalThis.fetch = fetchMock
  })

  function jsonBody(status: number, body: unknown): Response {
    return { ok: status >= 200 && status < 300, status, json: async () => body } as Response
  }

  it('shows the login form', () => {
    renderLoginPage()

    expect(screen.getByLabelText('email')).toBeInTheDocument()
    expect(screen.getByLabelText('password')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'log in' })).toBeInTheDocument()
  })

  it('logs in and lands on the dashboard', async () => {
    const user = userEvent.setup()
    // the first call is the session restore, which fails for a signed out visitor
    fetchMock
      .mockResolvedValueOnce(jsonBody(401, { error: { code: 'AUTHENTICATION_ERROR', message: 'no session' } }))
      .mockResolvedValueOnce(
        jsonBody(200, {
          user: { id: 'u1', email: 'amina@example.com', name: 'Amina', createdAt: '', updatedAt: '' },
          accessToken: 'access-token',
        }),
      )

    renderLoginPage()
    await user.type(screen.getByLabelText('email'), 'amina@example.com')
    await user.type(screen.getByLabelText('password'), 'correct horse')
    await user.click(screen.getByRole('button', { name: 'log in' }))

    await waitFor(() => {
      expect(screen.getByText('notes dashboard')).toBeInTheDocument()
    })
  })

  it('shows the server error message when login fails', async () => {
    const user = userEvent.setup()
    fetchMock
      .mockResolvedValueOnce(jsonBody(401, { error: { code: 'AUTHENTICATION_ERROR', message: 'no session' } }))
      .mockResolvedValueOnce(
        jsonBody(401, { error: { code: 'AUTHENTICATION_ERROR', message: 'invalid email or password' } }),
      )

    renderLoginPage()
    await user.type(screen.getByLabelText('email'), 'amina@example.com')
    await user.type(screen.getByLabelText('password'), 'wrong password')
    await user.click(screen.getByRole('button', { name: 'log in' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('invalid email or password')
    })
    expect(screen.getByRole('button', { name: 'log in' })).toBeEnabled()
  })
})
