/**
 * @file Checks starter art, workspace zoom, tool feedback, and artboard workflows.
 */

import { expect, test } from 'bun:test'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from '@/App'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { generateHatch, shapePaint } from '@/hatch/hatch'
import { exportDocument, hatchFor, type ShapeItem } from '@/document/document'
import violetCurrent from '@/document/violet-current.hatch.json'
import { artwork, button, click, drawRectangle, projectName, registerEditorTestHooks, savedDocument, slider, switchTo } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

test('starts with Violet Current and renders its independent fill and stroke hatches', () => {
  localStorage.clear()
  render(<App />)
  expect(projectName().value).toBe('Violet Current')
  expect(screen.queryByRole('tablist', { name: 'Artboard view' })).toBeNull()
  expect(screen.getByText('Saved locally')).toBeTruthy()
  const saved = savedDocument()
  expect<unknown>(saved).toEqual(violetCurrent)
  const shape = saved.items[0] as ShapeItem
  const fillCopies = generateHatch(shape.hatch)
  const { outlineWidth } = shapePaint(shape.hatch, shape.paint, shape.strokeHatch)
  const strokeCopies = generateHatch(hatchFor(shape, 'stroke'), outlineWidth)
  expect(artwork().getAttribute('viewBox')).toBe('0 0 900 620')
  expect(artwork().querySelector('clipPath path')?.getAttribute('clip-rule')).toBe('evenodd')
  expect(artwork().querySelector('clipPath path')?.getAttribute('d')).toBe(shape.hatch.boundary.path)
  const fillRepeats = artwork().querySelectorAll('g[clip-path] > use')
  const strokeRepeats = artwork().querySelectorAll('g[mask] > use')
  expect(fillRepeats).toHaveLength(fillCopies.length)
  expect(strokeRepeats).toHaveLength(strokeCopies.length)
  expect(fillRepeats[0].getAttribute('transform')).toBe(fillCopies[0].transform)
  expect(strokeRepeats[0].getAttribute('transform')).toBe(strokeCopies[0].transform)
  expect(button('Undo').disabled).toBe(true)
  expect(button('Redo').disabled).toBe(true)
})

test('credits Chris Ege and links the GitHub icon to the repository', () => {
  render(<App />)
  expect(screen.getByText('© 2026 Chris Ege')).toBeTruthy()
  const link = screen.getByRole('link', { name: 'Hatch Studio on GitHub (opens in a new tab)' })
  expect(link.getAttribute('href')).toBe('https://github.com/chrisege/hatch-studio')
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.querySelector('img')?.getAttribute('alt')).toBe('')
})

test('zooms within bounds and resets the fit when opening the motif editor', () => {
  render(<App getGeometry={loadTestGeometry} />)
  const workspace = within(screen.getByRole('region', { name: 'Workspace' }))
  for (let n = 0; n < 4; n++) click('Zoom in')
  expect(button('Zoom in').disabled).toBe(true)
  expect(workspace.getByText('200%')).toBeTruthy()
  click('Fit artboard')
  expect(workspace.getByText('100%')).toBeTruthy()
  click('Zoom out')
  click('Zoom out')
  expect(button('Zoom out').disabled).toBe(true)
  expect(workspace.getByText('50%')).toBeTruthy()
  switchTo('Motif')
  expect(workspace.getByText('100%')).toBeTruthy()
  expect(button('Pointer').getAttribute('aria-pressed')).toBe('true')
})

test('starts a blank project, sizes the artboard, and gives each new shape independent hatching', () => {
  render(<App />)
  click('New project')
  expect(savedDocument().items).toEqual([])
  const settings = screen.getByText('Artboard', { selector: 'summary span' }).closest('details')!
  settings.open = true
  fireEvent.change(screen.getByLabelText('Width'), { target: { value: '800' } })
  fireEvent.change(screen.getByLabelText('Height'), { target: { value: '500' } })
  fireEvent.submit(settings.querySelector('form')!)
  expect(artwork().getAttribute('viewBox')).toBe('0 0 800 500')
  click('16:9')
  expect(savedDocument().frame).toEqual({ width: 800, height: 450 })
  drawRectangle([20, 30], [160, 180])
  click('Dot')
  drawRectangle([75, 80], [245, 210])
  click('Dash')
  fireEvent.keyDown(slider('Density'), { key: 'Home' })

  const scene = savedDocument()
  expect(scene.items).toHaveLength(2)
  expect(scene.items[0]).toMatchObject({ name: 'Shape 1', hatch: { motif: 'Dot', density: 83 } })
  expect(scene.items[1]).toMatchObject({ name: 'Shape 2', hatch: { motif: 'Dash', density: 0 } })
  expect(artwork().querySelectorAll('clipPath')).toHaveLength(2)
  expect(new Set([...artwork().querySelectorAll('[id]')].map(node => node.id)).size).toBe(4)
  const saved = exportDocument(scene)
  expect(saved).toContain('viewBox="0 0 800 450"')
  expect(saved).toContain('url(#boundary-0)')
  expect(saved).toContain('url(#boundary-1)')
})

test('shows the drawing tool tooltip on keyboard focus', async () => {
  render(<App />)
  const pen = button('Pen')
  fireEvent.focus(pen)
  expect((await screen.findByRole('tooltip')).textContent).toBe('Pen (P)')
  fireEvent.blur(pen)
  await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
})
