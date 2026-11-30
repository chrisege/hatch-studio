import { expect, test } from 'bun:test'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '@/App'
import { motifs } from '@/hatch/hatch'
import { exportDocument } from '@/document/document'
import { dragPointer, drawPoint, prepareDrawing } from '@/canvas/tests/drawing-gestures'
import { artwork, button, click, drawRectangle, openFile, projectName, registerEditorTestHooks, savedDocument, savedProject, switchTo } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

test('draws custom source and boundary shapes through the editor and reuses the source after switching presets', () => {
  render(<App />)
  fireEvent.keyDown(projectName(), { key: 'p' })
  expect(artwork()).toBeTruthy()
  fireEvent.keyDown(document.body, { key: 'p', altKey: true })
  expect(artwork()).toBeTruthy()
  switchTo('Motif')
  fireEvent.keyDown(document.body, { key: 'p' })
  let svg = prepareDrawing('Motif drawing area', screen.getByLabelText)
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

  switchTo('Boundary')
  click('Rectangle')
  svg = prepareDrawing('Boundary drawing area', screen.getByLabelText)
  dragPointer(svg, [100, 100], [360, 260])
  switchTo('Artboard')
  expect(artwork().querySelector('clipPath path')?.getAttribute('d')).toBe('M 100 100 H 360 V 260 H 100 Z')
  expect(artwork().querySelector('defs path[id$="-motif"]')?.getAttribute('d')).toBe(custom.path)
  click('Restore sample settings')
  expect(savedProject().boundary.path).toBe('M 100 100 H 360 V 260 H 100 Z')
  expect(savedProject().custom).toEqual(custom)
})

test('names two drawn motifs and makes them selectable on every shape after reopening the project', async () => {
  const mounted = render(<App />)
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
  render(<App />)
  openFile('study.hatch.json', file)
  await waitFor(() => expect(projectName().value).toBe('Motif study'))
  expect(button('Oval mark').getAttribute('aria-pressed')).toBe('true')
  click('Block mark')
  expect(savedDocument().items[1]).toMatchObject({ hatch: { customId: block.id } })
  expect(exportDocument(savedDocument())).toContain(block.shape.path)
})
