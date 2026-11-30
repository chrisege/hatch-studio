import { expect, test } from 'bun:test'
import { fireEvent, render, screen } from '@testing-library/react'
import App from '@/App'
import { exportDocument } from '@/document/document'
import { artwork, button, click, registerEditorTestHooks, savedDocument } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

test('duplicates, reorders, groups, hides, and deletes layers while retaining undo history', () => {
  render(<App />)
  click('Duplicate selection')
  expect(savedDocument().items.map(item => item.name)).toEqual(['Shape 1', 'Shape 1 copy'])
  expect(savedDocument().items[1]).toMatchObject({ position: { x: 20, y: 20 } })
  click('Send backward')
  expect(savedDocument().items.map(item => item.name)).toEqual(['Shape 1 copy', 'Shape 1'])
  click('Bring forward')
  expect(savedDocument().items.map(item => item.name)).toEqual(['Shape 1', 'Shape 1 copy'])
  fireEvent.click(button('Shape 1'), { shiftKey: true })
  click('Group selection')
  expect(savedDocument().items).toMatchObject([{ kind: 'group', children: [{ name: 'Shape 1' }, { name: 'Shape 1 copy' }] }])
  const name = screen.getByRole('textbox', { name: 'Layer name' })
  name.focus()
  fireEvent.change(name, { target: { value: 'Pair' } })
  fireEvent.keyDown(name, { key: 'Enter' })
  click('Hide Pair')
  expect(artwork().querySelectorAll('clipPath')).toHaveLength(0)
  expect(exportDocument(savedDocument())).not.toContain('clipPath')
  click('Show Pair')
  click('Ungroup selection')
  expect(savedDocument().items.map(item => item.name)).toEqual(['Shape 1', 'Shape 1 copy'])
  click('Delete selection')
  expect(savedDocument().items).toEqual([])
  click('Undo')
  expect(artwork().querySelectorAll('clipPath')).toHaveLength(2)
  click('Undo')
  expect(savedDocument().items[0]).toMatchObject({ kind: 'group', name: 'Pair' })
})

test('moves selected shapes with pointer capture and keyboard nudges', () => {
  render(<App />)
  const svg = artwork() as unknown as SVGSVGElement
  Object.defineProperty(svg, 'getScreenCTM', { value: () => new DOMMatrix() })
  const hit = svg.querySelector('[data-hit]')!
  fireEvent.pointerDown(hit, { pointerId: 6, button: 0, clientX: 200, clientY: 250 })
  fireEvent.pointerMove(svg, { pointerId: 6, clientX: 221, clientY: 282 })
  expect(savedDocument().items[0]).toMatchObject({ position: { x: 0, y: 0 } })
  fireEvent.pointerUp(svg, { pointerId: 6, clientX: 221, clientY: 282 })
  expect(savedDocument().items[0]).toMatchObject({ position: { x: 21, y: 32 } })
  fireEvent.keyDown(svg, { key: 'ArrowLeft', shiftKey: true })
  expect(savedDocument().items[0]).toMatchObject({ position: { x: 11, y: 32 } })
  click('Undo')
  expect(savedDocument().items[0]).toMatchObject({ position: { x: 21, y: 32 } })
  fireEvent.pointerDown(hit, { pointerId: 7, button: 0, clientX: 200, clientY: 250 })
  fireEvent.pointerMove(svg, { pointerId: 7, clientX: 230, clientY: 281 })
  fireEvent.pointerCancel(svg, { pointerId: 7 })
  expect(savedDocument().items[0]).toMatchObject({ position: { x: 21, y: 32 } })
  fireEvent.pointerDown(svg, { button: 0 })
  expect(screen.getByText('Select a shape to edit its hatch effects.')).toBeTruthy()
})
