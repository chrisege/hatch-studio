import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '../src/App'
import { artworkMimeType } from '../src/clipboard'
import { defaultProject, generateHatch, motifs, type Project } from '../src/hatch'
import { exportDocument, parseDocument, type ShapeItem } from '../src/document'
import PathKitInit from 'pathkit-wasm'
import { colorLibraryKey } from '../src/color-library'
import { libraryStorageKey, readLibrary, starterShapes } from '../src/shape-library'
import { dragPointer, drawPoint, prepareDrawing } from './drawing-gestures'

const projectKey = 'hatch-studio.project.v1'
const documentKey = 'hatch-studio.project.v2'
const nameKey = 'hatch-studio.name'
const lightProject = { ...defaultProject, density: 20 }

beforeEach(() => {
  localStorage.setItem(projectKey, JSON.stringify(lightProject))
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

function savedDocument() {
  return parseDocument(localStorage.getItem(documentKey)!)
}

function savedProject(): Project {
  const { items, name } = savedDocument()
  const hatch = (items[0] as ShapeItem).hatch
  return name === undefined ? { ...hatch, version: 1 } : { ...hatch, version: 1, name }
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

function switchTo(name: 'Motif' | 'Boundary' | 'Artboard') {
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
  expect(artwork().querySelector('defs path[id$="-motif"]')?.getAttribute('d')).toBe(motifs.Dash.path)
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
  const motif = () => artwork().querySelector('defs path[id$="-motif"]')!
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
  switchTo('Motif')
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
  click('Motif 1')
  expect(savedProject().custom).toEqual(custom)

  switchTo('Boundary')
  click('Rectangle')
  svg = prepareDrawing('Boundary drawing area', screen.getByLabelText)
  dragPointer(svg, [100, 100], [360, 260])
  switchTo('Artboard')
  expect(artwork().querySelector('clipPath path')?.getAttribute('d')).toBe('M 100 100 H 360 V 260 H 100 Z')
  expect(artwork().querySelector('defs path[id$="-motif"]')?.getAttribute('d')).toBe(custom.path)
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
  localStorage.setItem(documentKey, '{broken')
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

function drawRectangle(from: [number, number], to: [number, number]) {
  click('Rectangle')
  dragPointer(prepareDrawing('Artboard drawing area', screen.getByLabelText), from, to)
  click('Pointer')
}

test('starts a blank project, sizes the artboard, and gives each new shape independent hatching', () => {
  render(<App />)
  click('New project')
  expect(savedDocument().items).toEqual([])
  const settings = screen.getByText('Artboard', { selector: 'summary span' }).closest('details')!
  settings.open = true
  fireEvent.change(screen.getByLabelText('Width'), { target: { value: '800' } })
  fireEvent.change(screen.getByLabelText('Height'), { target: { value: '500' } })
  fireEvent.submit(settings.querySelector('form')!)
  expect(artwork().getAttribute('viewBox')).toBe('0 0 800 500')
  click('16:9')
  expect(savedDocument().frame).toEqual({ width: 800, height: 450 })
  drawRectangle([20, 30], [160, 180])
  click('Dot')
  drawRectangle([75, 80], [245, 210])
  click('Dash')
  fireEvent.keyDown(slider('Density'), { key: 'Home' })

  const scene = savedDocument()
  expect(scene.items).toHaveLength(2)
  expect(scene.items[0]).toMatchObject({ name: 'Shape 1', hatch: { motif: 'Dot', density: 83 } })
  expect(scene.items[1]).toMatchObject({ name: 'Shape 2', hatch: { motif: 'Dash', density: 0 } })
  expect(artwork().querySelectorAll('clipPath')).toHaveLength(2)
  expect(new Set([...artwork().querySelectorAll('[id]')].map(node => node.id)).size).toBe(4)
  const saved = exportDocument(scene)
  expect(saved).toContain('viewBox="0 0 800 450"')
  expect(saved).toContain('url(#boundary-0)')
  expect(saved).toContain('url(#boundary-1)')
})

test('duplicates, reorders, groups, hides, and deletes layers while retaining undo history', () => {
  render(<App />)
  click('Duplicate selection')
  expect(savedDocument().items.map(item => item.name)).toEqual(['Shape 1', 'Shape 1 copy'])
  expect(savedDocument().items[1]).toMatchObject({ position: { x: 20, y: 20 } })
  click('Send backward')
  expect(savedDocument().items.map(item => item.name)).toEqual(['Shape 1 copy', 'Shape 1'])
  click('Bring forward')
  expect(savedDocument().items.map(item => item.name)).toEqual(['Shape 1', 'Shape 1 copy'])
  fireEvent.click(button('Shape 1'), { shiftKey: true })
  click('Group selection')
  expect(savedDocument().items).toMatchObject([{ kind: 'group', children: [{ name: 'Shape 1' }, { name: 'Shape 1 copy' }] }])
  const name = screen.getByRole('textbox', { name: 'Layer name' })
  fireEvent.change(name, { target: { value: 'Pair' } })
  fireEvent.blur(name)
  click('Hide Pair')
  expect(artwork().querySelectorAll('clipPath')).toHaveLength(0)
  expect(exportDocument(savedDocument())).not.toContain('clipPath')
  click('Show Pair')
  click('Ungroup selection')
  expect(savedDocument().items.map(item => item.name)).toEqual(['Shape 1', 'Shape 1 copy'])
  click('Delete selection')
  expect(savedDocument().items).toEqual([])
  click('Undo')
  expect(artwork().querySelectorAll('clipPath')).toHaveLength(2)
  click('Undo')
  expect(savedDocument().items[0]).toMatchObject({ kind: 'group', name: 'Pair' })
})

test('moves selected shapes with pointer capture and keyboard nudges', () => {
  render(<App />)
  const svg = artwork() as unknown as SVGSVGElement
  Object.defineProperty(svg, 'getScreenCTM', { value: () => new DOMMatrix() })
  const hit = svg.querySelector('[data-hit]')!
  fireEvent.pointerDown(hit, { pointerId: 6, button: 0, clientX: 200, clientY: 250 })
  fireEvent.pointerMove(svg, { pointerId: 6, clientX: 221, clientY: 282 })
  expect(savedDocument().items[0]).toMatchObject({ position: { x: 0, y: 0 } })
  fireEvent.pointerUp(svg, { pointerId: 6, clientX: 221, clientY: 282 })
  expect(savedDocument().items[0]).toMatchObject({ position: { x: 21, y: 32 } })
  fireEvent.keyDown(svg, { key: 'ArrowLeft', shiftKey: true })
  expect(savedDocument().items[0]).toMatchObject({ position: { x: 11, y: 32 } })
  click('Undo')
  expect(savedDocument().items[0]).toMatchObject({ position: { x: 21, y: 32 } })
  fireEvent.pointerDown(hit, { pointerId: 7, button: 0, clientX: 200, clientY: 250 })
  fireEvent.pointerMove(svg, { pointerId: 7, clientX: 230, clientY: 281 })
  fireEvent.pointerCancel(svg, { pointerId: 7 })
  expect(savedDocument().items[0]).toMatchObject({ position: { x: 21, y: 32 } })
  fireEvent.pointerDown(svg, { button: 0 })
  expect(screen.getByText('Select a shape to edit its hatch effects.')).toBeTruthy()
})

test('applies swatches and commits valid hexadecimal colors for the selected shape', () => {
  render(<App />)
  click('Set ink to #005f73')
  expect(savedProject().ink).toBe('#005f73')
  click('Set ink to #005f73')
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

test('aligns layers and intersects selected artboard shapes through the arrange controls', async () => {
  const binary = await Bun.file(new URL('../node_modules/pathkit-wasm/bin/pathkit.wasm', import.meta.url)).arrayBuffer()
  const geometry = await PathKitInit({ wasmBinary: binary })
  render(<App getGeometry={async () => geometry} />)
  click('New project')
  drawRectangle([20, 30], [160, 180])
  drawRectangle([75, 80], [245, 210])
  screen.getByText('Arrange and combine').closest('details')!.open = true
  const arrange = screen.getByText('Arrange and combine').closest('details')!
  fireEvent.click([...arrange.querySelectorAll('button')].find(button => button.textContent === 'Artboard')!)
  click('Align left')
  await waitFor(() => expect(savedDocument().items[1]).toMatchObject({ position: { x: -75, y: 0 } }))
  fireEvent.click(button('Shape 1'), { shiftKey: true })
  click('Intersect')
  await waitFor(() => expect(savedDocument().items).toHaveLength(1))
  expect(savedDocument().items[0]).toMatchObject({
    kind: 'shape', name: 'Intersect', position: { x: 20, y: 80 },
    hatch: { boundary: { bounds: { width: 140, height: 100 } } },
  })
  click('Undo')
  expect(savedDocument().items).toHaveLength(2)
})

test('brings selected layers to front or back and distributes the selection', async () => {
  const binary = await Bun.file(new URL('../node_modules/pathkit-wasm/bin/pathkit.wasm', import.meta.url)).arrayBuffer()
  const geometry = await PathKitInit({ wasmBinary: binary })
  render(<App getGeometry={async () => geometry} />)
  click('New project')
  drawRectangle([0, 0], [30, 30])
  drawRectangle([35, 0], [65, 30])
  drawRectangle([150, 0], [180, 30])
  const arrange = screen.getByText('Arrange and combine').closest('details')!
  arrange.open = true
  click('Send to back')
  expect(savedDocument().items.map(item => item.name)).toEqual(['Shape 3', 'Shape 1', 'Shape 2'])
  click('Bring to front')
  expect(savedDocument().items.map(item => item.name)).toEqual(['Shape 1', 'Shape 2', 'Shape 3'])
  fireEvent.click(button('Shape 1'), { ctrlKey: true })
  fireEvent.click(button('Shape 2'), { shiftKey: true })
  click('Horizontal gaps')
  await waitFor(() => expect(savedDocument().items[1]).toMatchObject({ position: { x: 40, y: 0 } }))
  click('Intersect')
  await waitFor(() => expect(screen.getByText(/produced no area/)).toBeTruthy())
  expect(savedDocument().items).toHaveLength(3)
})

test('keeps editing available when the geometry engine is unavailable', async () => {
  render(<App getGeometry={async () => { throw new Error('Could not load geometry engine') }} />)
  const arrange = screen.getByText('Arrange and combine').closest('details')!
  arrange.open = true
  fireEvent.click([...arrange.querySelectorAll('button')].find(button => button.textContent === 'Artboard')!)
  click('Align left')
  await waitFor(() => expect(screen.getByText('Unable to complete the vector operation.')).toBeTruthy())
  expect(button('Align left').disabled).toBe(false)
  expect(savedProject()).toEqual(lightProject)
})

test('toggles the hatch independently of the shape fill and retains the selected hatch settings', () => {
  render(<App />)
  click('Dot')
  fireEvent.click(screen.getByRole('switch', { name: 'Show hatch' }))
  const exported = exportDocument(savedDocument())
  expect(artwork().querySelectorAll('use')).toHaveLength(0)
  expect(exported).not.toContain('<use')
  expect(exported).toContain(`fill="${lightProject.paper}"`)
  expect(savedProject()).toMatchObject({ motif: 'Dot', enabled: false })
  click('Restore sample settings')
  expect(savedProject().enabled).toBe(false)
  fireEvent.click(screen.getByRole('switch', { name: 'Show hatch' }))
  expect(artwork().querySelectorAll('use').length).toBeGreaterThan(0)
  expect(savedProject().motif).toBe('Dot')
})

function openLibrary() {
  click('Shape library')
  expect(screen.getByRole('dialog', { name: 'Shape Library' })).toBeTruthy()
}

function libraryTab(name: string) {
  fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0, ctrlKey: false })
}

test('places a library silhouette as its own layer and applies compound artwork as an undoable motif', () => {
  render(<App />)
  openLibrary()
  click('Star')
  click('Place on artboard')
  expect(screen.queryByRole('dialog')).toBeNull()
  const star = starterShapes.find(entry => entry.id === 'star')!.shape
  expect(savedDocument().items).toMatchObject([
    { name: 'Shape 1' }, { name: 'Star', position: { x: 330, y: 199 }, hatch: { boundary: star } },
  ])
  openLibrary()
  click('Ring')
  click('Use as motif')
  const artwork = savedDocument().items[1] as ShapeItem
  expect(artwork.hatch).toMatchObject({ boundary: star, motif: 'Custom', custom: { filled: true } })
  expect(exportDocument(savedDocument())).toMatch(/id="motif-1"[^>]+fill-rule="evenodd"/)
  expect(screen.getByRole('img', { name: 'Live hatch artwork' }).querySelectorAll('defs path[fill-rule="evenodd"]')).toHaveLength(2)
  click('Undo')
  expect(savedDocument().items[1]).toMatchObject({ hatch: { motif: 'Ripple' } })
  click('Undo')
  expect(savedDocument().items).toHaveLength(1)
})

test('saves and reuses a drawn shape after remount, with library edits independent from its project', async () => {
  const binary = await Bun.file(new URL('../node_modules/pathkit-wasm/bin/pathkit.wasm', import.meta.url)).arrayBuffer()
  const geometry = await PathKitInit({ wasmBinary: binary })
  const opened = render(<App getGeometry={async () => geometry} />)
  drawRectangle([25, 100], [610, 400])
  openLibrary()
  libraryTab('My shapes')
  expect(screen.getByText('Save a boundary or custom motif to build your collection.')).toBeTruthy()
  fireEvent.change(screen.getByRole('textbox', { name: 'Save selected shape' }), { target: { value: 'Wide badge' } })
  click('Save boundary')
  await waitFor(() => expect(button('Wide badge').getAttribute('aria-pressed')).toBe('true'))
  const [stored] = readLibrary(localStorage.getItem(libraryStorageKey))
  expect(stored.name).toBe('Wide badge')
  expect(stored.shape.bounds.width).toBeCloseTo(201.6)
  opened.unmount()
  render(<App getGeometry={async () => geometry} />)
  click('New project')
  openLibrary()
  libraryTab('My shapes')
  expect(button('Use as motif').disabled).toBe(true)
  click('Wide badge')
  click('Place on artboard')
  expect(savedDocument().items[0]).toMatchObject({ name: 'Wide badge', hatch: { boundary: stored.shape } })
  openLibrary()
  click('Remove saved shape')
  expect(readLibrary(localStorage.getItem(libraryStorageKey))).toEqual([])
  click('Close shape library')
  expect(savedDocument().items[0]).toMatchObject({ hatch: { boundary: stored.shape } })
})

test('fits starter shapes to a small artboard and keeps open drawings available as motifs', async () => {
  const binary = await Bun.file(new URL('../node_modules/pathkit-wasm/bin/pathkit.wasm', import.meta.url)).arrayBuffer()
  const geometry = await PathKitInit({ wasmBinary: binary })
  render(<App getGeometry={async () => geometry} />)
  openLibrary()
  click('Triangle')
  click('Use as motif')
  switchTo('Motif')
  click('Pen')
  const svg = prepareDrawing('Motif drawing area', screen.getByLabelText)
  drawPoint(svg, 20, 35)
  drawPoint(svg, 220, 35)
  fireEvent.keyDown(svg, { key: 'Enter' })
  openLibrary()
  click('Save custom motif')
  await waitFor(() => expect(button('Place on artboard').disabled).toBe(true))
  expect(screen.getByText('Open paths can be used as motifs.')).toBeTruthy()
  click('Use as motif')
  expect(savedProject().custom?.filled).toBe(false)
  const sizing = screen.getByText('Artboard', { selector: 'summary span' }).closest('details')!
  sizing.open = true
  fireEvent.change(screen.getByLabelText('Width'), { target: { value: '70' } })
  fireEvent.change(screen.getByLabelText('Height'), { target: { value: '50' } })
  fireEvent.submit(sizing.querySelector('form')!)
  openLibrary()
  libraryTab('Starter shapes')
  click('Hexagon')
  click('Place on artboard')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const inserted = savedDocument().items[1] as ShapeItem
  expect(inserted.hatch.boundary.bounds.height).toBeCloseTo(42)
  expect(inserted.position).toEqual({ x: 0, y: 0 })
})

test('recovers from bad library data and reports when shape fitting fails', async () => {
  localStorage.setItem(libraryStorageKey, '{broken')
  render(<App getGeometry={async () => { throw new Error('Geometry unavailable') }} />)
  openLibrary()
  libraryTab('My shapes')
  expect(screen.queryByRole('button', { name: 'Use as motif' })).toBeNull()
  click('Save boundary')
  await waitFor(() => expect(screen.getByText('Geometry unavailable')).toBeTruthy())
  expect(button('Save boundary').disabled).toBe(false)
  expect(savedDocument().items).toHaveLength(1)
})

function saveCurrentColor(name: string) {
  const field = screen.getByRole('textbox', { name: 'Color name' })
  fireEvent.change(field, { target: { value: name } })
  fireEvent.submit(field.closest('form')!)
}

test('names a hex color in Ink, applies it in Fill, and reuses it after opening another project', async () => {
  const mounted = render(<App />)
  const hex = screen.getByRole('textbox', { name: 'Ink hex' })
  fireEvent.change(hex, { target: { value: 'C2415D' } })
  fireEvent.keyDown(hex, { key: 'Enter' })
  click('Ink color library')
  expect(screen.getByText('Save a color to reuse it in Ink or Fill.')).toBeTruthy()
  saveCurrentColor('  Berry  ')
  expect(JSON.parse(localStorage.getItem(colorLibraryKey)!)).toEqual([{ name: 'Berry', hex: '#c2415d' }])
  expect(button('Apply Berry (#c2415d) to ink').getAttribute('aria-pressed')).toBe('true')
  click('Apply Berry (#c2415d) to ink')

  click('Fill color library')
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
  click('Fill color library')
  click('Apply Berry (#c2415d) to fill')
  expect(savedProject()).toMatchObject({ ink: lightProject.ink, paper: '#c2415d' })
})

test('renames and removes a saved color without changing the current artwork', () => {
  localStorage.setItem(colorLibraryKey, JSON.stringify([{ name: 'Violet', hex: lightProject.ink.toUpperCase() }]))
  render(<App />)
  click('Ink color library')
  expect((screen.getByRole('textbox', { name: 'Color name' }) as HTMLInputElement).value).toBe('Violet')
  saveCurrentColor('  ')
  expect(button('Apply Violet (#432ab0) to ink')).toBeTruthy()
  saveCurrentColor('Deep violet')
  expect(JSON.parse(localStorage.getItem(colorLibraryKey)!)).toEqual([{ name: 'Deep violet', hex: '#432ab0' }])
  click('Remove Deep violet (#432ab0) from My Colors')
  expect(JSON.parse(localStorage.getItem(colorLibraryKey)!)).toEqual([])
  expect(savedProject().ink).toBe('#432ab0')
})

test('updates both pickers when the library changes in another tab and leaves controls disabled when fill is hidden', () => {
  render(<App />)
  const incoming = JSON.stringify([{ name: 'Night', hex: '#112233' }])
  fireEvent(window, new StorageEvent('storage', { key: 'unrelated-storage-key', newValue: incoming }))
  click('Ink color library')
  expect(screen.queryByText('Night')).toBeNull()
  localStorage.setItem(colorLibraryKey, incoming)
  fireEvent(window, new StorageEvent('storage', { key: colorLibraryKey, newValue: incoming }))
  expect(button('Apply Night (#112233) to ink')).toBeTruthy()
  click('Apply Night (#112233) to ink')
  fireEvent.click(screen.getByRole('switch', { name: 'Show boundary fill' }))
  expect(button('Fill color library').disabled).toBe(true)
  localStorage.removeItem(colorLibraryKey)
  fireEvent(window, new StorageEvent('storage', { key: null, newValue: null }))
  click('Ink color library')
  expect(screen.getByText('Save a color to reuse it in Ink or Fill.')).toBeTruthy()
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
    click('Ink color library')
    saveCurrentColor('Session violet')
    expect(screen.getByText('Library changes are saved for this session.')).toBeTruthy()
    click('Apply Session violet (#432ab0) to ink')
    click('Fill color library')
    click('Apply Session violet (#432ab0) to fill')
    expect((screen.getByRole('textbox', { name: 'Fill hex' }) as HTMLInputElement).value).toBe('#432ab0')
  } finally {
    Object.defineProperty(globalThis, 'localStorage', descriptor)
  }
})

test('supports direct numeric entry on every hatch slider and commits each edit as one undo step', () => {
  render(<App />)
  const controls = [
    ['Density', '34', '34'],
    ['Dispersion', '72', '72'],
    ['Scale base', '1200', '1000'],
    ['Scale variation amount', '47', '47'],
    ['Rotation base', '-46', '-46'],
    ['Rotation variation amount', '81', '81'],
    ['Variation angle', '120', '120'],
    ['Stroke weight', '2.7', '2.75'],
  ]
  for (const [label, entered, expected] of controls) {
    const number = screen.getByRole('spinbutton', { name: label }) as HTMLInputElement
    fireEvent.change(number, { target: { value: entered } })
    if (label === 'Stroke weight') fireEvent.blur(number)
    else fireEvent.keyDown(number, { key: 'Enter' })
    expect(number.value).toBe(expected)
    expect(slider(label).getAttribute('aria-valuenow')).toBe(expected)
  }
  expect(savedProject()).toMatchObject({
    density: 34, dispersion: 72, scale: { base: 1000, amount: 47 },
    rotation: { base: -46, amount: 81 }, direction: 120, thickness: 2.75,
  })
  expect(parseDocument(JSON.stringify(savedDocument()))).toEqual(savedDocument())
  expect(exportDocument(savedDocument())).toContain('scale(10')
  click('Undo')
  expect(savedProject().thickness).toBe(lightProject.thickness)
  expect(savedProject().scale.base).toBe(1000)
})

test('keeps numeric fields and sliders synchronized without committing cleared or canceled drafts', () => {
  render(<App />)
  const number = screen.getByRole('spinbutton', { name: 'Density' }) as HTMLInputElement
  fireEvent.change(number, { target: { value: '' } })
  fireEvent.blur(number)
  expect(number.value).toBe(String(lightProject.density))
  fireEvent.change(number, { target: { value: '42' } })
  fireEvent.keyDown(number, { key: 'Escape' })
  fireEvent.blur(number)
  expect(number.value).toBe(String(lightProject.density))
  expect(button('Undo').disabled).toBe(true)
  fireEvent.keyDown(slider('Density'), { key: 'End' })
  expect(number.value).toBe('100')
})

test('shows the drawing tool tooltip on keyboard focus', async () => {
  render(<App />)
  const pen = button('Pen')
  fireEvent.focus(pen)
  expect((await screen.findByRole('tooltip')).textContent).toBe('Pen (P)')
  fireEvent.blur(pen)
  await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
})

async function loadTestGeometry() {
  const wasmBinary = await Bun.file(new URL('../node_modules/pathkit-wasm/bin/pathkit.wasm', import.meta.url)).arrayBuffer()
  return PathKitInit({ wasmBinary })
}

function geometryCanvas(name: 'Shape points' | 'Shape transform handles') {
  const svg = screen.getByLabelText(name) as unknown as SVGSVGElement
  if (!Object.hasOwn(svg, 'getScreenCTM')) Object.defineProperty(svg, 'getScreenCTM', { value: () => new DOMMatrix() })
  return svg
}

function dragHandle(canvas: SVGSVGElement, handle: Element, from: [number, number], to: [number, number], shiftKey = false) {
  fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientX: from[0], clientY: from[1] })
  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: to[0], clientY: to[1], shiftKey })
  expect(canvas.querySelector('.geometry-preview')).toBeTruthy()
  fireEvent.pointerUp(canvas, { pointerId: 1, clientX: to[0], clientY: to[1], shiftKey })
}

