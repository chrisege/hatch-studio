import { expect, test } from 'bun:test'
import { fireEvent, render, screen, within } from '@testing-library/react'
import App from '@/App'
import { hatchFor, type ShapeItem } from '@/document/document'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { click, registerEditorTestHooks, savedDocument } from './editor-fixtures'

registerEditorTestHooks()

async function pick(name: string, value: string) {
  fireEvent.keyDown(screen.getByRole('combobox', { name }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('option', { name: value }))
}

function color(parent: ReturnType<typeof within>, name: string, value: string) {
  const hex = parent.getByRole('textbox', { name })
  fireEvent.change(hex, { target: { value } })
  fireEvent.keyDown(hex, { key: 'Enter' })
}

test('opens both toolbar swatches, edits paint, and swaps color and mode in one undo step', async () => {
  render(<App />)
  click('Quick fill')
  let dialog = within(await screen.findByRole('dialog', { name: 'Quick fill paint' }))
  color(dialog, 'Hatch ink hex', '#334455')
  click('Quick fill')
  expect((savedDocument().items[0] as ShapeItem).hatch.ink).toBe('#334455')
  click('Quick stroke')
  await pick('Quick stroke mode', 'Solid')
  dialog = within(await screen.findByRole('dialog', { name: 'Quick stroke paint' }))
  color(dialog, 'Stroke hex', '#112233')
  click('Quick stroke')
  expect((savedDocument().items[0] as ShapeItem).paint?.stroke?.color).toBe('#112233')

  const before = savedDocument()
  click('Swap fill and stroke')
  const layer = savedDocument().items[0] as ShapeItem
  expect(layer.paint).toMatchObject({ fill: { mode: 'solid', color: '#112233' }, stroke: { mode: 'hatch', width: 2 } })
  expect(layer.strokeHatch?.ink).toBe('#334455')
  click('Undo')
  expect(savedDocument()).toEqual(before)
})

test('exchanges independent hatch settings and keeps stroke width', async () => {
  render(<App />)
  await pick('Shape stroke mode', 'Hatch')
  click('Stroke hatch')
  click('Dot')
  click('Quick stroke')
  color(within(await screen.findByRole('dialog', { name: 'Quick stroke paint' })), 'Hatch ink hex', '#003322')
  click('Quick stroke')
  const before = savedDocument().items[0] as ShapeItem
  click('Swap fill and stroke')
  const after = savedDocument().items[0] as ShapeItem
  expect(after.hatch).toEqual(hatchFor(before, 'stroke'))
  expect(hatchFor(after, 'stroke')).toEqual(before.hatch)
  expect(after.paint?.stroke?.width).toBe(before.paint?.stroke?.width)
})

test('offers only solid and transparent paint on motifs and swaps their paints', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  click('Dash')
  click('Edit motif')
  click('Quick fill')
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Quick fill mode' }), { key: 'Enter' })
  expect(await screen.findByRole('option', { name: 'Solid' })).toBeTruthy()
  expect(screen.queryByRole('option', { name: 'Hatch' })).toBeNull()
  fireEvent.click(screen.getByRole('option', { name: 'Solid' }))
  color(within(await screen.findByRole('dialog', { name: 'Quick fill paint' })), 'Fill hex', '#aaccff')
  click('Quick fill')
  click('Swap fill and stroke')
  const layer = savedDocument().items[0] as ShapeItem
  expect(layer.hatch.custom?.paint?.stroke).toMatchObject({ mode: 'solid', color: '#aaccff' })
  expect(layer.hatch.custom?.paint?.fill).toEqual({ mode: 'solid', color: layer.hatch.ink })
})

test('shares named colors between the toolbar and inspector', async () => {
  render(<App />)
  click('Quick fill')
  click('Hatch ink color library')
  const name = screen.getByRole('textbox', { name: 'Color name' })
  fireEvent.change(name, { target: { value: 'Studio ink' } })
  fireEvent.submit(name.closest('form')!)
  click('Apply Studio ink (#432ab0) to hatch ink')
  click('Quick fill')
  click('Ink color library')
  expect(screen.getByRole('button', { name: 'Apply Studio ink (#432ab0) to ink' })).toBeTruthy()
})
