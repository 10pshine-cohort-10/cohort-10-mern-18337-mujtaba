import { EditorContent, useEditor } from '@tiptap/react'
import type { Editor } from '@tiptap/react'
import Placeholder from '@tiptap/extension-placeholder'
import StarterKit from '@tiptap/starter-kit'
import type { NoteDocument } from './notes.api'

export interface NoteEditorProps {
  initialContent: NoteDocument
  onChange: (content: NoteDocument) => void
  onEditorReady?: (editor: Editor) => void
}

export const EMPTY_NOTE_DOCUMENT: NoteDocument = { type: 'doc', content: [{ type: 'paragraph' }] }

interface ToolbarAction {
  label: string
  active: boolean
  disabled: boolean
  run: () => void
}

// underline is switched off below because the server does not accept it
function toolbarActions(editor: Editor): ToolbarAction[] {
  const chain = () => editor.chain().focus()
  return [
    {
      label: 'bold',
      active: editor.isActive('bold'),
      disabled: !editor.can().toggleBold(),
      run: () => chain().toggleBold().run(),
    },
    {
      label: 'italic',
      active: editor.isActive('italic'),
      disabled: !editor.can().toggleItalic(),
      run: () => chain().toggleItalic().run(),
    },
    {
      label: 'strike',
      active: editor.isActive('strike'),
      disabled: !editor.can().toggleStrike(),
      run: () => chain().toggleStrike().run(),
    },
    {
      label: 'code',
      active: editor.isActive('code'),
      disabled: !editor.can().toggleCode(),
      run: () => chain().toggleCode().run(),
    },
    {
      label: 'heading 1',
      active: editor.isActive('heading', { level: 1 }),
      disabled: !editor.can().toggleHeading({ level: 1 }),
      run: () => chain().toggleHeading({ level: 1 }).run(),
    },
    {
      label: 'heading 2',
      active: editor.isActive('heading', { level: 2 }),
      disabled: !editor.can().toggleHeading({ level: 2 }),
      run: () => chain().toggleHeading({ level: 2 }).run(),
    },
    {
      label: 'bullet list',
      active: editor.isActive('bulletList'),
      disabled: !editor.can().toggleBulletList(),
      run: () => chain().toggleBulletList().run(),
    },
    {
      label: 'numbered list',
      active: editor.isActive('orderedList'),
      disabled: !editor.can().toggleOrderedList(),
      run: () => chain().toggleOrderedList().run(),
    },
    {
      label: 'quote',
      active: editor.isActive('blockquote'),
      disabled: !editor.can().toggleBlockquote(),
      run: () => chain().toggleBlockquote().run(),
    },
    {
      label: 'code block',
      active: editor.isActive('codeBlock'),
      disabled: !editor.can().toggleCodeBlock(),
      run: () => chain().toggleCodeBlock().run(),
    },
    {
      label: 'divider',
      active: false,
      disabled: !editor.can().setHorizontalRule(),
      run: () => chain().setHorizontalRule().run(),
    },
    {
      label: 'undo',
      active: false,
      disabled: !editor.can().undo(),
      run: () => chain().undo().run(),
    },
    {
      label: 'redo',
      active: false,
      disabled: !editor.can().redo(),
      run: () => chain().redo().run(),
    },
  ]
}

function addLink(editor: Editor): void {
  const href = window.prompt('link address', 'https://')
  if (!href) {
    return
  }
  try {
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
  } catch {
    window.alert('that link address cannot be used')
  }
}

export function NoteEditor({ initialContent, onChange, onEditorReady }: NoteEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        underline: false,
        link: {
          openOnClick: false,
          HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' },
        },
      }),
      Placeholder.configure({ placeholder: 'start writing...' }),
    ],
    content: initialContent,
    editorProps: { attributes: { class: 'tiptap', 'aria-label': 'note content' } },
    // the toolbar reads the active marks, so it has to render on every change
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor: current }) => onChange(current.getJSON() as NoteDocument),
    onCreate: ({ editor: current }) => onEditorReady?.(current),
  })

  if (!editor) {
    return null
  }

  const buttonClass = 'rounded border border-slate-300 px-2 py-1 text-sm hover:bg-slate-100 disabled:opacity-40'

  return (
    <div>
      <div role="toolbar" aria-label="formatting" className="mb-2 flex flex-wrap gap-1">
        {toolbarActions(editor).map((action) => (
          <button
            key={action.label}
            type="button"
            aria-pressed={action.active}
            disabled={action.disabled}
            onClick={action.run}
            className={`${buttonClass} ${action.active ? 'bg-slate-200' : ''}`}
          >
            {action.label}
          </button>
        ))}
        <button type="button" onClick={() => addLink(editor)} className={buttonClass}>
          link
        </button>
      </div>
      <EditorContent editor={editor} />
    </div>
  )
}