test('double-clicks a placed shape to edit points and undoes the geometry without losing the hatch', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  drawRectangle([100, 120], [260, 200])
  click('Cross')
  const before = savedDocument()
  fireEvent.doubleClick(artwork().querySelectorAll('[data-shape-id]')[1])
  const first = await screen.findByRole('button', { name: 'Contour 1 point 1' })
  expect(button('Edit points').getAttribute('aria-pressed')).toBe('true')
  const editor = geometryCanvas('Shape points')
  dragHandle(editor, first, [100, 120], [125, 140])
  const changed = (savedDocument().items[1] as ShapeItem).hatch
  expect(changed.boundary.path).toBe('M 125 140 L 260 120 L 260 200 L 100 200 Z')
  expect(changed.motif).toBe('Cross')
  expect(exportDocument(savedDocument())).toContain(changed.boundary.path)
  click('Undo')
  expect(savedDocument()).toEqual(before)
  fireEvent.keyDown(editor, { key: 'Escape' })
  expect(geometryCanvas('Shape transform handles')).toBeTruthy()
})

test('resizes and rotates a placed shape while retaining its artboard position and hatch settings', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  drawRectangle([100, 120], [260, 200])
  const editor = geometryCanvas('Shape transform handles')
  dragHandle(editor, button('Resize from bottom right'), [260, 200], [340, 220], true)
  await waitFor(() => expect(savedDocument().items[1]).toMatchObject({
    position: { x: 0, y: 0 }, hatch: { boundary: { bounds: { x: 100, y: 120, width: 240, height: 120 } } },
  }))
  dragHandle(editor, button('Rotate shape'), [220, 96], [304, 180], true)
  await waitFor(() => expect(savedDocument().items[1]).toMatchObject({
    hatch: { boundary: { bounds: { x: 160, y: 60, width: 120, height: 240 } } },
  }))
  fireEvent.keyDown(button('Rotate shape'), { key: 'ArrowRight', shiftKey: true })
  await waitFor(() => expect((savedDocument().items[1] as ShapeItem).hatch.boundary.bounds.width).toBeGreaterThan(120))
  click('Undo')
  expect((savedDocument().items[1] as ShapeItem).hatch.boundary.bounds.width).toBe(120)
})

