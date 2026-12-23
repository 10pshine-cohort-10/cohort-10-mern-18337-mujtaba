import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { EMPTY_NOTE_DOCUMENT, NoteEditor } from './NoteEditor'
import type { NoteDocument } from './notes.api'
import { useCreateNote, useNote, useUpdateNote } from './use-notes'

export interface NoteEditorPageProps {
  mode: 'create' | 'edit'
}

export function NoteEditorPage({ mode }: NoteEditorPageProps) {
  return mode === 'create' ? <CreateNote /> : <EditNote />
}

function CreateNote() {
  return (
    <EditorForm
      heading="new note"
      noteId={undefined}
      initialTitle=""
      initialContent={EMPTY_NOTE_DOCUMENT}
      saveLabel="create note"
    />
  )
}

function EditNote() {
  const { id } = useParams()
  const noteQuery = useNote(id)

  if (noteQuery.isPending) {
    return (
      <p role="status" className="text-slate-600">
        loading your note...
      </p>
    )
  }

  if (noteQuery.isError) {
    return (
      <div role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
        <p className="mb-2">could not load this note. it may have been deleted.</p>
        <Link to="/" className="underline">
          back to your notes
        </Link>
      </div>
    )
  }

  const note = noteQuery.data
  return (
    <EditorForm
      key={note.id}
      heading="edit note"
      noteId={note.id}
      initialTitle={note.title}
      initialContent={note.content}
      saveLabel="save note"
    />
  )
}

interface EditorFormProps {
  heading: string
  noteId: string | undefined
  initialTitle: string
  initialContent: NoteDocument
  saveLabel: string
}

function EditorForm({ heading, noteId, initialTitle, initialContent, saveLabel }: EditorFormProps) {
  const navigate = useNavigate()
  const [title, setTitle] = useState(initialTitle)
  const [content, setContent] = useState(initialContent)
  const [titleEdited, setTitleEdited] = useState(false)
  const [contentEdited, setContentEdited] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const createNote = useCreateNote()
  const updateNote = useUpdateNote()
  const saving = createNote.isPending || updateNote.isPending
  const isDirty = titleEdited || contentEdited

  // warn before closing the tab with unsaved changes
  useEffect(() => {
    if (!isDirty) {
      return
    }
    function warnBeforeLeaving(event: BeforeUnloadEvent): void {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', warnBeforeLeaving)
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving)
  }, [isDirty])

  function handleTitleChange(value: string): void {
    setTitle(value)
    setTitleEdited(value !== initialTitle)
  }

  function handleContentChange(value: NoteDocument): void {
    setContent(value)
    setContentEdited(JSON.stringify(value) !== JSON.stringify(initialContent))
  }

  async function handleSave(): Promise<void> {
    setSaveFailed(false)
    try {
      if (noteId) {
        await updateNote.mutateAsync({ id: noteId, patch: { title: title.trim(), content } })
      } else {
        await createNote.mutateAsync({ title: title.trim(), content })
      }
      navigate('/', { replace: true })
    } catch {
      setSaveFailed(true)
    }
  }

  function handleCancel(): void {
    const mayLeave = !isDirty || window.confirm('discard your unsaved changes?')
    if (mayLeave) {
      navigate('/')
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void handleSave()
      }}
      className="mx-auto max-w-3xl"
    >
      <h1 className="mb-4 text-2xl font-semibold">{heading}</h1>

      <div className="mb-4">
        <label htmlFor="note-title" className="mb-1 block text-sm font-medium">
          title
        </label>
        <input
          id="note-title"
          type="text"
          value={title}
          onChange={(event) => handleTitleChange(event.target.value)}
          maxLength={200}
          placeholder="Untitled"
          className="w-full rounded border border-slate-300 px-3 py-2 focus:border-slate-500 focus:outline-none"
        />
      </div>

      <div className="mb-4">
        <span className="mb-1 block text-sm font-medium">content</span>
        <NoteEditor initialContent={initialContent} onChange={handleContentChange} />
      </div>

      {saveFailed ? (
        <p role="alert" className="mb-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          the note could not be saved, try again
        </p>
      ) : null}

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded bg-slate-800 px-4 py-2 text-white hover:bg-slate-700 disabled:opacity-50"
        >
          {saving ? 'saving...' : saveLabel}
        </button>
        <button
          type="button"
          onClick={handleCancel}
          disabled={saving}
          className="rounded border border-slate-300 px-4 py-2 hover:bg-slate-100 disabled:opacity-50"
        >
          cancel
        </button>
      </div>
    </form>
  )
}
