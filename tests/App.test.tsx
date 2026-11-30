import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '../src/App'
import { defaultProject, exportArtwork, generateHatch, motifs, parseProject, type Project } from '../src/hatch'
import { dragPointer, drawPoint, prepareDrawing } from './drawing-gestures'

const projectKey = 'hatch-studio.project.v1'
const nameKey = 'hatch-studio.name'
const lightProject = { ...defaultProject, density: 20 }

beforeEach(() => {
  localStorage.setItem(projectKey, JSON.stringify(lightProject))
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

function savedProject() {
  return parseProject(localStorage.getItem(projectKey)!)
}

function button(name: string) {
  return screen.getByRole('button', { name }) as HTMLButtonElement
}

function click(name: string) {
  fireEvent.click(button(name))
}

function artwork() {
  return screen.getByRole('img', { name: 'Live hatch artwork' })
}

function slider(name: string) {
  return screen.getByRole('slider', { name })
}

function projectName() {
  return screen.getByRole('textbox', { name: 'Project name' }) as HTMLInputElement
}

function switchTo(name: 'Motif' | 'Boundary' | 'Preview') {
  fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0, ctrlKey: false })
  expect(screen.getByRole('tabpanel', { name })).toBeTruthy()
}

function fileInput() {
  return document.querySelector<HTMLInputElement>('input[type="file"]')!
}

function openFile(filename: string, data: string) {
  const file = new File([data], filename, { type: 'application/json' })
  fireEvent.change(fileInput(), { target: { files: [file] } })
}

test('starts with the sample and renders the hatch as one shared motif clipped to the boundary', () => {
  localStorage.clear()
  render(<App />)
  expect(projectName().value).toBe('Violet Current')
  expect(screen.getByText('Saved locally')).toBeTruthy()
  expect(savedProject()).toEqual(defaultProject)
  expect(artwork().getAttribute('viewBox')).toBe('0 0 900 620')
  expect(artwork().querySelector('clipPath path')?.getAttribute('clip-rule')).toBe('evenodd')
  expect(artwork().querySelector('clipPath path')?.getAttribute('d')).toBe(defaultProject.boundary.path)
  expect(artwork().querySelectorAll('use')).toHaveLength(generateHatch(defaultProject).length)
  expect(artwork().querySelector('use')?.getAttribute('transform')).toBe(generateHatch(defaultProject)[0].transform)
  expect(button('Undo').disabled).toBe(true)
  expect(button('Redo').disabled).toBe(true)
})

test('updates live density and supports undo, redo, keyboard history, and a fresh edit after undo', () => {
  render(<App />)
  const count = artwork().querySelectorAll('use').length
  fireEvent.keyDown(slider('Density'), { key: 'Home' })
  expect(savedProject().density).toBe(0)
  expect(artwork().querySelectorAll('use').length).toBeLessThan(count)
  click('Undo')
  expect(savedProject().density).toBe(lightProject.density)
  click('Redo')
  expect(savedProject().density).toBe(0)
  fireEvent.keyDown(slider('Density'), { key: 'z', ctrlKey: true })
  expect(savedProject().density).toBe(lightProject.density)
  fireEvent.keyDown(slider('Density'), { key: 'z', metaKey: true, shiftKey: true })
  expect(savedProject().density).toBe(0)
  fireEvent.keyDown(projectName(), { key: 'z', ctrlKey: true })
  expect(savedProject().density).toBe(0)
  fireEvent.keyDown(slider('Density'), { key: 'z', ctrlKey: true })
  click('Dash')
  expect(savedProject().motif).toBe('Dash')
  expect(artwork().querySelector('#art-motif')?.getAttribute('d')).toBe(motifs.Dash.path)
  expect(button('Redo').disabled).toBe(true)
})

