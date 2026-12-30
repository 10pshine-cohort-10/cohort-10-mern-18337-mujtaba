import {
  createNote,
  deleteNote,
  fetchNote,
  listNotes,
  updateNote,
} from './notes.api'
import type { Note } from './notes.api'

const sampleNote: Note = {
  id: 'n1',
  title: 'plan',
  content: { type: 'doc', content: [] },
  tags: [],
  status: 'active',
  isPinned: false,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
}

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response
}

describe('notes api', () => {
  const fetchMock = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()

  beforeEach(() => {
    fetchMock.mockReset()
    globalThis.fetch = fetchMock
  })

  it('lists notes without a query string by default', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { data: [], meta: { page: 1, limit: 20, total: 0 } }))

    const result = await listNotes()

    expect(result.meta.total).toBe(0)
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/notes')
  })

  it('puts status, page and limit into the query string', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { data: [], meta: { page: 2, limit: 10, total: 0 } }))

    await listNotes({ status: 'archived', page: 2, limit: 10 })

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/notes?status=archived&page=2&limit=10')
  })

  it('creates a note with a json body', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { note: sampleNote }))

    const note = await createNote({ title: 'plan', content: { type: 'doc', content: [] } })

    expect(note.id).toBe('n1')
    const [, init] = fetchMock.mock.calls[0] ?? []
    expect(init?.method).toBe('POST')
    expect(init?.body).toBe(JSON.stringify({ title: 'plan', content: { type: 'doc', content: [] } }))
  })

  it('fetches and updates a note by id', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { note: sampleNote }))
      .mockResolvedValueOnce(jsonResponse(200, { note: { ...sampleNote, isPinned: true } }))

    const fetched = await fetchNote('n1')
    const updated = await updateNote('n1', { isPinned: true })

    expect(fetched.title).toBe('plan')
    expect(updated.isPinned).toBe(true)
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/notes/n1')
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe('PATCH')
  })

  it('deletes a note by id', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, status: 204, json: async () => ({}), text: async () => '' } as Response)

    await deleteNote('n1')

    const [path, init] = fetchMock.mock.calls[0] ?? []
    expect(path).toBe('/api/notes/n1')
    expect(init?.method).toBe('DELETE')
  })
})
