import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '../src/App'
import { defaultProject, generateHatch, motifs, type Project } from '../src/hatch'
import { exportDocument, parseDocument, type ShapeItem } from '../src/document'
import PathKitInit from 'pathkit-wasm'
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
  click('Custom motif')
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
