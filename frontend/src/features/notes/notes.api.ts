import { apiFetch } from '../../lib/api-client'

// the editor's json document. the shapes here are deliberately loose,
// the server validates the real structure before storing anything
export interface NoteNode {
  type: string
  attrs?: Record<string, unknown>
  content?: NoteNode[]
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>
  text?: string
}

export interface NoteDocument {
  type: 'doc'
  content: NoteNode[]
}

export type NoteStatus = 'active' | 'archived'

export interface Note {
  id: string
  title: string
  content: NoteDocument
  tags: string[]
  status: NoteStatus
  isPinned: boolean
  createdAt: string
  updatedAt: string
}

// the list endpoint returns notes without the full body, plus a short excerpt
export interface NoteSummary extends Omit<Note, 'content'> {
  excerpt: string
}

export interface NoteListQuery {
  status?: NoteStatus | 'all'
  page?: number
  limit?: number
}

export interface NoteListResponse {
  data: NoteSummary[]
  meta: { page: number; limit: number; total: number }
}

export interface NoteInput {
  title: string
  content: NoteDocument
}

export interface NotePatch {
  title?: string
  content?: NoteDocument
  tags?: string[]
  status?: NoteStatus
  isPinned?: boolean
}

export async function listNotes(query: NoteListQuery = {}): Promise<NoteListResponse> {
  const params = new URLSearchParams()
  if (query.status) {
    params.set('status', query.status)
  }
  if (query.page) {
    params.set('page', String(query.page))
  }
  if (query.limit) {
    params.set('limit', String(query.limit))
  }
  const suffix = params.toString()
  return apiFetch<NoteListResponse>(suffix ? `/api/notes?${suffix}` : '/api/notes')
}

export async function fetchNote(id: string): Promise<Note> {
  const response = await apiFetch<{ note: Note }>(`/api/notes/${id}`)
  return response.note
}

export async function createNote(input: NoteInput): Promise<Note> {
  const response = await apiFetch<{ note: Note }>('/api/notes', { method: 'POST', body: input })
  return response.note
}

export async function updateNote(id: string, patch: NotePatch): Promise<Note> {
  const response = await apiFetch<{ note: Note }>(`/api/notes/${id}`, { method: 'PATCH', body: patch })
  return response.note
}

export async function deleteNote(id: string): Promise<void> {
  await apiFetch<void>(`/api/notes/${id}`, { method: 'DELETE' })
}
