import '@testing-library/jest-dom'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from './App'

describe('app', () => {
  const fetchMock = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()

  beforeEach(() => {
    fetchMock.mockReset()
    globalThis.fetch = fetchMock
    // jsdom does not implement history navigation across tests
    window.history.pushState({}, '', '/')
  })

  function jsonBody(status: number, body: unknown): Response {
    return { ok: status >= 200 && status < 300, status, json: async () => body } as Response
  }

  it('redirects a signed out visitor from the dashboard to the login page', async () => {
    // the session restore fails, so there is no user
    fetchMock.mockResolvedValueOnce(
      jsonBody(401, { error: { code: 'AUTHENTICATION_ERROR', message: 'no session' } }),
    )

    render(<App />)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'log in' })).toBeInTheDocument()
    })
  })

  it('greets a signed in visitor on the dashboard', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonBody(200, {
          user: { id: 'u1', email: 'amina@example.com', name: 'Amina', createdAt: '', updatedAt: '' },
          accessToken: 'restored-token',
        }),
      )
      .mockResolvedValueOnce(
        jsonBody(200, {
          id: 'u1',
          email: 'amina@example.com',
          name: 'Amina',
          createdAt: '',
          updatedAt: '',
        }),
      )

    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('signed in as amina@example.com')).toBeInTheDocument()
    })
    expect(screen.queryByRole('heading', { name: 'log in' })).not.toBeInTheDocument()
  })

  it('stays signed in and shows an error when logout fails', async () => {
    const user = userEvent.setup()
    fetchMock
      .mockResolvedValueOnce(
        jsonBody(200, {
          user: { id: 'u1', email: 'amina@example.com', name: 'Amina', createdAt: '', updatedAt: '' },
          accessToken: 'restored-token',
        }),
      )
      .mockResolvedValueOnce(
        jsonBody(200, {
          id: 'u1',
          email: 'amina@example.com',
          name: 'Amina',
          createdAt: '',
          updatedAt: '',
        }),
      )
      .mockResolvedValueOnce(
        jsonBody(500, { error: { code: 'INTERNAL_ERROR', message: 'the server had trouble' } }),
      )

    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('signed in as amina@example.com')).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: 'log out' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('could not log out')
    })
    expect(screen.getByText('signed in as amina@example.com')).toBeInTheDocument()
  })
})