test('edits Bézier handles, nudges an anchor, and discards canceled point edits', async () => {
  const geometry = await loadTestGeometry()
  render(<App getGeometry={async () => geometry} />)
  click('Edit points')
  const first = await screen.findByRole('button', { name: 'Contour 1 point 1' })
  const editor = geometryCanvas('Shape points')
  fireEvent.focus(first)
  const incoming = button('Incoming curve handle')
  dragHandle(editor, incoming, [130, 419], [140, 410])
  expect(savedProject().boundary.path).toContain('140 410 128 336')
  const old = savedProject().boundary.path
  fireEvent.keyDown(first, { key: 'ArrowRight', shiftKey: true })
  expect(savedProject().boundary.path).toStartWith('M 138 336')
  const itemAfterNudge = savedProject().boundary.path
  expect(itemAfterNudge).not.toBe(old)
  fireEvent.pointerDown(first, { pointerId: 1, button: 0, clientX: 138, clientY: 336 })
  fireEvent.pointerMove(editor, { pointerId: 1, clientX: 150, clientY: 370 })
  fireEvent.pointerCancel(editor, { pointerId: 1 })
  expect(editor.querySelector('.geometry-preview')).toBeNull()
  fireEvent.pointerDown(first, { pointerId: 1, button: 0, clientX: 138, clientY: 336 })
  fireEvent.pointerMove(editor, { pointerId: 1, clientX: 151, clientY: 371 })
  fireEvent.keyDown(editor, { key: 'Escape' })
  expect(savedProject().boundary.path).toBe(itemAfterNudge)
  expect(editor.querySelector('.geometry-preview')).toBeNull()
})

