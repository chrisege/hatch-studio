import { expect, spyOn, test } from 'bun:test'
import { fireEvent, render, screen, within } from '@testing-library/react'
import App from '@/App'
import { button, click, lightProject, registerEditorTestHooks, savedProject } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

test('opens on the Ink color, changes the harmony, and applies one swatch as a single undo step', async () => {
  render(<App />)
  click('Choose ink color')
  const palette = await screen.findByRole('group', { name: 'Harmony palette' })
  expect(within(palette).getAllByRole('button')).toHaveLength(2)
  expect(button('Apply #432ab0 to ink').getAttribute('aria-pressed')).toBe('true')
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Color harmony' }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('option', { name: 'Triadic' }))
  const swatches = within(palette).getAllByRole('button')
  expect(swatches).toHaveLength(3)
  expect(savedProject().ink).toBe(lightProject.ink)
  const hex = swatches[1].textContent!.trim()
  fireEvent.click(swatches[1])
  expect(savedProject()).toMatchObject({ ink: hex, paper: lightProject.paper })
  click('Undo')
  expect(savedProject().ink).toBe(lightProject.ink)
  expect(button('Undo').disabled).toBe(true)
  click('Redo')
  expect(savedProject().ink).toBe(hex)
  click('Choose ink color')
  expect((await screen.findByRole('button', { name: `Apply ${hex} to ink` })).getAttribute('aria-pressed')).toBe('true')
  expect(within(await screen.findByRole('group', { name: 'Harmony palette' })).getAllByRole('button')).toHaveLength(3)
})

test('adjusts hue, saturation, and lightness from the keyboard and edits Fill independently', async () => {
  render(<App />)
  click('Choose fill color')
  const hue = await screen.findByRole('slider', { name: 'Fill hue' })
  fireEvent.keyDown(hue, { key: 'PageUp' })
  expect(savedProject().paper).not.toBe(lightProject.paper)
  fireEvent.change(hue, { target: { value: '0' } })
  const rotated = savedProject().paper
  expect(rotated).toMatch(/^#fa[0-9a-f]{4}$/)
  fireEvent.keyDown(screen.getByRole('slider', { name: 'Saturation' }), { key: 'Home' })
  const desaturated = savedProject().paper
  expect(desaturated).toMatch(/^#([a-f\d]{2})\1\1$/)
  fireEvent.keyDown(screen.getByRole('slider', { name: 'Lightness' }), { key: 'Home' })
  expect(savedProject()).toMatchObject({ ink: lightProject.ink, paper: '#000000' })
  click('Undo')
  expect(savedProject().paper).toBe(desaturated)
  click('Undo')
  expect(savedProject().paper).toBe(rotated)
  expect(screen.queryByRole('slider', { name: 'Fill hue' })).toBeTruthy()
  fireEvent.click(screen.getByRole('switch', { name: 'Show boundary fill' }))
  expect(button('Choose fill color').disabled).toBe(true)
})

test('previews a wheel drag in the palette and applies it as one undo step on release', async () => {
  const { baseElement } = render(<App />)
  click('Choose ink color')
  await screen.findByRole('slider', { name: 'Ink hue' })
  const track = baseElement.querySelector('.react-aria-ColorWheelTrack')!
  const bounds = spyOn(track, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 166, 166))
  try {
    const pointer = { pointerId: 1, pointerType: 'mouse', button: 0, isPrimary: true }
    fireEvent.pointerDown(track, { ...pointer, clientX: 154, clientY: 83 })
    fireEvent.pointerMove(track, { ...pointer, clientX: 137, clientY: 136 })
    fireEvent.pointerMove(track, { ...pointer, clientX: 83, clientY: 154 })
    const palette = screen.getByRole('group', { name: 'Harmony palette' })
    expect(within(palette).getAllByRole('button')[0].textContent).not.toBe(lightProject.ink)
    expect(savedProject().ink).toBe(lightProject.ink)
    fireEvent.pointerUp(track, { ...pointer, clientX: 83, clientY: 154 })
    const applied = savedProject().ink
    expect(applied).toBe(within(palette).getAllByRole('button')[0].textContent)
    expect(applied).not.toBe(lightProject.ink)
    click('Undo')
    expect(savedProject().ink).toBe(lightProject.ink)
    expect(button('Undo').disabled).toBe(true)
  } finally {
    bounds.mockRestore()
  }
})
