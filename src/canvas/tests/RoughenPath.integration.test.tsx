/**
 * @file Checks fine-grained roughness adjustments, live previews, cancellation, motif
 *       propagation, and one-step undo in the editor.
 */

import { expect, test } from 'bun:test'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '@/App'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { artwork, button, click, registerEditorTestHooks, savedDocument, savedProject } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

function artboardBoundary() {
  return artwork().querySelector('clipPath path')?.getAttribute('d')
}

test('previews roughness, adjusts it, and commits once with Undo', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  const before = savedDocument()
  const initialBoundary = artboardBoundary()
  click('Roughen path')
  await waitFor(() => {
    expect(button('Apply roughness').disabled).toBe(false)
    expect(artboardBoundary()).not.toBe(initialBoundary)
  })
  expect(savedDocument()).toEqual(before)
  expect(button('Undo').disabled).toBe(true)
  click('Corner')
  expect(artboardBoundary()).not.toContain(' C ')
  click('Smooth')
  expect(artboardBoundary()).toContain(' C ')
  const amount = screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Roughness amount' })
  const slider = screen.getByRole('slider', { name: 'Roughness amount' })
  expect(amount.value).toBe('0.3')
  expect(amount.step).toBe('0.1')
  expect(slider.getAttribute('aria-valuemax')).toBe('3')

  function setField(name: string, value: string) {
    const field = screen.getByRole('spinbutton', { name })
    fireEvent.change(field, { target: { value } })
    fireEvent.keyDown(field, { key: 'Enter' })
  }

  setField('Roughness amount', '0')
  expect(button('Apply roughness').disabled).toBe(true)
  expect(artboardBoundary()).toBe(initialBoundary)
  setField('Roughness detail', '22')
  setField('Roughness seed', '99')

  setField('Roughness amount', '0.4')
  expect(amount.value).toBe('0.4')
  const subtlePreview = artboardBoundary()
  expect(subtlePreview).not.toBe(initialBoundary)
  setField('Roughness amount', '0.5')
  expect(artboardBoundary()).not.toBe(subtlePreview)

  setField('Roughness amount', '5')
  expect(amount.value).toBe('3')
  const planned = artboardBoundary()
  expect(savedDocument()).toEqual(before)
  click('Apply roughness')
  expect(artboardBoundary()).toBe(planned)
  expect(savedProject().boundary.path).toBe(planned!)
  click('Undo')
  expect(savedDocument()).toEqual(before)
  expect(button('Undo').disabled).toBe(true)
})

test('discards the live outline on Cancel or Escape', async () => {
  render(<App getGeometry={loadTestGeometry} />)
  const original = savedDocument()
  const initialBoundary = artboardBoundary()
  for (const dismiss of [() => click('Cancel'), () => fireEvent.keyDown(document.body, { key: 'Escape' })]) {
    click('Roughen path')
    await waitFor(() => expect(artboardBoundary()).not.toBe(initialBoundary))
    dismiss()
    expect(screen.queryByRole('dialog', { name: 'Roughen path' })).toBeNull()
    expect(artboardBoundary()).toBe(initialBoundary)
    expect(savedDocument()).toEqual(original)
    expect(button('Undo').disabled).toBe(true)
  }
})

test('ignores geometry that finishes loading after the roughen controls close', async () => {
  let resolveGeometry!: (kit: Awaited<ReturnType<typeof loadTestGeometry>>) => void
  const loading = new Promise<Awaited<ReturnType<typeof loadTestGeometry>>>(resolve => { resolveGeometry = resolve })
  const geometry = await loadTestGeometry()
  render(<App getGeometry={() => loading} />)
  const initialBoundary = artboardBoundary()
  click('Roughen path')
  click('Cancel')
  await act(async () => resolveGeometry(geometry))
  expect(artboardBoundary()).toBe(initialBoundary)
  expect(button('Undo').disabled).toBe(true)
})

test('roughens a motif as editable geometry and uses it in the artboard preview', async () => {
  render(<App getGeometry={loadTestGeometry} />)
  click('Dash')
  click('Edit motif')
  const motifBoundary = () => screen.getByRole('img', { name: 'Motif artwork' }).querySelector('path')?.getAttribute('d') ?? undefined
  const artboardMotif = () => artwork().querySelector('defs path[id$="-motif"]')?.getAttribute('d')
  const initial = motifBoundary()
  expect(artboardMotif()).toBe(initial)
  click('Roughen path')
  await waitFor(() => {
    expect(button('Apply roughness').disabled).toBe(false)
    expect(motifBoundary()).not.toBe(initial)
    expect(artboardMotif()).toBe(motifBoundary())
  })
  const preview = motifBoundary()
  expect(savedProject().motif).toBe('Dash')
  click('Apply roughness')
  expect(savedProject().custom?.path).toBe(preview)
  expect(savedProject().custom?.filled).toBe(false)
  expect(savedProject().custom?.path).toContain(' C ')
  expect(screen.getByRole('img', { name: 'Live hatch artwork' }).querySelector('defs path[id$="-motif"]')?.getAttribute('d'))
    .toBe(savedProject().custom?.path!)
  click('Undo')
  expect(savedProject().motif).toBe('Dash')
})

test('leaves Apply unavailable when the geometry engine fails to load', async () => {
  render(<App getGeometry={async () => { throw new Error('Unavailable') }} />)
  click('Roughen path')
  expect(await screen.findByText('This path could not be opened for roughening.', { selector: '[role="status"]' })).toBeTruthy()
  expect(button('Apply roughness').disabled).toBe(true)
})