test('reports an unavailable geometry engine without losing the selected shape', async () => {
  render(<App getGeometry={async () => { throw new Error('Unavailable') }} />)
  click('Edit points')
  await screen.findByText('This shape could not be opened for point editing.')
  fireEvent.keyDown(document.body, { key: 'Escape' })
  const editor = geometryCanvas('Shape transform handles')
  dragHandle(editor, button('Resize from bottom right'), [794, 545], [850, 580])
  await screen.findByText('Unavailable')
  expect(savedProject()).toEqual(lightProject)
})

test('edits, previews, and exports independent stroke variation for the selected shape', () => {
  render(<App />)
  const select = screen.getByRole('combobox', { name: 'Stroke variation' })
  fireEvent.keyDown(select, { key: 'Enter' })
  fireEvent.click(screen.getByRole('option', { name: 'Linear' }))
  const amount = screen.getByRole('spinbutton', { name: 'Stroke variation amount' })
  fireEvent.change(amount, { target: { value: '2.75' } })
  fireEvent.keyDown(amount, { key: 'Enter' })
  expect(savedProject()).toMatchObject({ thickness: lightProject.thickness, strokeVariation: { mode: 'Linear', amount: 2.75 } })
  const useWidths = [...artwork().querySelectorAll('use')].map(copy => copy.getAttribute('stroke-width'))
  expect(useWidths).not.toContain(null)
  expect(new Set(useWidths).size).toBeGreaterThan(2)
  expect(exportDocument(savedDocument())).toContain(`stroke-width="${useWidths[0]}"`)
  click('Undo')
  expect(artwork().querySelector('use')?.getAttribute('stroke-width')).toBeNull()
  expect(savedProject().strokeVariation).toEqual({ mode: 'Linear', amount: 0 })
})

