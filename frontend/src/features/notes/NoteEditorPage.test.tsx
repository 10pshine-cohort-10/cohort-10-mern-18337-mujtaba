import '@testing-library/jest-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Link, Outlet, RouterProvider } from 'react-router-dom'
import type { RouteObject } from 'react-router-dom'
import { ApiError } from '../../lib/api-client'
import * as api from './notes.api'
import type { Note } from './notes.api'
import { NoteEditorPage } from './NoteEditorPage'

// the real editor is covered in NoteEditor.test.tsx. here a plain textarea
// stands in for it, so the page logic can be tested without a contenteditable
interface StubNode {
  type: string
  text?: string
}

interface StubDocument {
  type: 'doc'
  content: Array<{ type: string; content?: StubNode[] }>
}

jest.mock('./NoteEditor', () => {
  const toText = (document: StubDocument): string =>
    document.content.map((block) => (block.content ?? []).map((node) => node.text ?? '').join('')).join('\n')
  const fromText = (text: string): StubDocument => ({
    type: 'doc',
    content: text.split('\n').map((line) => ({
      type: 'paragraph',
      content: line.length > 0 ? [{ type: 'text', text: line }] : [],
    })),
  })
  return {
    EMPTY_NOTE_DOCUMENT: { type: 'doc', content: [{ type: 'paragraph' }] },
    NoteEditor: ({
      content,
      onChange,
      readOnly,
    }: {
      content: StubDocument
      onChange: (value: StubDocument) => void
      readOnly?: boolean
    }) => (
      <textarea
        aria-label="note content"
        value={toText(content)}
        readOnly={readOnly}
        onChange={(event) => onChange(fromText(event.target.value))}
      />
    ),
  }
})

jest.mock('./notes.api')

const createMock = jest.mocked(api.createNote)
const updateMock = jest.mocked(api.updateNote)
const fetchNoteMock = jest.mocked(api.fetchNote)

const storedNote: Note = {
  id: 'n1',
  title: 'weekly plan',
  content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'monday' }] }] },
  tags: [],
  status: 'active',
  isPinned: false,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
}

// like the app, the editor pages sit under a header with a link back to the notes
function PageWithHeaderLink() {
  return (
    <>
      <Link to="/">notes</Link>
      <Outlet />
    </>
  )
}

const routes: RouteObject[] = [
  { path: '/', element: <p>notes dashboard</p> },
  {
    path: '/notes/new',
    element: <PageWithHeaderLink />,
    children: [{ index: true, element: <NoteEditorPage mode="create" /> }],
  },
  {
    path: '/notes/:id',
    element: <PageWithHeaderLink />,
    children: [{ index: true, element: <NoteEditorPage mode="edit" /> }],
  },
]

// only a data router can block navigation, which the page relies on
function renderPage(at: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [at] })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { queryClient }
}