test('undoes a whole slider drag together and stops grouping on pointer release or cancellation', () => {
  render(<App />)
  const density = slider('Density')
  const track = density.closest('[data-slot="slider"]')!
  spyOn(track, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 12))
  fireEvent.pointerDown(track, { button: 0, pointerId: 3, clientX: 25 })
  fireEvent.pointerMove(track, { pointerId: 3, clientX: 35 })
  fireEvent.pointerMove(track, { pointerId: 3, clientX: 45 })
  fireEvent.pointerUp(track, { pointerId: 3, clientX: 45 })
  expect(savedProject().density).toBe(45)
  click('Undo')
  expect(savedProject().density).toBe(20)
  expect(button('Undo').disabled).toBe(true)
  fireEvent.pointerDown(track, { button: 0, pointerId: 4, clientX: 35 })
  fireEvent.pointerCancel(track, { pointerId: 4 })
  fireEvent.keyDown(density, { key: 'ArrowRight' })
  expect(savedProject().density).toBe(36)
  click('Undo')
  expect(savedProject().density).toBe(35)
  click('Undo')
  expect(savedProject().density).toBe(20)
})

test('adjusts independent transform settings and hides controls that constant modes do not need', () => {
  render(<App />)
  fireEvent.keyDown(slider('Scale base'), { key: 'ArrowRight' })
  fireEvent.keyDown(slider('Scale variation amount'), { key: 'ArrowLeft' })
  fireEvent.keyDown(slider('Rotation base'), { key: 'ArrowRight' })
  fireEvent.keyDown(slider('Rotation variation amount'), { key: 'ArrowLeft' })
  fireEvent.keyDown(slider('Variation angle'), { key: 'ArrowRight' })
  expect(savedProject()).toMatchObject({
    scale: { mode: 'Linear', base: 107, amount: 41 },
    rotation: { mode: 'Linear', base: -21, amount: 144 },
    direction: 25,
  })
  for (const label of ['Scale', 'Rotation']) {
    const select = screen.getByRole('combobox', { name: `${label} variation` })
    fireEvent.keyDown(select, { key: 'Enter' })
    fireEvent.click(screen.getByRole('option', { name: 'Constant' }))
    expect(screen.queryByRole('slider', { name: `${label} variation amount` })).toBeNull()
  }
  expect(screen.queryByRole('slider', { name: 'Variation angle' })).toBeNull()
  expect(savedProject()).toMatchObject({ scale: { mode: 'Constant' }, rotation: { mode: 'Constant' } })
})

test('changes ink, fill, stroke, dispersion, and seed, then restores settings without replacing the motif', () => {
  render(<App />)
  click('Dot')
  const motif = () => artwork().querySelector('#art-motif')!
  fireEvent.input(screen.getByLabelText('Ink'), { target: { value: '#102030' } })
  fireEvent.input(screen.getByLabelText('Fill'), { target: { value: '#abcdef' } })
  fireEvent.keyDown(slider('Stroke weight'), { key: 'ArrowRight' })
  fireEvent.keyDown(slider('Dispersion'), { key: 'ArrowRight' })
  const seed = spyOn(crypto, 'getRandomValues').mockImplementation(<T extends ArrayBufferView | null>(array: T): T => {
    if (array instanceof Uint32Array) array[0] = 726
    return array
  })
  try { click('Shuffle seed') } finally { seed.mockRestore() }
  expect(savedProject()).toMatchObject({ ink: '#102030', paper: '#abcdef', thickness: 1.5, dispersion: 11, seed: 726 })
  expect(motif().getAttribute('fill')).toBe('#102030')
  expect(motif().getAttribute('stroke')).toBe('#102030')
  expect(Number(motif().getAttribute('stroke-width'))).toBeCloseTo(1.5 * 176 / 36)
  expect(artwork().querySelector('path[fill="#abcdef"]')).toBeTruthy()
  fireEvent.click(screen.getByRole('switch', { name: 'Show boundary fill' }))
  expect(savedProject().keepFill).toBe(false)
  expect(artwork().querySelector('path[fill="#abcdef"]')).toBeNull()
  expect((screen.getByLabelText('Fill') as HTMLInputElement).disabled).toBe(true)
  click('Restore sample settings')
  expect(document.querySelector('[role="status"]')?.textContent).toBe('Sample settings restored')
  expect(savedProject()).toEqual({ ...defaultProject, motif: 'Dot' })
})