test('names two drawn motifs and makes them selectable on every shape after reopening the project', async () => {
  const mounted = render(<App />)
  click('Draw motif')
  click('Rectangle')
  let svg = prepareDrawing('Motif drawing area', screen.getByLabelText)
  dragPointer(svg, [20, 35], [150, 100])
  click('Ellipse')
  svg = prepareDrawing('Motif drawing area', screen.getByLabelText)
  dragPointer(svg, [40, 20], [180, 180])
  function renameMotif(name: string) {
    const input = screen.getByRole('textbox', { name: 'Motif name' })
    fireEvent.change(input, { target: { value: name } })
    fireEvent.blur(input)
  }
  renameMotif('Oval mark')
  click('Motif 1')
  renameMotif('Block mark')
  const [block, oval] = savedDocument().customMotifs!
  expect([block.name, oval.name]).toEqual(['Block mark', 'Oval mark'])

  switchTo('Artboard')
  drawRectangle([100, 120], [250, 200])
  expect(button('Block mark').getAttribute('aria-pressed')).toBe('false')
  click('Oval mark')
  expect(savedDocument().items).toMatchObject([
    { hatch: { motif: 'Custom', customId: block.id, custom: block.shape } },
    { hatch: { motif: 'Custom', customId: oval.id, custom: oval.shape } },
  ])
  click('Shape 1')
  click('Oval mark')
  expect(savedDocument().items[0]).toMatchObject({ hatch: { customId: oval.id } })
  click('Undo')
  expect(savedDocument().items[0]).toMatchObject({ hatch: { customId: block.id } })

  const file = JSON.stringify({ ...savedDocument(), name: 'Motif study' })
  mounted.unmount()
  render(<App />)
  openFile('study.hatch.json', file)
  await waitFor(() => expect(projectName().value).toBe('Motif study'))
  expect(button('Oval mark').getAttribute('aria-pressed')).toBe('true')
  click('Block mark')
  expect(savedDocument().items[1]).toMatchObject({ hatch: { customId: block.id } })
  expect(exportDocument(savedDocument())).toContain(block.shape.path)
})

