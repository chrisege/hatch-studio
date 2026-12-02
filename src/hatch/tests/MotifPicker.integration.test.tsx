/**
 * @file Exercises preset and custom motif selection, editing, and reuse across shapes.
 */

import { expect, test } from 'bun:test'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '@/App'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { motifs } from '@/hatch/hatch'
import { exportDocument } from '@/document/document'
import { dragPointer, drawPoint, prepareDrawing } from '@/canvas/tests/drawing-gestures'
import { artwork, button, click, drawRectangle, lightProject, openFile, projectName, registerEditorTestHooks, savedDocument, savedProject, switchTo } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

test('draws a custom source motif and reuses it after switching presets', () => {
  render(<App getGeometry={loadTestGeometry} />)
  fireEvent.keyDown(projectName(), { key: 'p' })
  expect(artwork()).toBeTruthy()
  fireEvent.keyDown(document.body, { key: 'p', altKey: true })
  expect(artwork()).toBeTruthy()
  switchTo('Motif')
  fireEvent.keyDown(document.body, { key: 'p' })
  const svg = prepareDrawing('Motif drawing area', screen.getByLabelText)
  drawPoint(svg, 40, 40)
  dragPointer(svg, [120, 100], [135, 110])
  expect(document.activeElement).toBe(svg)
  fireEvent.keyDown(svg, { key: 'Enter' })
  expect(savedProject().motif).toBe('Custom')
  const custom = savedProject().custom!
  expect(custom.path).toBe('M 40 40 C 40 40 105 90 120 100')
  click('Cross')
  click('Motif 1')
  expect(savedProject().custom).toEqual(custom)

  switchTo('Artboard')
  expect(artwork().querySelector('clipPath path')?.getAttribute('d')).toBe(lightProject.boundary.path)
  expect(artwork().querySelector('defs path[id$="-motif"]')?.getAttribute('d')).toBe(custom.path)
  click('Restore sample settings')
  expect(savedProject().boundary.path).toBe(lightProject.boundary.path)
  expect(savedProject().custom).toEqual(custom)
})

test('names two drawn motifs and makes them selectable on every shape after reopening the project', async () => {
  const mounted = render(<App getGeometry={loadTestGeometry} />)
  click('Draw motif')
  click('Rectangle')
  let svg = prepareDrawing('Motif drawing area', screen.getByLabelText)
  dragPointer(svg, [20, 35], [150, 100])
  click('Ellipse')
  svg = prepareDrawing('Motif drawing area', screen.getByLabelText)
  dragPointer(svg, [40, 20], [180, 180])
  function renameMotif(name: string) {
    const input = screen.getByRole('textbox', { name: 'Motif name' })
    input.focus()
    fireEvent.change(input, { target: { value: name } })
    fireEvent.keyDown(input, { key: 'Enter' })
  }
  renameMotif('Oval mark')
  click('Motif 1')
  renameMotif('Block mark')
  const [block, oval] = savedDocument().customMotifs!
  expect([block.name, oval.name]).toEqual(['Block mark', 'Oval mark'])

  switchTo('Artboard')
  drawRectangle([100, 120], [250, 200])
  expect(button('Block mark').getAttribute('aria-pressed')).toBe('false')
  click('Oval mark')
  expect(savedDocument().items).toMatchObject([
    { hatch: { motif: 'Custom', customId: block.id, custom: block.shape } },
    { hatch: { motif: 'Custom', customId: oval.id, custom: oval.shape } },
  ])
  click('Shape 1')
  click('Oval mark')
  expect(savedDocument().items[0]).toMatchObject({ hatch: { customId: oval.id } })
  click('Undo')
  expect(savedDocument().items[0]).toMatchObject({ hatch: { customId: block.id } })

  const file = JSON.stringify({ ...savedDocument(), name: 'Motif study' })
  mounted.unmount()
  render(<App getGeometry={loadTestGeometry} />)
  openFile('study.hatch.json', file)
  await waitFor(() => expect(projectName().value).toBe('Motif study'))
  expect(button('Oval mark').getAttribute('aria-pressed')).toBe('true')
  click('Block mark')
  expect(savedDocument().items[1]).toMatchObject({ hatch: { customId: block.id } })
  expect(exportDocument(savedDocument())).toContain(block.shape.path)
})
