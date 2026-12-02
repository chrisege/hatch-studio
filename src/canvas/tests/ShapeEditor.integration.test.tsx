/**
 * @file Exercises point and transform handles with the editor’s pointer and keyboard events.
 */

import { expect, spyOn, test } from 'bun:test'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '@/App'
import { exportDocument, type ShapeItem } from '@/document/document'
import { loadTestGeometry, testGeometryFile } from '@/geometry/tests/load-test-geometry'
import { artwork, button, click, drawRectangle, lightProject, registerEditorTestHooks, savedDocument, savedProject } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

function geometryCanvas(name: 'Shape points' | 'Shape transform handles') {
  const svg = screen.getByLabelText(name) as unknown as SVGSVGElement
  if (!Object.hasOwn(svg, 'getScreenCTM')) Object.defineProperty(svg, 'getScreenCTM', { value: () => new DOMMatrix() })
  return svg
}

function dragHandle(canvas: SVGSVGElement, handle: Element, from: [number, number], to: [number, number], shiftKey = false) {
  fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientX: from[0], clientY: from[1] })
  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: to[0], clientY: to[1], shiftKey })
  expect(canvas.querySelector('.geometry-preview')).toBeTruthy()
  fireEvent.pointerUp(canvas, { pointerId: 1, clientX: to[0], clientY: to[1], shiftKey })
}

test('retries the default geometry loader after a failed request', async () => {
  const wasm = await testGeometryFile.arrayBuffer()
  const fetchGeometry = spyOn(globalThis, 'fetch')
    .mockRejectedValueOnce(new Error('Geometry request failed'))
    .mockResolvedValue(new Response(wasm, { headers: { 'Content-Type': 'application/wasm' } }))
  try {
    render(<App />)
    const target = artwork().querySelector('[data-shape-id]')!
    fireEvent.doubleClick(target)
    expect(await screen.findByText('This shape could not be opened for point editing.', { selector: '[role="status"]' })).toBeTruthy()
    expect(fetchGeometry).toHaveBeenCalledTimes(1)
    click('Pointer')
    fireEvent.doubleClick(target)
    expect(await screen.findByRole('button', { name: 'Contour 1 point 1' })).toBeTruthy()
    expect(fetchGeometry.mock.calls.length).toBeGreaterThan(1)
  } finally {
    fetchGeometry.mockRestore()
  }
})

test('double-clicks a placed shape to edit points and undoes the geometry without losing the hatch', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  drawRectangle([100, 120], [260, 200])
  click('Cross')
  const before = savedDocument()
  fireEvent.doubleClick(artwork().querySelectorAll('[data-shape-id]')[1])
  const first = await screen.findByRole('button', { name: 'Contour 1 point 1' })
  expect(button('Edit points').getAttribute('aria-pressed')).toBe('true')
  const editor = geometryCanvas('Shape points')
  dragHandle(editor, first, [100, 120], [125, 140])
  const changed = (savedDocument().items[1] as ShapeItem).hatch
  expect(changed.boundary.path).toBe('M 125 140 L 260 120 L 260 200 L 100 200 Z')
  expect(changed.motif).toBe('Cross')
  expect(exportDocument(savedDocument())).toContain(changed.boundary.path)
  click('Undo')
  expect(savedDocument()).toEqual(before)
  fireEvent.keyDown(editor, { key: 'Escape' })
  expect(geometryCanvas('Shape transform handles')).toBeTruthy()
})

test('resizes and rotates a placed shape while retaining its artboard position and hatch settings', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  drawRectangle([100, 120], [260, 200])
  const editor = geometryCanvas('Shape transform handles')
  dragHandle(editor, button('Resize from bottom right'), [260, 200], [340, 220], true)
  await waitFor(() => expect(savedDocument().items[1]).toMatchObject({
    position: { x: 0, y: 0 }, hatch: { boundary: { bounds: { x: 100, y: 120, width: 240, height: 120 } } },
  }))
  dragHandle(editor, button('Rotate shape'), [220, 96], [304, 180], true)
  await waitFor(() => expect(savedDocument().items[1]).toMatchObject({
    hatch: { boundary: { bounds: { x: 160, y: 60, width: 120, height: 240 } } },
  }))
  fireEvent.keyDown(button('Rotate shape'), { key: 'ArrowRight', shiftKey: true })
  await waitFor(() => expect((savedDocument().items[1] as ShapeItem).hatch.boundary.bounds.width).toBeGreaterThan(120))
  click('Undo')
  expect((savedDocument().items[1] as ShapeItem).hatch.boundary.bounds.width).toBe(120)
})

