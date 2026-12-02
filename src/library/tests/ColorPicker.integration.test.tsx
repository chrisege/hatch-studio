/**
 * @file Exercises color selection, saved swatches, and browser storage behavior.
 */

import { expect, test } from 'bun:test'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App from '@/App'
import { exportDocument } from '@/document/document'
import { colorLibraryKey } from '@/library/color-library'
import { button, click, lightProject, openFile, projectName, registerEditorTestHooks, savedDocument, savedProject } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

function savedColors(label: string) {
  return within(screen.getByRole('group', { name: `${label} saved colors` }))
}

function renameCurrentColor(label: string, name: string) {
  const field = screen.getByRole('textbox', { name: `${label} color name` })
  fireEvent.change(field, { target: { value: name } })
  fireEvent.submit(field.closest('form')!)
}

test('commits valid hexadecimal colors for the selected shape', () => {
  render(<App />)
  const hex = screen.getByRole('textbox', { name: 'Ink hex' }) as HTMLInputElement
  fireEvent.change(hex, { target: { value: 'FF44AA' } })
  fireEvent.keyDown(hex, { key: 'Enter' })
  expect(savedProject().ink).toBe('#ff44aa')
  fireEvent.change(hex, { target: { value: 'bad' } })
  fireEvent.blur(hex)
  expect(hex.value).toBe('#ff44aa')
  fireEvent.change(hex, { target: { value: '#aa7700' } })
  fireEvent.keyDown(hex, { key: 'Escape' })
  expect(hex.value).toBe('#ff44aa')
  expect(savedProject().ink).toBe('#ff44aa')
})

test('names a hex color in Ink, applies it in Fill, and reuses it after opening another project', async () => {
  const mounted = render(<App />)
  const hex = screen.getByRole('textbox', { name: 'Ink hex' })
  fireEvent.change(hex, { target: { value: 'C2415D' } })
  fireEvent.keyDown(hex, { key: 'Enter' })
  expect(savedColors('Ink').queryByRole('list')).toBeNull()
  click('Save current ink color')
  expect(savedColors('Fill').getByRole('button', { name: 'Apply #c2415d to fill' })).toBeTruthy()
  click('Edit ink saved colors')
  renameCurrentColor('Ink', '  Berry  ')
  expect(JSON.parse(localStorage.getItem(colorLibraryKey)!)).toEqual([{ name: 'Berry', hex: '#c2415d' }])
  expect(button('Apply Berry (#c2415d) to ink').getAttribute('aria-pressed')).toBe('true')
  click('Apply Berry (#c2415d) to ink')

  expect(button('Apply Berry (#c2415d) to fill').getAttribute('aria-pressed')).toBe('false')
  click('Apply Berry (#c2415d) to fill')
  expect(savedProject()).toMatchObject({ ink: '#c2415d', paper: '#c2415d' })
  expect(exportDocument(savedDocument())).toContain('fill="#c2415d"')
  expect(JSON.stringify(savedDocument())).not.toContain('Berry')
  click('Undo')
  expect(savedProject().paper).toBe(lightProject.paper)
  mounted.unmount()

  render(<App />)
  openFile('new-study.hatch.json', JSON.stringify({ ...lightProject, name: 'New study' }))
  await waitFor(() => expect(projectName().value).toBe('New study'))
  click('Apply Berry (#c2415d) to fill')
  expect(savedProject()).toMatchObject({ ink: lightProject.ink, paper: '#c2415d' })
})

test('renames and removes a saved color without changing the current artwork', () => {
  localStorage.setItem(colorLibraryKey, JSON.stringify([{ name: 'Violet', hex: lightProject.ink.toUpperCase() }]))
  render(<App />)
  expect(screen.queryByRole('button', { name: /^Remove Violet/ })).toBeNull()
  click('Edit ink saved colors')
  expect((screen.getByRole('textbox', { name: 'Ink color name' }) as HTMLInputElement).value).toBe('Violet')
  renameCurrentColor('Ink', '  ')
  expect(button('Apply Violet (#432ab0) to ink')).toBeTruthy()
  renameCurrentColor('Ink', 'Deep violet')
  expect(JSON.parse(localStorage.getItem(colorLibraryKey)!)).toEqual([{ name: 'Deep violet', hex: '#432ab0' }])
  click('Remove Deep violet (#432ab0) from Ink saved colors')
  expect(JSON.parse(localStorage.getItem(colorLibraryKey)!)).toEqual([])
  expect(savedProject().ink).toBe('#432ab0')
})

test('updates both pickers when the library changes in another tab and leaves controls disabled when fill is hidden', () => {
  render(<App />)
  const incoming = JSON.stringify([{ name: 'Night', hex: '#112233' }])
  fireEvent(window, new StorageEvent('storage', { key: 'unrelated-storage-key', newValue: incoming }))
  expect(savedColors('Ink').queryByRole('button', { name: 'Apply Night (#112233) to ink' })).toBeNull()
  localStorage.setItem(colorLibraryKey, incoming)
  fireEvent(window, new StorageEvent('storage', { key: colorLibraryKey, newValue: incoming }))
  expect(button('Apply Night (#112233) to ink')).toBeTruthy()
  click('Apply Night (#112233) to ink')
  fireEvent.click(screen.getByRole('switch', { name: 'Show boundary fill' }))
  expect(button('Save current fill color').disabled).toBe(true)
  expect(button('Apply Night (#112233) to fill').disabled).toBe(true)
  localStorage.removeItem(colorLibraryKey)
  fireEvent(window, new StorageEvent('storage', { key: null, newValue: null }))
  expect(savedColors('Ink').queryByRole('list')).toBeNull()
  expect(savedProject().ink).toBe('#112233')
})

test('keeps saved colors usable in the session when browser storage is unavailable', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get: () => { throw new Error('Storage unavailable') },
  })
  try {
    render(<App />)
    click('Save current ink color')
    expect(savedColors('Ink').getByText('Saved for this session.')).toBeTruthy()
    click('Apply #432ab0 to fill')
    expect((screen.getByRole('textbox', { name: 'Fill hex' }) as HTMLInputElement).value).toBe('#432ab0')
  } finally {
    Object.defineProperty(globalThis, 'localStorage', descriptor)
  }
})
