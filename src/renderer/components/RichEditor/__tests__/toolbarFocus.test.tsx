import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { t } from 'i18next'
import type { RefObject } from 'react'
import { describe, expect, it, vi } from 'vitest'

import type { RichEditorRef } from '../types'

vi.mock('@renderer/hooks/useCodeStyle', () => ({
  useCodeStyle: () => ({ activeCodeTheme: 'one-light' })
}))

import RichEditor from '../RichEditor'

// jsdom has no Range layout; ProseMirror measures the selection when Tab focuses the editor body.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList
Range.prototype.getBoundingClientRect = () => new DOMRect()

describe('RichEditor toolbar focus', () => {
  it('keeps focus and emits markdown when bold is pressed', () => {
    const editorRef: RefObject<RichEditorRef | null> = { current: null }
    const changes: string[] = []
    const { container } = render(
      <RichEditor
        ref={editorRef}
        initialContent="hello world"
        autoFocus={false}
        ariaLabel="Content"
        onMarkdownChange={(markdown) => changes.push(markdown)}
      />
    )
    const editingSurface = container.querySelector<HTMLElement>('[contenteditable="true"]')!
    const boldButton = screen.getByRole('button', { name: t('richEditor.toolbar.bold') })

    act(() => editingSurface.focus())
    act(() => editorRef.current?.executeCommand('setTextSelection', { from: 1, to: 6 }))
    expect(editingSurface).toHaveFocus()

    // jsdom does not move focus on mousedown; browsers focus the button unless the press is prevented.
    const moveFocus = (event: MouseEvent) => {
      if (!event.defaultPrevented && event.target instanceof HTMLElement) event.target.focus()
    }
    document.addEventListener('mousedown', moveFocus)
    try {
      fireEvent.mouseDown(boldButton)
      fireEvent.click(boldButton)
    } finally {
      document.removeEventListener('mousedown', moveFocus)
    }

    expect(changes).toContain('**hello** world')
    expect(editingSurface).toHaveFocus()
  })

  it('is a single Tab stop between the field before it and the editor body', async () => {
    const user = userEvent.setup()
    render(
      <>
        <input aria-label="Title" />
        <RichEditor initialContent="hello world" autoFocus={false} ariaLabel="Content" />
      </>
    )
    const editingSurface = screen.getByLabelText('Content')
    const bold = screen.getByRole('button', { name: t('richEditor.toolbar.bold') })

    act(() => screen.getByRole('textbox', { name: 'Title' }).focus())
    await user.tab()
    expect(bold).toHaveFocus()
    await user.tab()
    expect(editingSurface).toHaveFocus()
    await user.tab({ shift: true })
    expect(bold).toHaveFocus()
    expect(screen.getByRole('toolbar', { name: t('richEditor.toolbar.label') })).toContainElement(bold)
  })

  it('moves between enabled buttons with the arrow, Home and End keys', async () => {
    const user = userEvent.setup()
    render(<RichEditor initialContent="hello world" autoFocus={false} ariaLabel="Content" />)
    const editingSurface = screen.getByLabelText('Content')
    const bold = screen.getByRole('button', { name: t('richEditor.toolbar.bold') })
    const italic = screen.getByRole('button', { name: t('richEditor.toolbar.italic') })
    const link = screen.getByRole('button', { name: t('richEditor.toolbar.link') })

    act(() => bold.focus())
    await user.keyboard('{ArrowRight}')
    expect(italic).toHaveFocus()
    await user.keyboard('{ArrowLeft}{ArrowLeft}')
    // Undo and Redo are disabled with no history, so the last enabled button is Link.
    expect(link).toHaveFocus()
    await user.keyboard('{Home}')
    expect(bold).toHaveFocus()
    await user.keyboard('{End}')
    expect(link).toHaveFocus()

    // Tab leaves for the body, and Shift+Tab re-enters on the button that last had focus.
    await user.tab()
    expect(editingSurface).toHaveFocus()
    await user.tab({ shift: true })
    expect(link).toHaveFocus()
  })

  it('keeps an open formula editor out of the toolbar group', async () => {
    const user = userEvent.setup()
    render(<RichEditor initialContent="hello world" autoFocus={false} ariaLabel="Content" />)
    const toolbar = screen.getByRole('toolbar', { name: t('richEditor.toolbar.label') })
    const bold = screen.getByRole('button', { name: t('richEditor.toolbar.bold') })

    act(() => {
      window.dispatchEvent(
        new CustomEvent('openMathDialog', { detail: { defaultValue: '', onSubmit: vi.fn(), onFormulaChange: vi.fn() } })
      )
    })
    const formula = await screen.findByPlaceholderText(t('richEditor.math.placeholder'))
    expect(formula).toHaveFocus()
    expect(toolbar).not.toContainElement(formula)

    // From the formula editor, Shift+Tab passes through the toolbar's single stop and then leaves it.
    await user.tab({ shift: true })
    expect(bold).toHaveFocus()
    await user.tab({ shift: true })
    expect(toolbar).not.toContainElement(document.activeElement as HTMLElement)
  })
})
