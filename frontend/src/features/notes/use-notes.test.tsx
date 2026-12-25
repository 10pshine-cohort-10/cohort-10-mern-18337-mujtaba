import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import * as api from './notes.api'
import { notesKeys, useCreateNote, useDeleteNote, useNote, useNotes, useUpdateNote } from './use-notes'

jest.mock('./notes.api')

const listMock = jest.mocked(api.listNotes)
const createMock = jest.mocked(api.createNote)
const updateMock = jest.mocked(api.updateNote)
const deleteMock = jest.mocked(api.deleteNote)
const fetchNoteMock = jest.mocked(api.fetchNote)

const emptyList = { data: [], meta: { page: 1, limit: 20, total: 0 } }
const storedNote: api.Note = {
  id: 'n1',
  title: 'plan',
  content: { type: 'doc', content: [] },
  tags: [],
  status: 'active',
  isPinned: false,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
}

function wrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

describe('note hooks', () => {
  beforeEach(() => {
    jest.resetAllMocks()
    listMock.mockResolvedValue(emptyList)
    createMock.mockResolvedValue(storedNote)
    updateMock.mockResolvedValue({ ...storedNote, isPinned: true })
    deleteMock.mockResolvedValue()
    fetchNoteMock.mockResolvedValue(storedNote)
  })

  it('loads the notes list for a query', async () => {
    const { result } = renderHook(() => useNotes({ status: 'active', page: 1 }), { wrapper: wrapper() })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(listMock).toHaveBeenCalledWith({ status: 'active', page: 1 })
    expect(result.current.data?.meta.total).toBe(0)
  })

  it('does not fetch a note without an id', async () => {
    const { result } = renderHook(() => useNote(undefined), { wrapper: wrapper() })

    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchNoteMock).not.toHaveBeenCalled()
  })

  it('refreshes the lists after a note is created', async () => {
    const { result } = renderHook(() => ({ list: useNotes({}), create: useCreateNote() }), {
      wrapper: wrapper(),
    })

    await waitFor(() => {
      expect(result.current.list.isSuccess).toBe(true)
    })
    expect(listMock).toHaveBeenCalledTimes(1)

    await act(async () => {
      await result.current.create.mutateAsync({ title: 'new', content: { type: 'doc', content: [] } })
    })

    await waitFor(() => {
      expect(listMock).toHaveBeenCalledTimes(2)
    })
  })

  it('updates and deletes through the api and refreshes afterwards', async () => {
    const { result } = renderHook(
      () => ({ list: useNotes({}), update: useUpdateNote(), remove: useDeleteNote() }),
      { wrapper: wrapper() },
    )

    await waitFor(() => {
      expect(result.current.list.isSuccess).toBe(true)
    })

    await act(async () => {
      await result.current.update.mutateAsync({ id: 'n1', patch: { isPinned: true } })
      await result.current.remove.mutateAsync('n1')
    })

    expect(updateMock).toHaveBeenCalledWith('n1', { isPinned: true })
    expect(deleteMock).toHaveBeenCalledWith('n1')
    // each write is only done once its refresh has finished, so the dashboard
    // cannot take another action against a list that is still out of date
    expect(listMock).toHaveBeenCalledTimes(3)
  })

  it('keys the detail query per note id', () => {
    expect(notesKeys.detail('n1')).toEqual(['notes', 'detail', 'n1'])
    expect(notesKeys.list({ page: 2 })).toEqual(['notes', 'list', { page: 2 }])
  })
})
