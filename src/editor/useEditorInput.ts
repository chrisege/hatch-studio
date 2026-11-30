import { useEffect, type RefObject } from 'react'
import type { Tool } from '@/canvas/Drawing'
import { artworkMimeType, copyArtwork, pasteArtwork, readArtwork } from '@/document/clipboard'
import type useEditorDocument from './useEditorDocument'
import { tools, type EditorView } from './tools'

const newId = () => crypto.randomUUID()

export default function useEditorInput(
  { document, selection, stack, chosen, undo, redo, move, remove, update }: ReturnType<typeof useEditorDocument>,
  { activeView, tool, chooseTool, switchView, drawingKeys }: {
    activeView: EditorView
    tool: Tool
    chooseTool: (tool: Tool) => void
    switchView: (view: EditorView) => void
    drawingKeys: RefObject<((key: string) => boolean) | null>
  },
) {
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      const element = event.target as Element
      const key = event.key.toLowerCase()
      if ((event.metaKey || event.ctrlKey) && (key === 'z' || key === 'y')) {
        if (element?.closest?.('input, textarea, [contenteditable]')) return
        event.preventDefault()
        if (key === 'y' || event.shiftKey) redo()
        else undo()
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (element?.closest?.('input, textarea, button, select, [contenteditable], [role="slider"], [role="option"]')) return
      if (tool !== 'edit' && (activeView !== 'Preview' || tool !== 'select') && drawingKeys.current?.(event.key)) {
        event.preventDefault()
        return
      }
      if (key === 'escape' && tool === 'edit') {
        chooseTool('select')
        return
      }
      if (tool !== 'edit' && selection.length && (key === 'backspace' || key === 'delete')) {
        event.preventDefault()
        remove()
        return
      }
      const direction = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key]
      if (activeView === 'Preview' && tool === 'select' && selection.length && direction) {
        event.preventDefault()
        const step = event.shiftKey ? 10 : 1
        move(selection, direction[0] * step, direction[1] * step)
        return
      }
      const item = tools.find(item => item.shortcut.toLowerCase() === key)
      if (item) chooseTool(item.id)
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })

  useEffect(() => {
    function nativeClipboard(event: ClipboardEvent) {
      const target = event.target as Element | null
      return event.defaultPrevented || target?.closest?.('input, textarea, select, [contenteditable], [role="dialog"]')
    }

    function copy(event: ClipboardEvent) {
      if (nativeClipboard(event) || !chosen.length || !event.clipboardData || window.getSelection()?.toString()) return
      const payload = copyArtwork(document, chosen)
      event.clipboardData.setData('text/plain', payload)
      event.clipboardData.setData(artworkMimeType, payload)
      event.preventDefault()
    }

    function paste(event: ClipboardEvent) {
      if (nativeClipboard(event) || !event.clipboardData) return
      const source = readArtwork(event.clipboardData.getData(artworkMimeType))
        ?? readArtwork(event.clipboardData.getData('text/plain'))
      if (!source) return
      const result = pasteArtwork(document, source, stack ?? document.items, newId)
      event.preventDefault()
      update(current => current === document ? result.document : current, false, result.selection)
      switchView('Preview')
    }

    window.addEventListener('copy', copy)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('copy', copy)
      window.removeEventListener('paste', paste)
    }
  })
}
