/**
 * @file Exercises quick paint controls, fill and stroke swapping, and shared color library access.
 */

import { expect, spyOn, test } from 'bun:test'
import { fireEvent, render, screen, within } from '@testing-library/react'
import App from '@/App'
import { exportDocument, hatchFor, parseDocument, type ShapeItem } from '@/document/document'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { artwork, chooseHatchTab, click, registerEditorTestHooks, savedDocument } from './editor-fixtures'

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
  chooseHatchTab('Stroke hatch')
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
  click('Save current hatch ink color')
  click('Edit hatch ink saved colors')
  const name = screen.getByRole('textbox', { name: 'Hatch ink color name' })
  fireEvent.change(name, { target: { value: 'Studio ink' } })
  fireEvent.submit(name.closest('form')!)
  click('Apply Studio ink (#432ab0) to hatch ink')
  click('Quick fill')
  expect(screen.getByRole('button', { name: 'Apply Studio ink (#432ab0) to ink' })).toBeTruthy()
})

test('adjusts solid stroke width from the toolbar and records the whole drag in one undo step', async () => {
  render(<App />)
  click('Quick stroke')
  await pick('Quick stroke mode', 'Solid')
  let dialog = within(screen.getByRole('dialog', { name: 'Quick stroke paint' }))
  const slider = dialog.getByRole('slider', { name: 'Quick stroke width' })
  const track = slider.closest('[data-slot="slider"]')!
  spyOn(track, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 12))
  fireEvent.pointerDown(track, { button: 0, pointerId: 1, clientX: 20 })
  fireEvent.pointerMove(track, { pointerId: 1, clientX: 35 })
  fireEvent.pointerMove(track, { pointerId: 1, clientX: 50 })
  fireEvent.pointerUp(track, { pointerId: 1, clientX: 50 })
  expect(artwork().querySelector('path[fill="none"][stroke-width="64.25"]')).toBeTruthy()
  expect(screen.getByRole('spinbutton', { name: 'Shape stroke width' }).getAttribute('value')).toBe('64.25')
  click('Quick stroke')
  click('Undo')
  expect((savedDocument().items[0] as ShapeItem).paint?.stroke?.width).toBe(2)

  click('Quick stroke')
  dialog = within(screen.getByRole('dialog', { name: 'Quick stroke paint' }))
  expect(dialog.getByRole('button', { name: 'Round' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(dialog.getByRole('button', { name: 'Square' }))
  expect(artwork().querySelector('path[fill="none"][stroke-linecap="square"]')).toBeTruthy()
  const saved = savedDocument()
  expect(exportDocument(saved)).toContain('stroke-width="2" stroke-linejoin="round" stroke-linecap="square"')
  expect(parseDocument(JSON.stringify(saved))).toEqual(saved)
  click('Quick stroke')
  click('Swap fill and stroke')
  const { paint } = savedDocument().items[0] as ShapeItem
  expect(paint?.stroke?.cap).toBe('square')
  expect(paint?.fill).not.toHaveProperty('cap')
})

test('updates the hatched stroke mask and motif stroke ends through their toolbar popouts', async () => {
  render(<App getGeometry={loadTestGeometry} />)
  click('Quick stroke')
  await pick('Quick stroke mode', 'Hatch')
  let dialog = within(screen.getByRole('dialog', { name: 'Quick stroke paint' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Square' }))
  expect(artwork().querySelector('mask path')?.getAttribute('stroke-linecap')).toBe('square')
  expect(exportDocument(savedDocument())).toContain('stroke="white" stroke-width="2" stroke-linecap="square"')
  click('Quick stroke')

  click('Dash')
  click('Edit motif')
  click('Quick stroke')
  dialog = within(screen.getByRole('dialog', { name: 'Quick stroke paint' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Square' }))
  const width = dialog.getByRole('spinbutton', { name: 'Quick stroke width' })
  fireEvent.change(width, { target: { value: '7.5' } })
  fireEvent.keyDown(width, { key: 'Enter' })
  const motif = screen.getByRole('img', { name: 'Motif artwork' }).querySelector('path')!
  expect(motif.getAttribute('stroke-linecap')).toBe('square')
  expect(motif.getAttribute('stroke-width')).toBe('7.5')
  expect(artwork().querySelector('defs path[id$="-motif"]')?.getAttribute('stroke-linecap')).toBe('square')
  expect(exportDocument(savedDocument())).toContain('stroke-width="7.5" stroke-linecap="square"')
  fireEvent.click(dialog.getByRole('button', { name: 'Round' }))
  expect(motif.getAttribute('stroke-linecap')).toBe('round')
})
