/**
 * @file Checks inspector disclosure state, nested headings, and contextual visibility.
 */

import { expect, test } from 'bun:test'
import { fireEvent, render, screen, within } from '@testing-library/react'
import App from '@/App'
import { artwork, chooseHatchTab, button, click, drawRectangle, registerEditorTestHooks } from './editor-fixtures'

registerEditorTestHooks()

function panel(title: string) {
  return within(screen.getByRole('complementary', { name: 'Inspector' })).getByRole('heading', { name: title }).closest('details')!
}

async function setMode(name: string, value: string) {
  fireEvent.keyDown(screen.getByRole('combobox', { name }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('option', { name: value }))
}

test('uses collapsible sections and shows Arrange only for multiple selected layers', () => {
  render(<App />)
  for (const title of ['Layers', 'Shape appearance', 'Hatch effects', 'Distribution', 'Transform', 'Hatch appearance']) {
    expect(panel(title).open).toBe(true)
    expect(panel(title).querySelector('summary')).toBeTruthy()
  }
  expect(panel('Artboard').open).toBe(false)
  expect(screen.queryByRole('group', { name: 'Arrange and combine' })).toBeNull()

  const appearance = panel('Shape appearance')
  appearance.open = false
  drawRectangle([100, 120], [240, 230])
  expect(panel('Shape appearance').open).toBe(false)
  fireEvent.click(button('Shape 1'), { shiftKey: true })
  const arrange = within(screen.getByRole('region', { name: 'Workspace' })).getByRole('group', { name: 'Arrange and combine' })
  expect(within(arrange).getByRole('group', { name: 'Pathfinder' })).toBeTruthy()
  expect(within(arrange).queryByRole('group', { name: 'Distribute' })).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Shape appearance' })).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Hatch effects' })).toBeNull()
  click('Shape 1')
  expect(screen.queryByRole('group', { name: 'Arrange and combine' })).toBeNull()

  fireEvent.pointerDown(artwork(), { button: 0, pointerId: 1 })
  expect(screen.queryByRole('heading', { name: 'Shape appearance' })).toBeNull()
  expect(screen.queryByRole('textbox', { name: 'Layer name' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Duplicate selection' })).toBeNull()
  expect(panel('Layers').open).toBe(true)
})

test('gives hatch subsections their own heading level and makes Source motif a top-level card in motif view', () => {
  render(<App />)
  const inspector = screen.getByRole('complementary', { name: 'Inspector' })
  const hatch = panel('Hatch effects')
  expect(hatch.parentElement).toBe(inspector)
  expect(within(hatch).getByRole('heading', { name: 'Hatch effects', level: 2 })).toBeTruthy()
  const sections = ['Source motif', 'Distribution', 'Transform', 'Hatch appearance']
  for (const name of sections) {
    expect(within(hatch).getByRole('heading', { name, level: 3 }).closest('details')).toBe(panel(name))
  }
  const source = panel('Source motif')
  const edit = within(source).getByRole('button', { name: 'Edit motif' })
  expect(edit.closest('summary')).toBeNull()
  fireEvent.click(edit)
  const motifInspector = screen.getByRole('complementary', { name: 'Motif inspector' })
  const motifSource = within(motifInspector).getByRole('heading', { name: 'Source motif', level: 2 })
  expect(motifSource.closest('details')?.parentElement).toBe(motifInspector)
})

test('shows only the hatch channels assigned to the selected shape', async () => {
  render(<App />)
  await setMode('Shape fill mode', 'Solid')
  expect(screen.queryByRole('heading', { name: 'Hatch effects' })).toBeNull()
  expect(screen.queryByRole('slider', { name: 'Density' })).toBeNull()

  await setMode('Shape stroke mode', 'Hatch')
  expect(panel('Stroke hatch').open).toBe(true)
  expect(screen.queryByRole('tablist', { name: 'Hatch channel' })).toBeNull()
  expect(screen.queryByRole('switch', { name: 'Show boundary fill' })).toBeNull()
  expect(screen.getByRole('slider', { name: 'Density' })).toBeTruthy()

  await setMode('Shape fill mode', 'Hatch')
  expect(within(screen.getByRole('tablist', { name: 'Hatch channel' })).getAllByRole('tab')).toHaveLength(2)
  chooseHatchTab('Stroke hatch')
  expect(screen.getByRole('tabpanel', { name: 'Stroke hatch' })).toBeTruthy()
  chooseHatchTab('Fill hatch')
  expect(screen.getByRole('tabpanel', { name: 'Fill hatch' })).toBeTruthy()
  expect(screen.getByRole('switch', { name: 'Show boundary fill' })).toBeTruthy()
})
