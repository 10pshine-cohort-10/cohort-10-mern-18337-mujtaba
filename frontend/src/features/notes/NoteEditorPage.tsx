import { useEffect, useRef, useState } from 'react'
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom'
import { EMPTY_NOTE_DOCUMENT, NoteEditor } from './NoteEditor'
import type { NoteDocument } from './notes.api'
import { useCreateNote, useNote, useUpdateNote } from './use-notes'

// the editor registers itself here while it holds unsaved work, so exits that
// bypass it (such as logging out) can ask before throwing the draft away
const dirtyChecks = new Set<() => boolean>()

export function registerDirtyForm(isDirty: () => boolean): () => void {
  dirtyChecks.add(isDirty)
  return () => {
    dirtyChecks.delete(isDirty)
  }
}

export function anyDirtyForm(): boolean {
  for (const isDirty of dirtyChecks) {
    if (isDirty()) {
      return true
    }
  }
  return false
}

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
      noteTitle=""
      noteContent={EMPTY_NOTE_DOCUMENT}
      saveLabel="create note"
    />
  )
}

function EditNote() {
  const { id } = useParams()
  const noteQuery = useNote(id)

  // a loaded note stays on screen even if a later refresh fails, so an open
  // draft survives a network blip. the error page is only for having nothing to show
  if (noteQuery.data) {
    const note = noteQuery.data
    return (
      <EditorForm
        key={note.id}
        heading="edit note"
        noteId={note.id}
        noteTitle={note.title}
        noteContent={note.content}
        saveLabel="save note"
        refetchFailed={noteQuery.isError}
      />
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

  return (
    <p role="status" className="text-slate-600">
      loading your note...
    </p>
  )
}

interface EditorFormProps {
  heading: string
  noteId: string | undefined
  // the latest version from the server
  noteTitle: string
  noteContent: NoteDocument
  saveLabel: string
  refetchFailed?: boolean
}

function EditorForm({ heading, noteId, noteTitle, noteContent, saveLabel, refetchFailed = false }: EditorFormProps) {
  const navigate = useNavigate()
  const [title, setTitle] = useState(noteTitle)
  const [content, setContent] = useState(noteContent)
  const [titleEdited, setTitleEdited] = useState(false)
  const [contentEdited, setContentEdited] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const createNote = useCreateNote()
  const updateNote = useUpdateNote()
  const saving = createNote.isPending || updateNote.isPending
  const isDirty = titleEdited || contentEdited


  // when a newer version of the note arrives, fields the user has not touched
  // follow it. edited fields keep the draft, so nothing typed is replaced
  useEffect(() => {
    if (!titleEdited) {
      setTitle(noteTitle)
    }
  }, [noteTitle, titleEdited])

  useEffect(() => {
    if (!contentEdited) {
      setContent(noteContent)
    }
  }, [noteContent, contentEdited])

  // the blocker callback closes over the dirty state of one render. after a
  // successful save the form is clean at once, so leaving is not blocked
  const dirtyRef = useRef(false)
  dirtyRef.current = isDirty
  const unregisterDirty = useRef(registerDirtyForm(() => dirtyRef.current))
  useEffect(() => unregisterDirty.current, [])

  // warn before any in-app navigation, such as the header link or the back
  // button, throws away unsaved changes. closing the tab is handled below
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirtyRef.current && currentLocation.pathname !== nextLocation.pathname,
  )

  useEffect(() => {
    if (blocker.state !== 'blocked') {
      return
    }
    if (window.confirm('discard your unsaved changes?')) {
      blocker.proceed()
    } else {
      blocker.reset()
    }
  }, [blocker])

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
    setTitleEdited(true)
  }

  function handleContentChange(value: NoteDocument): void {
    setContent(value)
    setContentEdited(true)
  }

  async function handleSave(): Promise<void> {
    setSaveFailed(false)
    try {
      if (noteId) {
        await updateNote.mutateAsync({ id: noteId, patch: { title: title.trim(), content } })
      } else {
        await createNote.mutateAsync({ title: title.trim(), content })
      }
      dirtyRef.current = false
      unregisterDirty.current()
      navigate('/', { replace: true })
    } catch {
      setSaveFailed(true)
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

      {refetchFailed ? (
        <p role="status" className="mb-4 rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">
          this note could not be refreshed, you are editing the last loaded version
        </p>
      ) : null}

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
          disabled={saving}
          className="w-full rounded border border-slate-300 px-3 py-2 focus:border-slate-500 focus:outline-none disabled:opacity-60"
        />
      </div>

      <div className="mb-4">
        <span className="mb-1 block text-sm font-medium">content</span>
        <NoteEditor content={content} onChange={handleContentChange} readOnly={saving} />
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
          onClick={() => navigate('/')}
          disabled={saving}
          className="rounded border border-slate-300 px-4 py-2 hover:bg-slate-100 disabled:opacity-50"
        >
          cancel
        </button>
      </div>
    </form>
  )
}
