import { Link } from 'react-router-dom'
import type { NoteSummary } from './notes.api'

export interface NoteCardProps {
  note: NoteSummary
  busy: boolean
  onTogglePin: (note: NoteSummary) => void
  onDelete: (note: NoteSummary) => void
}

function formatRelativeTime(iso: string): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) {
    return ''
  }
  const minutes = Math.round((Date.now() - then) / 60_000)
  if (minutes < 1) {
    return 'just now'
  }
  if (minutes < 60) {
    return `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  }
  const hours = Math.round(minutes / 60)
  if (hours < 24) {
    return `${hours} hour${hours === 1 ? '' : 's'} ago`
  }
  const days = Math.round(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

export function NoteCard({ note, busy, onTogglePin, onDelete }: NoteCardProps) {
  return (
    <article
      className={`flex h-full flex-col rounded-lg border bg-white p-4 shadow-sm ${
        note.isPinned ? 'border-slate-400' : 'border-slate-200'
      }`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <h2 className="min-w-0 break-words font-semibold">
          <Link to={`/notes/${note.id}`} className="hover:underline">
            {note.title}
          </Link>
        </h2>
        {/* a toggle keeps one name, the pressed state already says whether it is pinned */}
        <button
          type="button"
          onClick={() => onTogglePin(note)}
          disabled={busy}
          aria-pressed={note.isPinned}
          aria-label="pin note"
          className="shrink-0 rounded px-2 py-1 text-sm text-slate-500 hover:text-slate-900 disabled:opacity-50"
        >
          {note.isPinned ? 'pinned' : 'pin'}
        </button>
      </div>
      <p className="mb-4 line-clamp-3 flex-1 text-sm text-slate-600">{note.excerpt || 'empty note'}</p>
      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
        <span>updated {formatRelativeTime(note.updatedAt)}</span>
        <button
          type="button"
          onClick={() => onDelete(note)}
          disabled={busy}
          aria-label={`delete ${note.title}`}
          className="rounded px-2 py-1 text-red-700 hover:underline disabled:opacity-50"
        >
          delete
        </button>
      </div>
    </article>
  )
}
