/**
 * @file Checks that fill and stroke hatch edits remain independent in the inspector and export.
 */

import { expect, test } from 'bun:test'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '@/App'
import { exportDocument, parseDocument, type ShapeItem } from '@/document/document'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { motifs } from '@/hatch/hatch'
import { artwork, chooseHatchTab, button, click, registerEditorTestHooks, savedDocument } from './editor-fixtures'

registerEditorTestHooks()

function field(role: 'textbox' | 'spinbutton', name: string, value: string) {
  const input = screen.getByRole(role, { name })
  fireEvent.change(input, { target: { value } })
  fireEvent.keyDown(input, { key: 'Enter' })
}

function pattern(selector: string) {
  const use = artwork().querySelector(`${selector} use`)!
  const motif = document.getElementById(use.getAttribute('href')!.slice(1))!
  return { path: motif.getAttribute('d'), color: motif.getAttribute('stroke'), copies: artwork().querySelectorAll(`${selector} use`).length }
}

test('edits stroke density, motif, and ink without changing the fill and exports both settings', async () => {
  render(<App />)
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Shape stroke mode' }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('option', { name: 'Hatch' }))
  const start = pattern('g[clip-path]')
  chooseHatchTab('Stroke hatch')
  expect(screen.getByRole('tab', { name: 'Stroke hatch' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.queryByRole('switch', { name: 'Show boundary fill' })).toBeNull()
  field('spinbutton', 'Density', '90')
  click('Dash')
  field('textbox', 'Ink hex', '#98345f')
  const stroke = pattern('g[mask]')
  expect(stroke).toMatchObject({ path: motifs.Dash.path, color: '#98345f' })
  expect(stroke.copies).toBeGreaterThan(start.copies)
  expect(pattern('g[clip-path]')).toEqual(start)

  chooseHatchTab('Fill hatch')
  expect(screen.getByRole('tab', { name: 'Fill hatch' }).getAttribute('aria-selected')).toBe('true')
  click('Cross')
  expect(pattern('g[mask]')).toEqual(stroke)
  expect(pattern('g[clip-path]').path).toBe(motifs.Cross.path)
  click('Undo')
  expect(pattern('g[clip-path]')).toEqual(start)
  const saved = savedDocument()
  expect(parseDocument(JSON.stringify(saved))).toEqual(saved)
  const output = exportDocument(saved)
  expect(output).toContain('href="#motif-0"')
  expect(output).toContain('href="#stroke-motif-0"')
  expect(output).toContain('stroke="#98345f"')
})

test('opens the stroke motif in isolation and preserves the fill motif during edits and reset', async () => {
  render(<App getGeometry={loadTestGeometry} />)
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Shape stroke mode' }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('option', { name: 'Hatch' }))
  chooseHatchTab('Stroke hatch')
  click('Dash')
  click('Edit motif')
  expect(screen.getByText(/Editing stroke motif for/)).toBeTruthy()
  click('Edit points')
  const edge = await screen.findByRole('button', { name: 'Add point on contour 1 segment 1' })
  fireEvent.keyDown(edge, { key: 'Enter' })
  await waitFor(() => expect(pattern('g[mask]').path).toBe('M 61 164 L 120 120 L 179 76'))
  expect(pattern('g[clip-path]').path).toBe(motifs.Ripple.path)
  click('Back to artboard')
  expect(screen.getByRole('tab', { name: 'Stroke hatch' }).getAttribute('aria-selected')).toBe('true')
  field('spinbutton', 'Density', '91')
  click('Restore sample settings')
  const layer = savedDocument().items[0] as ShapeItem
  expect(layer.strokeHatch).toMatchObject({ density: 83, motif: 'Custom' })
  expect(layer.hatch.motif).toBe('Ripple')
  expect(layer.hatch.density).toBe(20)
})
