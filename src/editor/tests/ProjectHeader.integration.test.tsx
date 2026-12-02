/**
 * @file Exercises project restore, file opening, editable downloads, and SVG export.
 */

import { expect, spyOn, test } from 'bun:test'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Project } from '@/hatch/hatch'

import App from '@/App'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { emptyDocument, exportDocument, parseDocument } from '@/document/document'
import violetCurrent from '@/document/violet-current.hatch.json'
import { artwork, button, click, documentKey, fileInput, lightProject, openFile, projectName, registerEditorTestHooks, savedDocument, savedProject, switchTo } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

test('autorestores edits and the title on remount, and falls back safely when storage is corrupt', () => {
  const first = render(<App />)
  fireEvent.change(projectName(), { target: { value: 'Étude One' } })
  click('Cross')
  first.unmount()
  const reopened = render(<App />)
  expect(projectName().value).toBe('Étude One')
  expect(button('Cross').getAttribute('aria-pressed')).toBe('true')
  reopened.unmount()
  localStorage.setItem(documentKey, '{broken')
  render(<App />)
  expect(projectName().value).toBe('Violet Current')
  expect<unknown>(savedDocument()).toEqual(violetCurrent)
})

test('restores a saved blank artboard and uses its document name when no separate title is stored', () => {
  const blank = { ...emptyDocument, name: 'Blank study' }
  localStorage.setItem(documentKey, JSON.stringify(blank))
  render(<App />)
  expect(projectName().value).toBe('Blank study')
  expect(savedDocument()).toEqual(blank)
})

test('keeps the editor usable when browser storage is blocked', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get: () => { throw new Error('Storage blocked') },
  })
  try {
    render(<App />)
    expect(projectName().value).toBe('Violet Current')
    expect(screen.getByText('Autosave unavailable')).toBeTruthy()
    click('Dash')
    expect(button('Dash').getAttribute('aria-pressed')).toBe('true')
  } finally {
    Object.defineProperty(globalThis, 'localStorage', descriptor)
  }
})

test('opens named and older files, resets history on open, and rejects corrupt project files', async () => {
  render(<App getGeometry={loadTestGeometry} />)
  const open = spyOn(fileInput(), 'click')
  click('Open project')
  expect(open).toHaveBeenCalledTimes(1)
  click('Cross')
  switchTo('Motif')
  const named: Project = { ...lightProject, name: 'Named work', motif: 'Dot' }
  openFile('ignored.hatch.json', JSON.stringify(named))
  await waitFor(() => expect(projectName().value).toBe('Named work'))
  expect(savedProject()).toEqual(named)
  expect(artwork()).toBeTruthy()
  expect(button('Undo').disabled).toBe(true)
  openFile('older-study.hatch.json', JSON.stringify(lightProject))
  await waitFor(() => expect(projectName().value).toBe('older study'))
  openFile('malformed.hatch.json', '{broken')
  await waitFor(() => expect(document.querySelector('[role="status"]')?.textContent).toBe('Choose a valid Hatch Studio project file.'))
  expect(savedProject()).toEqual(lightProject)
  openFile('malformed.hatch.json', JSON.stringify({ ...lightProject, version: 99 }))
  await act(async () => {})
  expect(document.querySelector('[role="status"]')?.textContent).toBe('Choose a valid Hatch Studio project file.')
  expect(savedProject()).toEqual(lightProject)
})

test('downloads the current project and equivalent SVG with the correct filenames and MIME types', async () => {
  const urls = spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-test')
  const revoked = spyOn(URL, 'revokeObjectURL')
  const files: string[] = []
  const clicks = spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    files.push(this.download)
  })
  try {
    render(<App />)
    fireEvent.change(projectName(), { target: { value: 'Ink Study' } })
    click('Cross')
    click('Save project')
    expect(document.querySelector('[role="status"]')?.textContent).toBe('Project file downloaded')
    click('Export SVG')
    expect(document.querySelector('[role="status"]')?.textContent).toBe('SVG downloaded')
    expect(files).toEqual(['ink-study.hatch.json', 'ink-study.svg'])
    const [projectFile, svgFile] = urls.mock.calls.map(([blob]) => blob as Blob)
    expect(projectFile.type).toBe('application/json')
    const savedFile = parseDocument(await projectFile.text())
    expect(savedFile).toEqual({ ...savedDocument(), name: 'Ink Study' })
    expect(savedFile.items[0]).toMatchObject({ hatch: { motif: 'Cross' } })
    expect(svgFile.type).toBe('image/svg+xml')
    expect(await svgFile.text()).toBe(exportDocument(savedFile))
    await waitFor(() => expect(revoked).toHaveBeenCalledTimes(2), { timeout: 2000 })
  } finally {
    urls.mockRestore()
    revoked.mockRestore()
    clicks.mockRestore()
  }
})