test('draws custom source and boundary shapes through the editor and reuses the source after switching presets', () => {
  render(<App />)
  fireEvent.keyDown(projectName(), { key: 'p' })
  expect(artwork()).toBeTruthy()
  fireEvent.keyDown(document.body, { key: 'p', altKey: true })
  expect(artwork()).toBeTruthy()
  fireEvent.keyDown(document.body, { key: 'p' })
  let svg = prepareDrawing('Motif drawing area', screen.getByLabelText)
  drawPoint(svg, 40, 40)
  dragPointer(svg, [120, 100], [135, 110])
  expect(document.activeElement).toBe(svg)
  fireEvent.keyDown(svg, { key: 'Enter' })
  expect(savedProject().motif).toBe('Custom')
  const custom = savedProject().custom!
  expect(custom.path).toBe('M 40 40 C 40 40 105 90 120 100')
  click('Cross')
  click('Custom motif')
  expect(savedProject().custom).toEqual(custom)

  switchTo('Boundary')
  click('Rectangle')
  svg = prepareDrawing('Boundary drawing area', screen.getByLabelText)
  dragPointer(svg, [100, 100], [360, 260])
  switchTo('Preview')
  expect(artwork().querySelector('clipPath path')?.getAttribute('d')).toBe('M 100 100 H 360 V 260 H 100 Z')
  expect(artwork().querySelector('#art-motif')?.getAttribute('d')).toBe(custom.path)
  click('Restore sample settings')
  expect(savedProject().boundary.path).toBe('M 100 100 H 360 V 260 H 100 Z')
  expect(savedProject().custom).toEqual(custom)
})

test('zooms within bounds and resets the fit when switching artboards', () => {
  render(<App />)
  for (let n = 0; n < 4; n++) click('Zoom in')
  expect(button('Zoom in').disabled).toBe(true)
  expect(screen.getByText('200%')).toBeTruthy()
  click('Fit artboard')
  expect(screen.getByText('100%')).toBeTruthy()
  click('Zoom out')
  click('Zoom out')
  expect(button('Zoom out').disabled).toBe(true)
  expect(screen.getByText('50%')).toBeTruthy()
  switchTo('Motif')
  expect(screen.getByText('100%')).toBeTruthy()
  expect(button('Pointer').getAttribute('aria-pressed')).toBe('true')
})

test('autorestores edits and the title on remount, and falls back safely when storage is corrupt', () => {
  const first = render(<App />)
  fireEvent.change(projectName(), { target: { value: 'Étude One' } })
  click('Cross')
  first.unmount()
  const reopened = render(<App />)
  expect(projectName().value).toBe('Étude One')
  expect(button('Cross').getAttribute('aria-pressed')).toBe('true')
  reopened.unmount()
  localStorage.setItem(projectKey, '{broken')
  render(<App />)
  expect(savedProject()).toEqual(defaultProject)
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
  render(<App />)
  const open = spyOn(fileInput(), 'click')
  click('Open project')
  expect(open).toHaveBeenCalledTimes(1)
  click('Cross')
  switchTo('Boundary')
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
    expect(parseProject(await projectFile.text())).toEqual({ ...lightProject, motif: 'Cross', name: 'Ink Study' })
    expect(svgFile.type).toBe('image/svg+xml')
    expect(await svgFile.text()).toBe(exportArtwork({ ...lightProject, motif: 'Cross' }))
    await waitFor(() => expect(revoked).toHaveBeenCalledTimes(2), { timeout: 2000 })
  } finally {
    urls.mockRestore()
    revoked.mockRestore()
    clicks.mockRestore()
  }
})