test('reuses a named Shape Library motif when applying it again to a different shape', () => {
  render(<App />)
  openLibrary()
  click('Star')
  click('Use as motif')
  const motif = savedDocument().customMotifs![0]
  expect(motif.name).toBe('Star')
  drawRectangle([110, 130], [270, 210])
  openLibrary()
  click('Star')
  click('Use as motif')
  expect(savedDocument().customMotifs).toEqual([motif])
  expect(savedDocument().items.map(item => (item as ShapeItem).hatch.customId)).toEqual([motif.id, motif.id])
  click('Restore sample settings')
  expect(button('Star').getAttribute('aria-pressed')).toBe('true')
})

test('shows a distinct editable 0–255 seed only for Random variation and restores it with Undo', () => {
  render(<App />)
  for (const name of ['Scale', 'Rotation', 'Stroke']) {
    const label = `${name} random seed`
    expect(screen.queryByRole('slider', { name: label })).toBeNull()
    const mode = screen.getByRole('combobox', { name: `${name} variation` })
    fireEvent.keyDown(mode, { key: 'Enter' })
    fireEvent.click(screen.getByRole('option', { name: 'Random' }))
    const seed = screen.getByRole<HTMLInputElement>('spinbutton', { name: label })
    expect(seed.value).toBe('0')
    expect(slider(label).getAttribute('aria-valuemax')).toBe('255')
    fireEvent.change(seed, { target: { value: '192' } })
    fireEvent.keyDown(seed, { key: 'Enter' })
    expect(slider(label).getAttribute('aria-valuenow')).toBe('192')
    click('Undo')
    expect(seed.value).toBe('0')
    click('Redo')
    expect(seed.value).toBe('192')
  }
  expect(savedProject()).toMatchObject({
    scale: { randomSeed: 192 }, rotation: { randomSeed: 192 }, strokeVariation: { randomSeed: 192 },
  })
  const scale = screen.getByRole('combobox', { name: 'Scale variation' })
  fireEvent.keyDown(scale, { key: 'Enter' })
  fireEvent.click(screen.getByRole('option', { name: 'Linear' }))
  expect(screen.queryByRole('slider', { name: 'Scale random seed' })).toBeNull()
  expect(savedProject().scale.randomSeed).toBe(192)
})

