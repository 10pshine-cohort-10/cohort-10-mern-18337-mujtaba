import { useState } from 'react'
import { Link } from 'react-router-dom'
import { NoteCard } from './NoteCard'
import type { NoteSummary } from './notes.api'
import { useDeleteNote, useNotes, useUpdateNote } from './use-notes'

const PAGE_SIZE = 12

export function NotesDashboard() {
  const [page, setPage] = useState(1)
  const [actionError, setActionError] = useState<string | null>(null)
  const notesQuery = useNotes({ status: 'active', page, limit: PAGE_SIZE })
  const updateNote = useUpdateNote()
  const deleteNote = useDeleteNote()
  const busy = updateNote.isPending || deleteNote.isPending

  const notes = notesQuery.data?.data ?? []
  const total = notesQuery.data?.meta.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  function handleTogglePin(note: NoteSummary): void {
    setActionError(null)
    updateNote.mutate(
      { id: note.id, patch: { isPinned: !note.isPinned } },
      { onError: () => setActionError('could not update the note, try again') },
    )
  }

  function handleDelete(note: NoteSummary): void {
    const confirmed = window.confirm(`delete "${note.title}"? this cannot be undone.`)
    if (!confirmed) {
      return
    }
    setActionError(null)
    deleteNote.mutate(note.id, { onError: () => setActionError('could not delete the note, try again') })
  }

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">your notes</h1>
          <p className="text-sm text-slate-600">{total === 0 ? 'nothing here yet' : `${total} note${total === 1 ? '' : 's'}`}</p>
        </div>
        <Link
          to="/notes/new"
          className="rounded bg-slate-800 px-4 py-2 text-white hover:bg-slate-700"
        >
          new note
        </Link>
      </div>

      {actionError ? (
        <p role="alert" className="mb-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {actionError}
        </p>
      ) : null}

      {notesQuery.isPending ? (
        <p role="status" className="text-slate-600">
          loading your notes...
        </p>
      ) : null}

      {notesQuery.isError ? (
        <div role="alert" className="mb-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          <p className="mb-2">could not load your notes</p>
          <button
            type="button"
            onClick={() => void notesQuery.refetch()}
            className="rounded border border-red-300 px-3 py-1 hover:bg-red-100"
          >
            try again
          </button>
        </div>
      ) : null}

      {notesQuery.isSuccess && notes.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-slate-600">
          no notes yet. create your first note to get started.
        </p>
      ) : null}

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {notes.map((note) => (
          <li key={note.id}>
            <NoteCard
              note={note}
              busy={busy}
              onTogglePin={handleTogglePin}
              onDelete={handleDelete}
            />
          </li>
        ))}
      </ul>

      {totalPages > 1 ? (
        <nav aria-label="notes pages" className="mt-6 flex items-center justify-center gap-4 text-sm">
          <button
            type="button"
            onClick={() => setPage((current) => current - 1)}
            disabled={page <= 1}
            className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100 disabled:opacity-50"
          >
            previous
          </button>
          <span>
            page {page} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setPage((current) => current + 1)}
            disabled={page >= totalPages}
            className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100 disabled:opacity-50"
          >
            next
          </button>
        </nav>
      ) : null}
    </section>
  )
}
