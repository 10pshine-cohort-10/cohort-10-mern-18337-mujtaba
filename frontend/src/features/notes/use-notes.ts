import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createNote, deleteNote, fetchNote, listNotes, updateNote } from './notes.api'
import type { NoteInput, NoteListQuery, NotePatch } from './notes.api'

export const notesKeys = {
  all: ['notes'] as const,
  list: (query: NoteListQuery) => ['notes', 'list', query] as const,
  detail: (id: string) => ['notes', 'detail', id] as const,
}

export function useNotes(query: NoteListQuery) {
  return useQuery({
    queryKey: notesKeys.list(query),
    queryFn: () => listNotes(query),
  })
}

export function useNote(id: string | undefined) {
  return useQuery({
    queryKey: notesKeys.detail(id ?? ''),
    queryFn: () => fetchNote(id ?? ''),
    enabled: Boolean(id),
  })
}

// every write refreshes the lists and the open note, since a change
// affects both the dashboard and the editor that is showing it.
// the promise is returned, so the write only counts as finished once that refresh is
function useRefreshNotes() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: notesKeys.all })
}

export function useCreateNote() {
  const refreshNotes = useRefreshNotes()
  return useMutation({
    mutationFn: (input: NoteInput) => createNote(input),
    onSuccess: refreshNotes,
  })
}

export function useUpdateNote() {
  const refreshNotes = useRefreshNotes()
  return useMutation({
    mutationFn: (variables: { id: string; patch: NotePatch }) => updateNote(variables.id, variables.patch),
    onSuccess: refreshNotes,
  })
}

export function useDeleteNote() {
  const refreshNotes = useRefreshNotes()
  return useMutation({
    mutationFn: (id: string) => deleteNote(id),
    onSuccess: refreshNotes,
  })
}