describe('note editor page', () => {
  beforeEach(() => {
    jest.resetAllMocks()
    createMock.mockResolvedValue(storedNote)
    updateMock.mockResolvedValue(storedNote)
    fetchNoteMock.mockResolvedValue(storedNote)
  })

  it('creates a note from the title and the content', async () => {
    const user = userEvent.setup()
    renderPage('/notes/new')

    await user.type(screen.getByLabelText('title'), '  weekly plan  ')
    await user.type(screen.getByLabelText('note content'), 'monday')
    await user.click(screen.getByRole('button', { name: 'create note' }))

    await waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
    const input = createMock.mock.calls[0]?.[0]
    expect(input?.title).toBe('weekly plan')
    expect(JSON.stringify(input?.content)).toContain('monday')
    expect(await screen.findByText('notes dashboard')).toBeInTheDocument()
  })

  it('stays on the page and reports a failed save', async () => {
    const user = userEvent.setup()
    createMock.mockRejectedValueOnce(new Error('server down'))
    renderPage('/notes/new')

    await user.type(screen.getByLabelText('title'), 'plan')
    await user.click(screen.getByRole('button', { name: 'create note' }))

    expect(await screen.findByText('the note could not be saved, try again')).toBeInTheDocument()
    expect(screen.getByLabelText('title')).toHaveValue('plan')
  })

  it('locks the title and the editor while a save is in flight', async () => {
    const user = userEvent.setup()
    let finishSave: (note: Note) => void = () => undefined
    createMock.mockReturnValueOnce(
      new Promise<Note>((resolve) => {
        finishSave = resolve
      }),
    )
    renderPage('/notes/new')

    await user.type(screen.getByLabelText('title'), 'plan')
    await user.click(screen.getByRole('button', { name: 'create note' }))

    // anything typed now would not be in the request, so nothing can be typed
    expect(screen.getByLabelText('title')).toBeDisabled()
    expect(screen.getByLabelText('note content')).toHaveAttribute('readonly')

    await act(async () => {
      finishSave(storedNote)
    })
    expect(await screen.findByText('notes dashboard')).toBeInTheDocument()
  })

  it('goes back without asking when nothing changed', async () => {
    const user = userEvent.setup()
    const confirmSpy = jest.spyOn(window, 'confirm')
    renderPage('/notes/new')

    await user.click(screen.getByRole('button', { name: 'cancel' }))

    expect(await screen.findByText('notes dashboard')).toBeInTheDocument()
    expect(confirmSpy).not.toHaveBeenCalled()
  })

  it('asks before discarding unsaved changes', async () => {
    const user = userEvent.setup()
    const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    renderPage('/notes/new')

    await user.type(screen.getByLabelText('title'), 'unsaved work')
    await user.click(screen.getByRole('button', { name: 'cancel' }))
    expect(screen.getByLabelText('title')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'cancel' }))

    expect(await screen.findByText('notes dashboard')).toBeInTheDocument()
    expect(confirmSpy).toHaveBeenCalledTimes(2)
  })

  it('asks before the header link discards unsaved changes', async () => {
    const user = userEvent.setup()
    const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    fetchNoteMock.mockResolvedValueOnce(storedNote)
    renderPage('/notes/n1')

    await user.type(await screen.findByLabelText('title'), ' (draft)')
    await user.click(screen.getByRole('link', { name: 'notes' }))
    expect(screen.getByRole('heading', { name: 'edit note' })).toBeInTheDocument()
    expect(screen.getByLabelText('title')).toHaveValue('weekly plan (draft)')

    await user.click(screen.getByRole('link', { name: 'notes' }))

    expect(await screen.findByText('notes dashboard')).toBeInTheDocument()
    expect(confirmSpy).toHaveBeenCalledTimes(2)
  })

  it('loads a note and saves the changes to it', async () => {
    const user = userEvent.setup()
    renderPage('/notes/n1')

    expect(await screen.findByLabelText('title')).toHaveValue('weekly plan')
    expect(screen.getByLabelText('note content')).toHaveValue('monday')

    await user.type(screen.getByLabelText('note content'), ' tuesday')
    await user.click(screen.getByRole('button', { name: 'save note' }))

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith('n1', {
        title: 'weekly plan',
        content: expect.objectContaining({ type: 'doc' }),
      })
    })
    expect(JSON.stringify(updateMock.mock.calls[0]?.[1].content)).toContain('tuesday')
    expect(await screen.findByText('notes dashboard')).toBeInTheDocument()
  })

  it('keeps the open draft when a background refresh of the note fails', async () => {
    const user = userEvent.setup()
    const { queryClient } = renderPage('/notes/n1')
    await user.type(await screen.findByLabelText('title'), ' (draft)')

    fetchNoteMock.mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'server down'))
    await act(async () => {
      await queryClient.invalidateQueries()
    })

    expect(screen.getByRole('heading', { name: 'edit note' })).toBeInTheDocument()
    expect(screen.getByLabelText('title')).toHaveValue('weekly plan (draft)')
    expect(await screen.findByRole('status')).toHaveTextContent('could not be refreshed')
  })

  it('shows a newer version of the note in fields that were not edited', async () => {
    const { queryClient } = renderPage('/notes/n1')
    await screen.findByLabelText('title')

    fetchNoteMock.mockResolvedValueOnce({
      ...storedNote,
      title: 'renamed in another tab',
      content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'tuesday' }] }] },
    })
    await act(async () => {
      await queryClient.invalidateQueries()
    })

    await waitFor(() => {
      expect(screen.getByLabelText('title')).toHaveValue('renamed in another tab')
    })
    expect(screen.getByLabelText('note content')).toHaveValue('tuesday')
  })

  it('keeps the typed title when a newer version of the note arrives', async () => {
    const user = userEvent.setup()
    const { queryClient } = renderPage('/notes/n1')
    await user.type(await screen.findByLabelText('title'), ' (mine)')

    fetchNoteMock.mockResolvedValueOnce({ ...storedNote, title: 'renamed in another tab' })
    await act(async () => {
      await queryClient.invalidateQueries()
    })

    expect(screen.getByLabelText('title')).toHaveValue('weekly plan (mine)')
  })

  it('shows a not found message when the note cannot be loaded', async () => {
    fetchNoteMock.mockRejectedValueOnce(new ApiError(404, 'NOT_FOUND', 'note not found'))
    renderPage('/notes/n1')

    expect(await screen.findByText(/could not load this note/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'back to your notes' })).toHaveAttribute('href', '/')
  })
})
