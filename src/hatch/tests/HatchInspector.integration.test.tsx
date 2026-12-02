/**
 * @file Exercises hatch inspector controls, live rendering, and gesture history.
 */

import { expect, spyOn, test } from 'bun:test'
import { fireEvent, render, screen } from '@testing-library/react'
import App from '@/App'
import { defaultProject, motifs } from '@/hatch/hatch'
import { exportDocument, parseDocument } from '@/document/document'
import { artwork, button, click, lightProject, projectName, registerEditorTestHooks, savedDocument, savedProject, slider } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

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

test('edits density and dispersion modes and steers them with a separate distribution angle', () => {
  render(<App />)
  expect(screen.queryByRole('slider', { name: 'Distribution angle' })).toBeNull()
  const firstTransform = artwork().querySelector('use')?.getAttribute('transform')
  function choose(label: string, mode: string) {
    fireEvent.keyDown(screen.getByRole('combobox', { name: label }), { key: 'Enter' })
    fireEvent.click(screen.getByRole('option', { name: mode }))
  }
  choose('Repeat arrangement', 'Linear')
  expect(artwork().querySelector('use')?.getAttribute('transform')).not.toBe(firstTransform)
  fireEvent.keyDown(slider('Density variation amount'), { key: 'ArrowRight' })
  choose('Dispersion variation', 'Random')
  fireEvent.keyDown(slider('Dispersion random seed'), { key: 'End' })
  const angle = screen.getByRole('spinbutton', { name: 'Distribution angle' })
  fireEvent.change(angle, { target: { value: '90' } })
  fireEvent.keyDown(angle, { key: 'Enter' })
  expect(savedProject()).toMatchObject({
    densityVariation: { mode: 'Linear', amount: 26 },
    dispersionVariation: { mode: 'Random', amount: 25, randomSeed: 255 },
    distributionDirection: 90, direction: lightProject.direction,
  })
  click('Undo')
  expect(savedProject().distributionDirection).toBeUndefined()
  choose('Repeat arrangement', 'Constant')
  choose('Dispersion variation', 'Constant')
  expect(screen.queryByRole('slider', { name: 'Distribution angle' })).toBeNull()
  expect(savedProject()).toMatchObject({ repeatLayout: 'Grid', densityVariation: { mode: 'Constant' } })
})

test('offers all five arrangements directly and preserves the saved staggered layout until a choice is made', () => {
  render(<App />)
  const arrangement = screen.getByRole('combobox', { name: 'Repeat arrangement' })
  expect(arrangement.textContent).toBe('Saved layout')
  expect(savedProject()).toEqual(lightProject)
  for (const mode of ['Constant', 'Linear', 'Reflect', 'Symmetric', 'Random']) {
    fireEvent.keyDown(arrangement, { key: 'Enter' })
    expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['Constant', 'Linear', 'Reflect', 'Symmetric', 'Random'])
    fireEvent.click(screen.getByRole('option', { name: mode }))
    expect(arrangement.textContent).toBe(mode)
    const angle = screen.queryByRole('slider', { name: 'Distribution angle' })
    if (mode === 'Constant' || mode === 'Random') expect(angle).toBeNull()
    else expect(angle?.closest('.variation')).toBe(arrangement.closest('.variation'))
    expect(savedProject()).toMatchObject({
      repeatLayout: mode === 'Random' ? 'Staggered' : 'Grid',
      densityPlacement: mode === 'Random' ? 'Scattered' : 'Regular',
      densityVariation: { mode },
    })
  }
  fireEvent.keyDown(slider('Density random seed'), { key: 'End' })
  expect(savedProject().densityVariation?.randomSeed).toBe(255)
  click('Undo')
  expect(arrangement.textContent).toBe('Random')
  click('Undo')
  expect(arrangement.textContent).toBe('Symmetric')
  expect(savedProject().densityPlacement).toBe('Regular')
})

test('rotates the constant grid independently of the distribution and transform angles', () => {
  render(<App />)
  const arrangement = screen.getByRole('combobox', { name: 'Repeat arrangement' })
  fireEvent.keyDown(arrangement, { key: 'Enter' })
  fireEvent.click(screen.getByRole('option', { name: 'Constant' }))
  const original = artwork().querySelector('use')?.getAttribute('transform')
  const angle = screen.getByRole('spinbutton', { name: 'Grid angle' })
  fireEvent.change(angle, { target: { value: '90' } })
  fireEvent.keyDown(angle, { key: 'Enter' })
  expect(savedProject()).toMatchObject({ gridDirection: 90, direction: lightProject.direction })
  expect(savedProject().distributionDirection).toBeUndefined()
  expect(artwork().querySelector('use')?.getAttribute('transform')).not.toBe(original)
  click('Undo')
  expect(artwork().querySelector('use')?.getAttribute('transform')).toBe(original)
})

test('shows the distribution angle for directional dispersion when the arrangement is constant', () => {
  render(<App />)
  const dispersion = screen.getByRole('combobox', { name: 'Dispersion variation' })
  fireEvent.keyDown(dispersion, { key: 'Enter' })
  fireEvent.click(screen.getByRole('option', { name: 'Reflect' }))
  const angle = screen.getByRole('slider', { name: 'Distribution angle' })
  fireEvent.keyDown(angle, { key: 'ArrowRight' })
  expect(savedProject().distributionDirection).toBe(1)
})

test('changes ink, fill, stroke, dispersion, and seed, then restores settings without replacing the motif', () => {
  render(<App />)
  click('Dot')
  const motif = () => artwork().querySelector('defs path[id$="-motif"]')!
  for (const [name, value] of [['Ink hex', '#102030'], ['Fill hex', '#abcdef']]) {
    const field = screen.getByRole('textbox', { name })
    fireEvent.change(field, { target: { value } })
    fireEvent.keyDown(field, { key: 'Enter' })
  }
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
  expect(button('Fill color wheel').disabled).toBe(true)
  click('Restore sample settings')
  expect(document.querySelector('[role="status"]')?.textContent).toBe('Sample settings restored')
  expect(savedProject()).toEqual({ ...defaultProject, motif: 'Dot' })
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
