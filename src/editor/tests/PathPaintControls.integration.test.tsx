/**
 * @file Checks fill and stroke mode changes, geometry, and export through paint controls.
 */

import { expect, test } from 'bun:test'
import { fireEvent, render, screen } from '@testing-library/react'
import App from '@/App'
import { exportDocument, parseDocument, type ShapeItem } from '@/document/document'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { artwork, chooseHatchTab, click, registerEditorTestHooks, savedDocument, savedProject } from './editor-fixtures'

registerEditorTestHooks()

async function pickMode(name: string, mode: string) {
  fireEvent.keyDown(screen.getByRole('combobox', { name }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('option', { name: mode }))
}

function setNumberOrHex(role: 'textbox' | 'spinbutton', name: string, value: string) {
  const input = screen.getByRole(role, { name })
  fireEvent.change(input, { target: { value } })
  fireEvent.keyDown(input, { key: 'Enter' })
}

test('sets solid shape fill and stroke independently, including stroke width and transparent paint', async () => {
  render(<App />)
  const original = savedDocument()
  const path = savedProject().boundary.path
  await pickMode('Shape fill mode', 'Solid')
  setNumberOrHex('textbox', 'Shape fill hex', '#112233')
  expect(artwork().querySelector('[fill="#112233"]')?.getAttribute('d')).toBe(path)
  expect(artwork().querySelector('clipPath')).toBeNull()
  await pickMode('Shape stroke mode', 'Solid')
  setNumberOrHex('textbox', 'Shape stroke hex', '#c05371')
  setNumberOrHex('spinbutton', 'Shape stroke width', '15.5')
  expect(artwork().querySelector('[stroke="#c05371"]')?.getAttribute('stroke-width')).toBe('15.5')
  const completed = savedDocument()
  const exported = exportDocument(completed)
  expect(exported).toContain('fill="#112233"')
  expect(exported).toContain('stroke="#c05371" stroke-width="15.5"')
  expect(parseDocument(JSON.stringify(completed))).toEqual(completed)
  await pickMode('Shape fill mode', 'Transparent')
  expect(artwork().querySelector('[fill="#112233"]')).toBeNull()
  expect(artwork().querySelector('[stroke="#c05371"]')).toBeTruthy()
  await pickMode('Shape stroke mode', 'Transparent')
  expect(artwork().querySelector('[stroke="#c05371"]')).toBeNull()
  expect(exportDocument(savedDocument())).not.toContain('<path')
  click('Undo')
  expect(artwork().querySelector('[stroke="#c05371"]')).toBeTruthy()
  expect((original.items[0] as ShapeItem).paint).toBeUndefined()
})

test('masks repeats to the actual stroke band and can hatch both paint regions', async () => {
  render(<App />)
  fireEvent.click(screen.getByRole('switch', { name: 'Show hatch' }))
  await pickMode('Shape fill mode', 'Transparent')
  await pickMode('Shape stroke mode', 'Hatch')
  setNumberOrHex('spinbutton', 'Shape stroke width', '20')
  expect(savedProject().enabled).toBe(false)
  expect((savedDocument().items[0] as ShapeItem).strokeHatch?.enabled).toBe(true)
  const mask = artwork().querySelector('mask')!
  expect(mask.querySelector('path')?.getAttribute('stroke-width')).toBe('20')
  expect(artwork().querySelector('clipPath')).toBeNull()
  expect(artwork().querySelector('g[mask] use')).toBeTruthy()
  expect(exportDocument(savedDocument())).toContain('mask="url(#boundary-0-stroke)"')
  expect(exportDocument(savedDocument())).not.toContain('<clipPath')
  await pickMode('Shape fill mode', 'Hatch')
  expect(artwork().querySelector('g[clip-path] use')).toBeTruthy()
  expect(artwork().querySelector('g[mask] use')).toBeTruthy()
  fireEvent.click(screen.getByRole('switch', { name: 'Show hatch' }))
  expect(artwork().querySelector('mask')).toBeTruthy()
  expect(artwork().querySelector('clipPath')).toBeNull()
  chooseHatchTab('Stroke hatch')
  fireEvent.click(screen.getByRole('switch', { name: 'Show hatch' }))
  setNumberOrHex('spinbutton', 'Shape stroke width', '30')
  expect(savedProject().enabled).toBe(false)
  expect(artwork().querySelector('mask')).toBeNull()
})

test('styles the motif itself and updates the artboard without offering a nested hatch', async () => {
  render(<App getGeometry={loadTestGeometry} />)
  click('Dot')
  click('Edit motif')
  const name = 'Motif fill mode'
  fireEvent.keyDown(screen.getByRole('combobox', { name }), { key: 'Enter' })
  expect(await screen.findByRole('option', { name: 'Transparent' })).toBeTruthy()
  expect(screen.queryByRole('option', { name: 'Hatch' })).toBeNull()
  fireEvent.click(screen.getByRole('option', { name: 'Transparent' }))
  expect(savedProject().motif).toBe('Custom')
  expect(artwork().querySelector('defs path[id$="-motif"]')?.getAttribute('fill')).toBe('none')
  await pickMode(name, 'Solid')
  setNumberOrHex('textbox', 'Motif fill hex', '#123456')
  setNumberOrHex('textbox', 'Motif stroke hex', '#abcdef')
  setNumberOrHex('spinbutton', 'Motif stroke width', '8')
  const motif = artwork().querySelector('defs path[id$="-motif"]')!
  expect(motif.getAttribute('fill')).toBe('#123456')
  expect(motif.getAttribute('stroke')).toBe('#abcdef')
  expect(motif.getAttribute('stroke-width')).toBe('8')
  expect(screen.getByRole('img', { name: 'Motif artwork' }).querySelector('path')?.getAttribute('stroke')).toBe('#abcdef')
  expect(exportDocument(savedDocument())).toContain('fill="#123456" stroke="#abcdef" stroke-width="8"')
  await pickMode('Motif stroke mode', 'Transparent')
  expect(motif.getAttribute('stroke')).toBe('none')
  click('Undo')
  expect(motif.getAttribute('stroke')).toBe('#abcdef')
})
