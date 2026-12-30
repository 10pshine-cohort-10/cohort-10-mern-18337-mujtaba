import '@testing-library/jest-dom'
import { useState } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Editor } from '@tiptap/react'
import { NoteEditor } from './NoteEditor'
import type { NoteDocument } from './notes.api'

const initialDocument: NoteDocument = {
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hello' }] }],
}

interface EditorHandle {
  editor: Editor | null
}

async function renderEditor(content: NoteDocument = initialDocument) {
  const handle: EditorHandle = { editor: null }
  const onChange = jest.fn()
  const view = render(
    <NoteEditor content={content} onChange={onChange} onEditorReady={(editor) => (handle.editor = editor)} />,
  )
  await waitFor(() => {
    expect(handle.editor).not.toBeNull()
  })
  return { editor: handle.editor as Editor, onChange, view }
}

// the way the note page uses the editor: the document is state that the
// editor's own changes are fed back into
function StatefulEditor({ onEditorReady }: { onEditorReady: (editor: Editor) => void }) {
  const [content, setContent] = useState<NoteDocument>(initialDocument)
  return <NoteEditor content={content} onChange={setContent} onEditorReady={onEditorReady} />
}

describe('note editor', () => {
  it('shows the toolbar, the existing content and no available undo', async () => {
    const { editor } = await renderEditor()

    expect(screen.getByLabelText('note content')).toHaveTextContent('hello')
    for (const label of ['bold', 'italic', 'heading 1', 'bullet list', 'undo', 'redo', 'link']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'undo' })).toBeDisabled()
    expect(editor.can().undo()).toBe(false)
  })

  it('reports the new document whenever the content changes', async () => {
    const { editor, onChange } = await renderEditor()

    act(() => {
      editor.commands.insertContent(' world')
    })

    expect(onChange).toHaveBeenCalled()
    const document = onChange.mock.calls[onChange.mock.calls.length - 1]?.[0] as NoteDocument
    expect(document.type).toBe('doc')
    expect(JSON.stringify(document)).toContain('world')
  })

  it('applies bold to the selected text and shows it as pressed', async () => {
    const user = userEvent.setup()
    const { editor } = await renderEditor()
    act(() => {
      editor.commands.selectAll()
    })

    await user.click(screen.getByRole('button', { name: 'bold' }))

    expect(editor.isActive('bold')).toBe(true)
    expect(screen.getByRole('button', { name: 'bold' })).toHaveAttribute('aria-pressed', 'true')
    expect(editor.getHTML()).toContain('<strong>hello</strong>')
  })

  it('undoes and redoes a change', async () => {
    const user = userEvent.setup()
    const { editor } = await renderEditor()
    act(() => {
      editor.commands.insertContent(' world')
    })

    const undo = screen.getByRole('button', { name: 'undo' })
    expect(undo).toBeEnabled()
    await user.click(undo)
    expect(editor.getText()).toBe('hello')

    const redo = screen.getByRole('button', { name: 'redo' })
    expect(redo).toBeEnabled()
    await user.click(redo)
    expect(editor.getText()).toContain('world')
  })

  it('adds a link with the address from the prompt', async () => {
    const user = userEvent.setup()
    const { editor } = await renderEditor()
    act(() => {
      editor.commands.selectAll()
    })
    jest.spyOn(window, 'prompt').mockReturnValueOnce('https://example.com')

    await user.click(screen.getByRole('button', { name: 'link' }))

    expect(editor.getHTML()).toContain('href="https://example.com"')
  })

  it('does not offer underline, which the server rejects', async () => {
    await renderEditor()

    expect(screen.queryByRole('button', { name: 'underline' })).not.toBeInTheDocument()
  })

  it('shows a newer version of the content when it arrives', async () => {
    const { editor, view, onChange } = await renderEditor()
    onChange.mockClear()

    const newer: NoteDocument = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'changed on the server' }] }],
    }
    view.rerender(<NoteEditor content={newer} onChange={onChange} />)

    expect(editor.getText()).toBe('changed on the server')
    // adopting server content is not a user edit, so nothing is reported back
    expect(onChange).not.toHaveBeenCalled()
  })

  it('leaves the cursor alone when fed back the content it just produced', async () => {
    const handle: EditorHandle = { editor: null }
    render(<StatefulEditor onEditorReady={(editor) => (handle.editor = editor)} />)
    await waitFor(() => {
      expect(handle.editor).not.toBeNull()
    })
    const editor = handle.editor as Editor
    act(() => {
      editor.commands.focus('end')
    })

    // each edit is fed back through the parent, which re-renders the editor
    await act(async () => {
      editor.commands.insertContent(' world')
    })
    const cursorAfterTyping = editor.state.selection.from

    await act(async () => {
      editor.commands.insertContent('!')
    })

    expect(editor.getText()).toBe('hello world!')
    expect(editor.state.selection.from).toBe(cursorAfterTyping + 1)
  })

  it('reports no change when it is only mounted, locked or unlocked', async () => {
    const { editor, view, onChange } = await renderEditor()
    await act(async () => {
      editor.setEditable(false)
      editor.setEditable(true)
    })

    expect(onChange).not.toHaveBeenCalled()
    view.rerender(<NoteEditor content={initialDocument} onChange={onChange} readOnly />)
    view.rerender(<NoteEditor content={initialDocument} onChange={onChange} />)

    expect(onChange).not.toHaveBeenCalled()
  })

  it('can be locked while a save is in flight', async () => {
    const { editor, view, onChange } = await renderEditor()

    view.rerender(<NoteEditor content={initialDocument} onChange={onChange} readOnly />)

    expect(editor.isEditable).toBe(false)
    expect(screen.getByRole('button', { name: 'bold' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'link' })).toBeDisabled()
  })
})
