/**
 * @file Exercises isolated motif editing and its live propagation to the artboard preview.
 */

import { expect, test } from 'bun:test'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from '@/App'
import { dragPointer, prepareDrawing } from '@/canvas/tests/drawing-gestures'
import { exportDocument, type ShapeItem } from '@/document/document'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { motifs } from '@/hatch/hatch'
import { button, click, drawRectangle, registerEditorTestHooks, savedDocument, savedProject } from './editor-fixtures'

registerEditorTestHooks()

function motifCanvas() {
  return screen.getByRole('img', { name: 'Motif artwork' }) as unknown as SVGSVGElement
}

function editableCanvas(label: 'Shape points' | 'Shape transform handles') {
  const target = screen.getByLabelText(label) as unknown as SVGSVGElement
  Object.defineProperty(target, 'getScreenCTM', { configurable: true, value: () => new DOMMatrix() })
  return target
}

function previewPaths() {
  return [...within(screen.getByRole('region', { name: 'Artboard preview' }))
    .getByRole('img').querySelectorAll('defs path[id$="-motif"]')].map(path => path.getAttribute('d'))
}

function drawMotif() {
  click('Draw motif')
  click('Rectangle')
  dragPointer(prepareDrawing('Motif drawing area', screen.getByLabelText), [20, 30], [110, 90])
  click('Pointer')
}

test('edits an open preset on its own canvas and previews a draft without saving it until release', async () => {
  render(<App getGeometry={loadTestGeometry} />)
  click('Dash')
  click('Edit motif')
  expect(screen.getByRole('region', { name: 'Motif canvas' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Motif editor' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Layers' })).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Hatch effects' })).toBeNull()
  expect(previewPaths()).toEqual([motifs.Dash.path])
  const hit = motifCanvas().querySelector('[data-shape-id]')!
  expect(hit.getAttribute('pointer-events')).toBe('stroke')
  fireEvent.doubleClick(hit)
  const handle = await screen.findByRole('button', { name: 'Contour 1 point 1' })
  const svg = editableCanvas('Shape points')
  const pointer = { pointerId: 1, button: 0, clientX: 61, clientY: 164 }
  fireEvent.pointerDown(handle, pointer)
  fireEvent.pointerMove(svg, { ...pointer, clientX: 65 })
  expect(previewPaths()).toEqual(['M 65 164 L 179 76'])
  expect(savedProject().motif).toBe('Dash')
  fireEvent.keyDown(handle, { key: 'Escape' })
  expect(previewPaths()).toEqual([motifs.Dash.path])

  fireEvent.pointerDown(handle, pointer)
  fireEvent.pointerMove(svg, { ...pointer, clientX: 71 })
  fireEvent.pointerUp(svg, { ...pointer, clientX: 71 })
  await waitFor(() => expect(savedDocument().customMotifs?.[0]).toMatchObject({
    name: 'Dash copy', shape: { path: 'M 71 164 L 179 76', filled: false },
  }))
  expect(previewPaths()).toEqual(['M 71 164 L 179 76'])
  expect(exportDocument(savedDocument())).toContain('M 71 164 L 179 76')
  click('Undo')
  expect(previewPaths()).toEqual([motifs.Dash.path])
  expect(savedDocument().customMotifs).toBeUndefined()
  click('Redo')
  expect(previewPaths()).toEqual(['M 71 164 L 179 76'])
  click('Back to artboard')
  expect(screen.getByRole('heading', { name: 'Layers' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: 'Motif canvas' })).toBeNull()
})

