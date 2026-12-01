import { expect, test } from 'bun:test'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '@/App'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { button, click, registerEditorTestHooks, savedDocument, savedProject } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

test('previews roughness, adjusts it, and commits once with Undo', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  const before = savedDocument()
  click('Roughen path')
  await waitFor(() => expect(button('Apply roughness').disabled).toBe(false))
  expect(savedDocument()).toEqual(before)
  click('Corner')
  const preview = screen.getByRole('img', { name: 'Roughened path preview' }).querySelector('path')!
  expect(preview.getAttribute('d')).not.toContain(' C ')
  click('Smooth')
  expect(preview.getAttribute('d')).toContain(' C ')
  for (const [name, value] of [['Roughness amount', '0'], ['Roughness detail', '22'],
    ['Roughness seed', '99'], ['Roughness amount', '5']]) {
    const field = screen.getByRole('spinbutton', { name })
    fireEvent.change(field, { target: { value } })
    fireEvent.keyDown(field, { key: 'Enter' })
    if (value === '0') expect(button('Apply roughness').disabled).toBe(true)
  }
  const planned = preview.getAttribute('d')
  click('Apply roughness')
  expect(savedProject().boundary.path).toBe(planned!)
  click('Undo')
  expect(savedDocument()).toEqual(before)
  expect(button('Undo').disabled).toBe(true)
})

test('roughens a motif as editable geometry and uses it in the artboard preview', async () => {
  render(<App getGeometry={loadTestGeometry} />)
  click('Dash')
  click('Edit motif')
  click('Roughen path')
  await waitFor(() => expect(button('Apply roughness').disabled).toBe(false))
  click('Apply roughness')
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
