import '@testing-library/jest-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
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
    NoteEditor: ({ initialContent, onChange }: { initialContent: StubDocument; onChange: (value: StubDocument) => void }) => (
      <textarea
        aria-label="note content"
        defaultValue={toText(initialContent)}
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

function renderPage(at: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route path="/" element={<p>notes dashboard</p>} />
          <Route path="/notes/new" element={<NoteEditorPage mode="create" />} />
          <Route path="/notes/:id" element={<NoteEditorPage mode="edit" />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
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

  it('shows a not found message when the note cannot be loaded', async () => {
    fetchNoteMock.mockRejectedValueOnce(
      new ApiError(404, 'NOT_FOUND', 'note not found'),
    )
    renderPage('/notes/n1')

    expect(await screen.findByText(/could not load this note/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'back to your notes' })).toHaveAttribute('href', '/')
  })
})