test('updates every shared layer, then edits a duplicate independently', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  drawMotif()
  click('Back to artboard')
  drawRectangle([100, 120], [250, 200])
  click('Motif 1')
  click('Edit motif')
  expect(screen.getByText('Shared by 2 layers')).toBeTruthy()
  const original = savedDocument().customMotifs![0]
  fireEvent.keyDown(button('Resize from bottom right'), { key: 'ArrowRight', shiftKey: true })
  await waitFor(() => expect(savedDocument().customMotifs![0].shape.bounds.width).toBe(100))
  const shared = savedDocument().customMotifs![0]
  expect(previewPaths()).toEqual([shared.shape.path, shared.shape.path])
  expect(savedDocument().items.map(item => (item as ShapeItem).hatch.customId)).toEqual([original.id, original.id])
  click('Duplicate motif')
  const copy = savedDocument().customMotifs![1]
  expect(copy).toMatchObject({ name: 'Motif 1 copy', shape: shared.shape })
  expect(screen.getByText('Shared by 1 layer')).toBeTruthy()
  fireEvent.keyDown(button('Rotate shape'), { key: 'ArrowRight', shiftKey: true })
  await waitFor(() => expect(savedDocument().customMotifs![1].shape.path).not.toBe(shared.shape.path))
  expect(previewPaths()).toEqual([shared.shape.path, savedDocument().customMotifs![1].shape.path])
  click('Undo')
  expect(previewPaths()).toEqual([shared.shape.path, shared.shape.path])
  click('Undo')
  expect(savedDocument().customMotifs).toEqual([shared])
})

test('moves, nudges, and centers the motif without moving or deleting its artboard layer', async () => {
  render(<App getGeometry={loadTestGeometry} />)
  const original = savedProject().boundary
  drawMotif()
  const canvas = motifCanvas()
  Object.defineProperty(canvas, 'getScreenCTM', { value: () => new DOMMatrix() })
  fireEvent.pointerDown(canvas, { pointerId: 1, button: 0, clientX: 220, clientY: 220 })
  expect(button('Edit points').disabled).toBe(true)
  const hit = canvas.querySelector('[data-hit]')!
  fireEvent.pointerDown(hit, { pointerId: 2, button: 0, clientX: 60, clientY: 60 })
  fireEvent.pointerMove(canvas, { pointerId: 2, clientX: 80, clientY: 65 })
  fireEvent.pointerUp(canvas, { pointerId: 2, clientX: 80, clientY: 65 })
  await waitFor(() => expect(savedProject().custom?.bounds).toMatchObject({ x: 40, y: 35 }))
  fireEvent.keyDown(canvas, { key: 'ArrowDown', shiftKey: true })
  await waitFor(() => expect(savedProject().custom?.bounds.y).toBe(45))
  fireEvent.keyDown(canvas, { key: 'Delete' })
  const clipboardData = new DataTransfer()
  expect(fireEvent.copy(canvas, { clipboardData })).toBe(true)
  expect(savedDocument().items).toHaveLength(1)
  expect(savedDocument().items[0]).toMatchObject({ position: { x: 0, y: 0 }, hatch: { boundary: original } })
  click('Center motif')
  await waitFor(() => expect(savedProject().custom?.bounds).toMatchObject({ x: 75, y: 90 }))
  const centered = savedDocument()
  click('Center motif')
  expect(savedDocument()).toEqual(centered)
  click('Undo')
  expect(savedProject().custom?.bounds).toMatchObject({ x: 40, y: 45 })
})

test('keeps the motif unchanged when geometry cannot be loaded', async () => {
  render(<App getGeometry={async () => { throw new Error('Geometry unavailable') }} />)
  click('Dash')
  click('Edit motif')
  click('Edit points')
  expect(await screen.findByText('This shape could not be opened for point editing.', { selector: '[role="status"]' })).toBeTruthy()
  click('Pointer')
  fireEvent.keyDown(motifCanvas(), { key: 'ArrowRight' })
  expect(await screen.findByText('Geometry unavailable', { selector: '[role="status"]' })).toBeTruthy()
  expect(savedProject().motif).toBe('Dash')
})

test('inserts motif points from the keyboard and updates the artboard preview after removal', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  click('Dash')
  click('Edit motif')
  click('Edit points')
  const segment = await screen.findByRole('button', { name: 'Add point on contour 1 segment 1' })
  fireEvent.keyDown(segment, { key: 'Enter' })
  expect(previewPaths()).toEqual(['M 61 164 L 120 120 L 179 76'])
  expect(savedProject().custom?.bounds).toEqual(motifs.Dash.bounds)
  const first = button('Contour 1 point 1')
  fireEvent.focus(first)
  fireEvent.keyDown(first, { key: 'Delete' })
  expect(previewPaths()).toEqual(['M 120 120 L 179 76'])
  click('Undo')
  expect(previewPaths()).toEqual(['M 61 164 L 120 120 L 179 76'])
})
