/**
 * @file Exercises saving, fitting, and reusing library shapes and motifs in the editor.
 */

import { expect, test } from 'bun:test'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '@/App'
import { motifs } from '@/hatch/hatch'
import { exportDocument, type ShapeItem } from '@/document/document'
import { libraryStorageKey, readLibrary, starterShapes } from '@/library/shape-library'
import { drawPoint, prepareDrawing } from '@/canvas/tests/drawing-gestures'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { artwork, button, click, drawRectangle, registerEditorTestHooks, savedDocument, savedProject, switchTo } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

function openLibrary() {
  click('Shape library')
  expect(screen.getByRole('dialog', { name: 'Shape Library' })).toBeTruthy()
}

function libraryTab(name: string) {
  fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0, ctrlKey: false })
}

test('places a library silhouette as its own layer and applies compound artwork as an undoable motif', () => {
  render(<App />)
  openLibrary()
  click('Star')
  click('Place on artboard')
  expect(screen.queryByRole('dialog')).toBeNull()
  const star = starterShapes.find(entry => entry.id === 'star')!.shape
  expect(savedDocument().items).toMatchObject([
    { name: 'Shape 1' }, { name: 'Star', position: { x: 330, y: 199 }, hatch: { boundary: star } },
  ])
  openLibrary()
  click('Ring')
  click('Use as motif')
  const artwork = savedDocument().items[1] as ShapeItem
  expect(artwork.hatch).toMatchObject({ boundary: star, motif: 'Custom', custom: { filled: true } })
  expect(exportDocument(savedDocument())).toMatch(/id="motif-1"[^>]+fill-rule="evenodd"/)
  expect(screen.getByRole('img', { name: 'Live hatch artwork' }).querySelectorAll('defs path[fill-rule="evenodd"]')).toHaveLength(2)
  click('Undo')
  expect(savedDocument().items[1]).toMatchObject({ hatch: { motif: 'Ripple' } })
  click('Undo')
  expect(savedDocument().items).toHaveLength(1)
})

test('saves and reuses a drawn shape after remount, with library edits independent from its project', async () => {
  const geometry = await loadTestGeometry()
  const opened = render(<App getGeometry={async () => geometry} />)
  drawRectangle([25, 100], [610, 400])
  openLibrary()
  libraryTab('My shapes')
  expect(screen.getByText('Save a boundary or custom motif to build your collection.')).toBeTruthy()
  fireEvent.change(screen.getByRole('textbox', { name: 'Save selected shape' }), { target: { value: 'Wide badge' } })
  click('Save boundary')
  await waitFor(() => expect(button('Wide badge').getAttribute('aria-pressed')).toBe('true'))
  const [stored] = readLibrary(localStorage.getItem(libraryStorageKey))
  expect(stored.name).toBe('Wide badge')
  expect(stored.shape.bounds.width).toBeCloseTo(201.6)
  opened.unmount()
  render(<App getGeometry={async () => geometry} />)
  click('New project')
  openLibrary()
  libraryTab('My shapes')
  expect(button('Use as motif').disabled).toBe(true)
  click('Wide badge')
  click('Place on artboard')
  expect(savedDocument().items[0]).toMatchObject({ name: 'Wide badge', hatch: { boundary: stored.shape } })
  openLibrary()
  click('Remove saved shape')
  expect(readLibrary(localStorage.getItem(libraryStorageKey))).toEqual([])
  click('Close shape library')
  expect(savedDocument().items[0]).toMatchObject({ hatch: { boundary: stored.shape } })
})

test('fits starter shapes to a small artboard and keeps open drawings available as motifs', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  openLibrary()
  click('Triangle')
  click('Use as motif')
  switchTo('Motif')
  click('Pen')
  const svg = prepareDrawing('Motif drawing area', screen.getByLabelText)
  drawPoint(svg, 20, 35)
  drawPoint(svg, 220, 35)
  fireEvent.keyDown(svg, { key: 'Enter' })
  openLibrary()
  click('Save custom motif')
  await waitFor(() => expect(button('Place on artboard').disabled).toBe(true))
  expect(screen.getByText('Open paths can be used as motifs.')).toBeTruthy()
  click('Use as motif')
  expect(savedProject().custom?.filled).toBe(false)
  switchTo('Artboard')
  const sizing = screen.getByText('Artboard', { selector: 'summary span' }).closest('details')!
  sizing.open = true
  fireEvent.change(screen.getByLabelText('Width'), { target: { value: '70' } })
  fireEvent.change(screen.getByLabelText('Height'), { target: { value: '50' } })
  fireEvent.submit(sizing.querySelector('form')!)
  openLibrary()
  libraryTab('Starter shapes')
  click('Hexagon')
  click('Place on artboard')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const inserted = savedDocument().items[1] as ShapeItem
  expect(inserted.hatch.boundary.bounds.height).toBeCloseTo(42)
  expect(inserted.position).toEqual({ x: 0, y: 0 })
})

test('recovers from bad library data and reports when shape fitting fails', async () => {
  localStorage.setItem(libraryStorageKey, '{broken')
  render(<App getGeometry={async () => { throw new Error('Geometry unavailable') }} />)
  openLibrary()
  libraryTab('My shapes')
  expect(screen.queryByRole('button', { name: 'Use as motif' })).toBeNull()
  click('Save boundary')
  await waitFor(() => expect(screen.getByText('Geometry unavailable')).toBeTruthy())
  expect(button('Save boundary').disabled).toBe(false)
  expect(savedDocument().items).toHaveLength(1)
})

test('reuses a named Shape Library motif when applying it again to a different shape', () => {
  render(<App />)
  openLibrary()
  click('Star')
  click('Use as motif')
  const motif = savedDocument().customMotifs![0]
  expect(motif.name).toBe('Star')
  drawRectangle([110, 130], [270, 210])
  openLibrary()
  click('Star')
  click('Use as motif')
  expect(savedDocument().customMotifs).toEqual([motif])
  expect(savedDocument().items.map(item => (item as ShapeItem).hatch.customId)).toEqual([motif.id, motif.id])
  click('Restore sample settings')
  expect(button('Star').getAttribute('aria-pressed')).toBe('true')
})
