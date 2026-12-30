import '@testing-library/jest-dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from './App'

const account = {
  id: 'u1',
  email: 'amina@example.com',
  name: 'Amina',
  createdAt: '',
  updatedAt: '',
}

const emptyNotes = { data: [], meta: { page: 1, limit: 12, total: 0 } }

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

  // a signed in visit restores the session, loads the profile, then the notes.
  // the shapes here are the ones the backend really sends
  function queueSignedInVisit(notes: unknown = emptyNotes) {
    fetchMock
      .mockResolvedValueOnce(jsonBody(200, { user: account, accessToken: 'restored-token' }))
      .mockResolvedValueOnce(jsonBody(200, { user: account }))
      .mockResolvedValueOnce(jsonBody(200, notes))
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

  it('greets a signed in visitor on an empty dashboard', async () => {
    queueSignedInVisit()

    render(<App />)

    expect(await screen.findByText(/no notes yet/)).toBeInTheDocument()
    expect(screen.getByText('signed in as amina@example.com')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'log in' })).not.toBeInTheDocument()
  })

  it('lists the notes of the signed in visitor', async () => {
    queueSignedInVisit({
      data: [
        {
          id: 'n1',
          title: 'weekly plan',
          excerpt: 'monday: review the roadmap',
          tags: [],
          status: 'active',
          isPinned: false,
          createdAt: '',
          updatedAt: '2026-12-01T09:00:00.000Z',
        },
      ],
      meta: { page: 1, limit: 12, total: 1 },
    })

    render(<App />)

    const main = await screen.findByRole('main')
    expect(await within(main).findByRole('link', { name: 'weekly plan' })).toHaveAttribute('href', '/notes/n1')
    expect(within(main).getByText('1 note')).toBeInTheDocument()
  })

  it('opens the editor from the new note link', async () => {
    const user = userEvent.setup()
    queueSignedInVisit()

    render(<App />)

    await user.click(await screen.findByRole('link', { name: 'new note' }))

    expect(await screen.findByRole('heading', { name: 'new note' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'create note' })).toBeInTheDocument()
  })

  it('stays signed in and shows an error when logout fails', async () => {
    const user = userEvent.setup()
    queueSignedInVisit()
    fetchMock.mockResolvedValueOnce(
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

  it('returns to the login page after a successful logout', async () => {
    const user = userEvent.setup()
    queueSignedInVisit()
    fetchMock.mockResolvedValueOnce({ ok: true, status: 204, json: async () => ({}) } as Response)

    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('signed in as amina@example.com')).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: 'log out' }))

    expect(await screen.findByRole('heading', { name: 'log in' })).toBeInTheDocument()
  })

  it('never shows one account notes to the next account on the same browser', async () => {
    const user = userEvent.setup()
    const otherAccount = { ...account, id: 'u2', email: 'bilal@example.com', name: 'Bilal' }
    queueSignedInVisit({
      data: [
        {
          id: 'n1',
          title: 'aminas private note',
          excerpt: 'not for anyone else',
          tags: [],
          status: 'active',
          isPinned: false,
          createdAt: '',
          updatedAt: '2026-12-01T09:00:00.000Z',
        },
      ],
      meta: { page: 1, limit: 12, total: 1 },
    })
    fetchMock.mockResolvedValueOnce({ ok: true, status: 204, json: async () => ({}) } as Response)

    render(<App />)
    expect(await screen.findByRole('link', { name: 'aminas private note' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'log out' }))
    await screen.findByRole('heading', { name: 'log in' })

    // the next account signs in, and their own notes are in no hurry to arrive
    fetchMock
      .mockResolvedValueOnce(jsonBody(200, { user: otherAccount, accessToken: 'second-token' }))
      .mockResolvedValueOnce(new Promise<Response>(() => undefined))

    await user.type(screen.getByLabelText('email'), 'bilal@example.com')
    await user.type(screen.getByLabelText('password'), 'long enough password')
    await user.click(screen.getByRole('button', { name: 'log in' }))

    await screen.findByText('signed in as bilal@example.com')
    expect(screen.queryByRole('link', { name: 'aminas private note' })).not.toBeInTheDocument()
    expect(screen.queryByText('not for anyone else')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('loading your notes')
  })

  it('asks before logging out while the editor holds unsaved changes', async () => {
    const user = userEvent.setup()
    const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    queueSignedInVisit({
      data: [
        {
          id: 'n1',
          title: 'draft in progress',
          excerpt: 'half written',
          tags: [],
          status: 'active',
          isPinned: false,
          createdAt: '',
          updatedAt: '2026-12-01T09:00:00.000Z',
        },
      ],
      meta: { page: 1, limit: 12, total: 1 },
    })

    render(<App />)

    // the editor loads the full note when it opens, so the response is queued
    // before the link is clicked
    fetchMock.mockResolvedValueOnce(
      jsonBody(200, {
        note: {
          id: 'n1',
          title: 'draft in progress',
          content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'half written' }] }] },
          tags: [],
          status: 'active',
          isPinned: false,
          createdAt: '',
          updatedAt: '',
        },
      }),
    )
    await user.click(await screen.findByRole('link', { name: 'draft in progress' }))
    await screen.findByRole('heading', { name: 'edit note' })
    await user.type(screen.getByLabelText('title'), ' and more')

    // declining keeps the user on the editor, still signed in
    await user.click(screen.getByRole('button', { name: 'log out' }))
    expect(confirmSpy).toHaveBeenLastCalledWith('you have unsaved changes. log out anyway?')
    expect(screen.getByRole('heading', { name: 'edit note' })).toBeInTheDocument()
    expect(screen.getByLabelText('title')).toHaveValue('draft in progress and more')

    // accepting logs out for real
    fetchMock.mockResolvedValueOnce({ ok: true, status: 204, json: async () => ({}) } as Response)
    await user.click(screen.getByRole('button', { name: 'log out' }))
    expect(await screen.findByRole('heading', { name: 'log in' })).toBeInTheDocument()
    expect(confirmSpy).toHaveBeenCalledTimes(2)
  })
})
