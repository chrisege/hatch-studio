/**
 * @file Exercises the editor’s native clipboard event handling and undo after paste.
 */

import { expect, test } from 'bun:test'
import { fireEvent, render } from '@testing-library/react'
import App from '@/App'
import { type ShapeItem } from '@/document/document'
import { artworkMimeType } from '@/document/clipboard'
import { artwork, button, click, projectName, registerEditorTestHooks, savedDocument } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

test('copies and pastes selected artwork with a fresh ID and undoes the paste in one step', () => {
  render(<App />)
  click('Dot')
  const clipboardData = new DataTransfer()
  const svg = artwork()
  expect(fireEvent.copy(svg, { clipboardData })).toBe(false)
  expect(clipboardData.getData(artworkMimeType)).toContain('hatch-studio-items')
  expect(fireEvent.paste(svg, { clipboardData })).toBe(false)
  const [original, copy] = savedDocument().items as ShapeItem[]
  expect(copy).toMatchObject({ name: 'Shape 1 copy', position: { x: 20, y: 20 }, hatch: original.hatch })
  expect(copy.id).not.toBe(original.id)
  expect(button('Shape 1 copy').getAttribute('aria-pressed')).toBe('true')
  click('Undo')
  expect(savedDocument().items).toHaveLength(1)
  click('Redo')
  expect(savedDocument().items).toHaveLength(2)
})

test('pastes clipboard artwork into another project and leaves input and foreign clipboard text alone', () => {
  render(<App />)
  const clipboardData = new DataTransfer()
  const input = projectName()
  clipboardData.setData('text/plain', 'plain user text')
  expect(fireEvent.copy(input, { clipboardData })).toBe(true)
  expect(clipboardData.getData('text/plain')).toBe('plain user text')
  expect(fireEvent.paste(artwork(), { clipboardData })).toBe(true)
  fireEvent.copy(artwork(), { clipboardData })
  expect(fireEvent.paste(input, { clipboardData })).toBe(true)
  expect(savedDocument().items).toHaveLength(1)
  const plainOnly = new DataTransfer()
  plainOnly.setData('text/plain', clipboardData.getData('text/plain'))
  click('New project')
  expect(fireEvent.paste(artwork(), { clipboardData: plainOnly })).toBe(false)
  expect(savedDocument().items).toMatchObject([{ name: 'Shape 1 copy' }])
})
