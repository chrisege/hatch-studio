/**
 * @file Exercises selection-aware arrangement tools through the editor toolbar and document
 *       history.
 */

import { expect, test } from 'bun:test'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from '@/App'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { button, click, drawRectangle, lightProject, registerEditorTestHooks, savedDocument, savedProject } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

async function alignToArtboard() {
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Align to' }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('option', { name: 'Artboard' }))
}

test('aligns layers and intersects selected artboard shapes through the arrange controls', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  click('New project')
  drawRectangle([20, 30], [160, 180])
  drawRectangle([75, 80], [245, 210])
  fireEvent.click(button('Shape 1'), { shiftKey: true })
  const arrange = screen.getByRole('group', { name: 'Arrange and combine' })
  const inspector = screen.getByRole('complementary', { name: 'Inspector' })
  expect(inspector.contains(arrange)).toBe(false)
  expect(arrange.closest('details')).toBeNull()
  const pathfinder = within(arrange).getByRole('group', { name: 'Pathfinder' })
  expect(within(pathfinder).getAllByRole('button')).toHaveLength(8)
  expect(new Set([...pathfinder.querySelectorAll('svg')].map(icon => icon.innerHTML)).size).toBe(8)
  await alignToArtboard()
  click('Align left')
  await waitFor(() => expect(savedDocument().items[1]).toMatchObject({ position: { x: -75, y: 0 } }))
  click('Intersect')
  await waitFor(() => expect(savedDocument().items).toHaveLength(1))
  expect(savedDocument().items[0]).toMatchObject({
    kind: 'shape', name: 'Intersect', position: { x: 0, y: 80 },
    hatch: { boundary: { bounds: { width: 140, height: 100 } } },
  })
  click('Undo')
  expect(savedDocument().items).toHaveLength(2)
})

test('brings selected layers to front or back and distributes the selection', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  click('New project')
  drawRectangle([0, 0], [30, 30])
  drawRectangle([35, 0], [65, 30])
  drawRectangle([150, 0], [180, 30])
  fireEvent.click(button('Shape 2'), { shiftKey: true })
  expect(screen.queryByRole('button', { name: 'Bring to front' })).toBeNull()
  click('Send to back')
  expect(savedDocument().items.map(item => item.name)).toEqual(['Shape 2', 'Shape 3', 'Shape 1'])
  click('Bring to front')
  expect(savedDocument().items.map(item => item.name)).toEqual(['Shape 1', 'Shape 2', 'Shape 3'])
  fireEvent.click(button('Shape 1'), { ctrlKey: true })
  expect(screen.queryByRole('button', { name: 'Divide' })).toBeNull()
  click('Horizontal gaps')
  await waitFor(() => expect(savedDocument().items[1]).toMatchObject({ position: { x: 40, y: 0 } }))
  click('Intersect')
  await waitFor(() => expect(screen.getByText(/produced no area/)).toBeTruthy())
  expect(savedDocument().items).toHaveLength(3)
})

test('keeps editing available when the geometry engine is unavailable', async () => {
  render(<App getGeometry={async () => { throw new Error('Could not load geometry engine') }} />)
  click('Duplicate selection')
  fireEvent.click(button('Shape 1'), { shiftKey: true })
  await alignToArtboard()
  click('Align left')
  await waitFor(() => expect(screen.getByText('Unable to complete the vector operation.')).toBeTruthy())
  expect(button('Align left').disabled).toBe(false)
  expect(savedProject()).toEqual(lightProject)
})

test('hides Pathfinder when the selection includes a hidden layer or a group', () => {
  render(<App />)
  click('Duplicate selection')
  fireEvent.click(button('Shape 1'), { shiftKey: true })
  expect(screen.getByRole('group', { name: 'Pathfinder' })).toBeTruthy()
  click('Hide Shape 1')
  expect(screen.queryByRole('group', { name: 'Pathfinder' })).toBeNull()
  expect(button('Align left').disabled).toBe(false)
  click('Show Shape 1')
  click('Group selection')
  click('Duplicate selection')
  fireEvent.click(button('Group'), { shiftKey: true })
  expect(screen.getByRole('group', { name: 'Alignment' })).toBeTruthy()
  expect(screen.queryByRole('group', { name: 'Pathfinder' })).toBeNull()
})