test('copies and pastes selected artwork with a fresh ID and undoes the paste in one step', () => {
  render(<App />)
  click('Dot')
  const clipboardData = new DataTransfer()
  const svg = artwork()
  expect(fireEvent.copy(svg, { clipboardData })).toBe(false)
  expect(clipboardData.getData(artworkMimeType)).toContain('hatch-studio-items')
  expect(fireEvent.paste(svg, { clipboardData })).toBe(false)
  const [original, copy] = savedDocument().items as ShapeItem[]
  expect(copy).toMatchObject({ name: 'Shape 1 copy', position: { x: 20, y: 20 }, hatch: original.hatch })
  expect(copy.id).not.toBe(original.id)
  expect(button('Shape 1 copy').getAttribute('aria-pressed')).toBe('true')
  click('Undo')
  expect(savedDocument().items).toHaveLength(1)
  click('Redo')
  expect(savedDocument().items).toHaveLength(2)
})

test('pastes clipboard artwork into another project and leaves input and foreign clipboard text alone', () => {
  render(<App />)
  const clipboardData = new DataTransfer()
  const input = projectName()
  clipboardData.setData('text/plain', 'plain user text')
  expect(fireEvent.copy(input, { clipboardData })).toBe(true)
  expect(clipboardData.getData('text/plain')).toBe('plain user text')
  expect(fireEvent.paste(artwork(), { clipboardData })).toBe(true)
  fireEvent.copy(artwork(), { clipboardData })
  expect(fireEvent.paste(input, { clipboardData })).toBe(true)
  expect(savedDocument().items).toHaveLength(1)
  const plainOnly = new DataTransfer()
  plainOnly.setData('text/plain', clipboardData.getData('text/plain'))
  click('New project')
  expect(fireEvent.paste(artwork(), { clipboardData: plainOnly })).toBe(false)
  expect(savedDocument().items).toMatchObject([{ name: 'Shape 1 copy' }])
})
