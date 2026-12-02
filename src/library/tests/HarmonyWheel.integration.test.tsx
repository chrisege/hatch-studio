/**
 * @file Checks keyboard and pointer interaction with the color wheel and saving generated palettes.
 */

import { expect, spyOn, test } from 'bun:test'
import { fireEvent, render, screen, within } from '@testing-library/react'
import App from '@/App'
import { colorLibraryKey, readColors } from '@/library/color-library'
import { button, click, lightProject, registerEditorTestHooks, savedProject } from '@/editor/tests/editor-fixtures'

registerEditorTestHooks()

test('shows the wheel by default and applies and saves a harmony swatch in one click', async () => {
  render(<App />)
  const palette = await screen.findByRole('group', { name: 'Ink harmony palette' })
  expect(within(palette).getAllByRole('button')).toHaveLength(2)
  expect(button('Apply and save #432ab0 to ink').getAttribute('aria-pressed')).toBe('true')
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Ink color harmony' }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('option', { name: 'Triadic' }))
  const swatches = within(palette).getAllByRole('button')
  expect(swatches).toHaveLength(3)
  expect(savedProject().ink).toBe(lightProject.ink)
  const hex = swatches[1].textContent!.trim()
  fireEvent.click(swatches[1])
  expect(savedProject()).toMatchObject({ ink: hex, paper: lightProject.paper })
  expect(readColors(localStorage.getItem(colorLibraryKey))).toEqual([{ hex, name: hex }])
  expect(button(`Apply ${hex} to fill`)).toBeTruthy()
  click('Undo')
  expect(savedProject().ink).toBe(lightProject.ink)
  expect(button('Undo').disabled).toBe(true)
  click('Redo')
  expect(savedProject().ink).toBe(hex)
  click('Ink color wheel')
  expect(screen.queryByRole('slider', { name: 'Ink hue' })).toBeNull()
  expect(button(`Apply ${hex} to fill`)).toBeTruthy()
  click('Ink color wheel')
  expect((await screen.findByRole('button', { name: `Apply and save ${hex} to ink` })).getAttribute('aria-pressed')).toBe('true')
  expect(within(await screen.findByRole('group', { name: 'Ink harmony palette' })).getAllByRole('button')).toHaveLength(3)
})

test('adjusts hue, saturation, and lightness from the keyboard and edits Fill independently', async () => {
  render(<App />)
  const fill = within(screen.getByRole('group', { name: 'Fill color' }))
  const hue = await fill.findByRole('slider', { name: 'Fill hue' })
  fireEvent.keyDown(hue, { key: 'PageUp' })
  expect(savedProject().paper).not.toBe(lightProject.paper)
  fireEvent.change(hue, { target: { value: '0' } })
  const rotated = savedProject().paper
  expect(rotated).toMatch(/^#fa[0-9a-f]{4}$/)
  fireEvent.keyDown(fill.getByRole('slider', { name: 'Saturation' }), { key: 'Home' })
  const desaturated = savedProject().paper
  expect(desaturated).toMatch(/^#([a-f\d]{2})\1\1$/)
  fireEvent.keyDown(fill.getByRole('slider', { name: 'Lightness' }), { key: 'Home' })
  expect(savedProject()).toMatchObject({ ink: lightProject.ink, paper: '#000000' })
  click('Undo')
  expect(savedProject().paper).toBe(desaturated)
  click('Undo')
  expect(savedProject().paper).toBe(rotated)
  expect(screen.queryByRole('slider', { name: 'Fill hue' })).toBeTruthy()
  fireEvent.click(screen.getByRole('switch', { name: 'Show boundary fill' }))
  expect(button('Fill color wheel').disabled).toBe(true)
})

test('previews a wheel drag in the palette and applies it as one undo step on release', async () => {
  render(<App />)
  const ink = screen.getByRole('group', { name: 'Ink color' })
  await within(ink).findByRole('slider', { name: 'Ink hue' })
  const track = ink.querySelector('.react-aria-ColorWheelTrack')!
  const bounds = spyOn(track, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 166, 166))
  try {
    const pointer = { pointerId: 1, pointerType: 'mouse', button: 0, isPrimary: true }
    fireEvent.pointerDown(track, { ...pointer, clientX: 154, clientY: 83 })
    fireEvent.pointerMove(track, { ...pointer, clientX: 137, clientY: 136 })
    fireEvent.pointerMove(track, { ...pointer, clientX: 83, clientY: 154 })
    const palette = screen.getByRole('group', { name: 'Ink harmony palette' })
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

test('saves a whole harmony without editing the artwork or overwriting names and hides palette saving in single-color mode', async () => {
  localStorage.setItem(colorLibraryKey, JSON.stringify([{ name: 'Studio violet', hex: lightProject.ink }]))
  render(<App />)
  const ink = within(screen.getByRole('group', { name: 'Ink color' }))
  const palette = await ink.findByRole('group', { name: 'Ink harmony palette' })
  fireEvent.keyDown(ink.getByRole('combobox', { name: 'Ink color harmony' }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('option', { name: 'Triadic' }))
  const hexes = within(palette).getAllByRole('button').map(swatch => swatch.textContent)
  fireEvent.click(ink.getByRole('button', { name: 'Save palette' }))
  const saved = readColors(localStorage.getItem(colorLibraryKey))
  expect(saved.map(color => color.hex)).toEqual(hexes)
  expect(saved[0].name).toBe('Studio violet')
  expect((ink.getByRole('button', { name: 'Palette saved' }) as HTMLButtonElement).disabled).toBe(true)
  expect(savedProject().ink).toBe(lightProject.ink)
  expect(button('Undo').disabled).toBe(true)
  fireEvent.keyDown(ink.getByRole('combobox', { name: 'Ink color harmony' }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('option', { name: 'Single color' }))
  expect(ink.queryByRole('button', { name: /Save palette|Palette saved/ })).toBeNull()
})
