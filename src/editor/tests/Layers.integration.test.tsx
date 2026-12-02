/**
 * @file Exercises layer tree operations, selection, movement, and live snapping through the editor.
 */

import { expect, test } from 'bun:test'
import { fireEvent, render, screen } from '@testing-library/react'
import App from '@/App'
import { exportDocument } from '@/document/document'
import { artwork, button, click, drawRectangle, registerEditorTestHooks, savedDocument } from '@/editor/tests/editor-fixtures'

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
  expect(screen.queryByRole('heading', { name: 'Hatch effects' })).toBeNull()
})

test('previews both alignment guides, commits the snapped move once, and allows an Alt drag to bypass snapping', () => {
  render(<App />)
  click('New project')
  drawRectangle([100, 100], [150, 150])
  drawRectangle([20, 210], [50, 240])
  const svg = artwork() as unknown as SVGSVGElement
  Object.defineProperty(svg, 'getScreenCTM', { value: () => new DOMMatrix() })
  const hit = () => svg.querySelectorAll('[data-hit]')[1]
  const position = () => savedDocument().items[1]
  const guides = () => [...svg.querySelectorAll('.alignment-guide')]
  fireEvent.pointerDown(hit(), { pointerId: 1, button: 0, clientX: 30, clientY: 220 })
  fireEvent.pointerMove(svg, { pointerId: 1, clientX: 77, clientY: 122 })
  expect(guides().map(line => [line.getAttribute('x1'), line.getAttribute('y1')])).toEqual([['100', '94'], ['64', '125']])
  expect(position()).toMatchObject({ position: { x: 0, y: 0 } })
  fireEvent.pointerUp(svg, { pointerId: 1, clientX: 77, clientY: 122 })
  expect(guides()).toHaveLength(0)
  expect(position()).toMatchObject({ position: { x: 50, y: -100 } })
  click('Undo')
  expect(position()).toMatchObject({ position: { x: 0, y: 0 } })

  fireEvent.pointerDown(hit(), { pointerId: 2, button: 0, clientX: 30, clientY: 220, altKey: true })
  fireEvent.pointerMove(svg, { pointerId: 2, clientX: 77, clientY: 122, altKey: true })
  expect(guides()).toHaveLength(0)
  fireEvent.pointerUp(svg, { pointerId: 2, clientX: 77, clientY: 122, altKey: true })
  expect(position()).toMatchObject({ position: { x: 47, y: -98 } })

  fireEvent.pointerDown(hit(), { pointerId: 3, button: 0, clientX: 80, clientY: 122 })
  fireEvent.pointerMove(svg, { pointerId: 3, clientX: 82, clientY: 123 })
  expect(guides()).toHaveLength(2)
  fireEvent.pointerCancel(svg, { pointerId: 3 })
  expect(guides()).toHaveLength(0)
  expect(position()).toMatchObject({ position: { x: 47, y: -98 } })
})