test('edits Bézier handles, nudges an anchor, and discards canceled point edits', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  click('Edit points')
  const first = await screen.findByRole('button', { name: 'Contour 1 point 1' })
  const editor = geometryCanvas('Shape points')
  fireEvent.focus(first)
  const incoming = button('Incoming curve handle')
  dragHandle(editor, incoming, [130, 419], [140, 410])
  expect(savedProject().boundary.path).toContain('140 410 128 336')
  const old = savedProject().boundary.path
  fireEvent.keyDown(first, { key: 'ArrowRight', shiftKey: true })
  expect(savedProject().boundary.path).toStartWith('M 138 336')
  const itemAfterNudge = savedProject().boundary.path
  expect(itemAfterNudge).not.toBe(old)
  fireEvent.pointerDown(first, { pointerId: 1, button: 0, clientX: 138, clientY: 336 })
  fireEvent.pointerMove(editor, { pointerId: 1, clientX: 150, clientY: 370 })
  fireEvent.pointerCancel(editor, { pointerId: 1 })
  expect(editor.querySelector('.geometry-preview')).toBeNull()
  fireEvent.pointerDown(first, { pointerId: 1, button: 0, clientX: 138, clientY: 336 })
  fireEvent.pointerMove(editor, { pointerId: 1, clientX: 151, clientY: 371 })
  fireEvent.keyDown(editor, { key: 'Escape' })
  expect(savedProject().boundary.path).toBe(itemAfterNudge)
  expect(editor.querySelector('.geometry-preview')).toBeNull()
})

test('reports an unavailable geometry engine without losing the selected shape', async () => {
  render(<App getGeometry={async () => { throw new Error('Unavailable') }} />)
  click('Edit points')
  await screen.findByText('This shape could not be opened for point editing.')
  fireEvent.keyDown(document.body, { key: 'Escape' })
  const editor = geometryCanvas('Shape transform handles')
  dragHandle(editor, button('Resize from bottom right'), [794, 545], [850, 580])
  await screen.findByText('Unavailable')
  expect(savedProject()).toEqual(lightProject)
})

test('inserts a point at the clicked edge and removes focused anchors without deleting the shape', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  drawRectangle([100, 120], [260, 200])
  const before = savedDocument()
  click('Edit points')
  const edge = await screen.findByRole('button', { name: 'Add point on contour 1 segment 1' })
  geometryCanvas('Shape points')
  fireEvent.doubleClick(edge, { clientX: 155, clientY: 121 })
  const inserted = button('Contour 1 point 2')
  expect(document.activeElement).toBe(inserted)
  expect(savedDocument().items[1]).toMatchObject({
    hatch: { boundary: { path: 'M 100 120 L 155 120 L 260 120 L 260 200 L 100 200 Z' } },
  })
  fireEvent.keyDown(inserted, { key: 'Delete' })
  expect(screen.queryByRole('button', { name: 'Contour 1 point 5' })).toBeNull()
  const removed = savedDocument()
  click('Undo')
  expect(await screen.findByRole('button', { name: 'Contour 1 point 5' })).toBeTruthy()
  click('Undo')
  expect(savedDocument()).toEqual(before)
  click('Redo')
  click('Redo')
  expect(savedDocument()).toEqual(removed)

  await screen.findByRole('button', { name: 'Contour 1 point 4' })
  const corner = button('Contour 1 point 4')
  fireEvent.focus(corner)
  fireEvent.keyDown(corner, { key: 'Backspace' })
  const triangle = savedDocument()
  fireEvent.keyDown(button('Contour 1 point 3'), { key: 'Delete' })
  expect(savedDocument()).toEqual(triangle)
})
