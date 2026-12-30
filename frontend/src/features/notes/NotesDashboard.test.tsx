import '@testing-library/jest-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import * as api from './notes.api'
import type { NoteSummary } from './notes.api'
import { NotesDashboard } from './NotesDashboard'

jest.mock('./notes.api')

const listMock = jest.mocked(api.listNotes)
const updateMock = jest.mocked(api.updateNote)
const deleteMock = jest.mocked(api.deleteNote)

function summary(overrides: Partial<NoteSummary> = {}): NoteSummary {
  return {
    id: 'n1',
    title: 'weekly plan',
    excerpt: 'monday: review the roadmap',
    tags: [],
    status: 'active',
    isPinned: false,
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-20T09:00:00.000Z',
    ...overrides,
  }
}

function listOf(data: NoteSummary[], total = data.length): api.NoteListResponse {
  return { data, meta: { page: 1, limit: 12, total } }
}

function renderDashboard() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<NotesDashboard />} />
          <Route path="/notes/new" element={<p>new note editor</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('notes dashboard', () => {
  beforeEach(() => {
    jest.resetAllMocks()
    listMock.mockResolvedValue(listOf([]))
    updateMock.mockResolvedValue({ ...summary(), content: { type: 'doc', content: [] }, isPinned: true })
    deleteMock.mockResolvedValue()
  })

  it('shows a card for every note', async () => {
    listMock.mockResolvedValue(
      listOf([summary(), summary({ id: 'n2', title: 'groceries', excerpt: 'milk, eggs' })]),
    )

    renderDashboard()

    expect(screen.getByRole('status')).toHaveTextContent('loading your notes')
    expect(await screen.findByRole('link', { name: 'groceries' })).toHaveAttribute('href', '/notes/n2')
    expect(screen.getByText('milk, eggs')).toBeInTheDocument()
    expect(screen.getByText('2 notes')).toBeInTheDocument()
  })

  it('shows the empty state when there are no notes', async () => {
    renderDashboard()

    expect(await screen.findByText(/no notes yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'new note' })).toHaveAttribute('href', '/notes/new')
  })

  it('shows an error with a retry button when loading fails', async () => {
    const user = userEvent.setup()
    listMock.mockRejectedValueOnce(new Error('network down'))

    renderDashboard()

    expect(await screen.findByText('could not load your notes')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'try again' }))

    expect(await screen.findByText(/no notes yet/)).toBeInTheDocument()
    expect(listMock).toHaveBeenCalledTimes(2)
  })

  it('pins a note through the api', async () => {
    const user = userEvent.setup()
    listMock.mockResolvedValue(listOf([summary()]))
    renderDashboard()

    await user.click(await screen.findByRole('button', { name: 'pin note' }))

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith('n1', { isPinned: true })
    })
  })

  it('keeps one name for the pin button and shows the state as pressed', async () => {
    listMock.mockResolvedValue(listOf([summary({ isPinned: true })]))
    renderDashboard()

    const pinButton = await screen.findByRole('button', { name: 'pin note', pressed: true })
    expect(pinButton).toHaveTextContent('pinned')
  })

  it('deletes a note only after confirmation', async () => {
    const user = userEvent.setup()
    listMock.mockResolvedValue(listOf([summary()]))
    renderDashboard()

    const deleteButton = await screen.findByRole('button', { name: 'delete weekly plan' })

    jest.spyOn(window, 'confirm').mockReturnValueOnce(false)
    await user.click(deleteButton)
    expect(deleteMock).not.toHaveBeenCalled()

    jest.spyOn(window, 'confirm').mockReturnValueOnce(true)
    await user.click(deleteButton)

    await waitFor(() => {
      expect(deleteMock).toHaveBeenCalledWith('n1')
    })
  })

  it('reports a failed delete', async () => {
    const user = userEvent.setup()
    listMock.mockResolvedValue(listOf([summary()]))
    deleteMock.mockRejectedValueOnce(new Error('server down'))
    jest.spyOn(window, 'confirm').mockReturnValue(true)
    renderDashboard()

    await user.click(await screen.findByRole('button', { name: 'delete weekly plan' }))

    expect(await screen.findByText('could not delete the note, try again')).toBeInTheDocument()
  })

  it('asks for the next page', async () => {
    const user = userEvent.setup()
    listMock.mockResolvedValue(listOf([summary()], 25))
    renderDashboard()

    await user.click(await screen.findByRole('button', { name: 'next' }))

    await waitFor(() => {
      expect(listMock).toHaveBeenLastCalledWith({ status: 'active', page: 2, limit: 12 })
    })
  })
})
