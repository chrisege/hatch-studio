/**
 * @file Checks dimensions, units, orientation, background, undo, and restored artwork.
 */

import { expect, test } from 'bun:test'
import { fireEvent, render, screen, within } from '@testing-library/react'
import App from '@/App'
import { exportDocument } from '@/document/document'
import { artwork, click, registerEditorTestHooks, savedDocument } from './editor-fixtures'

registerEditorTestHooks()

function artboardSettings() {
  const panel = screen.getByText('Artboard', { selector: 'summary span' }).closest('details')!
  panel.open = true
  return panel
}

async function chooseUnits(panel: HTMLElement, unit: string) {
  fireEvent.keyDown(within(panel).getByRole('combobox', { name: 'Artboard units' }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('option', { name: unit }))
}

function dimension(panel: HTMLElement, name: 'Width' | 'Height') {
  return within(panel).getByRole('spinbutton', { name }) as HTMLInputElement
}

test('switches display units without resizing and saves physical dimensions through undo, reload, and export', async () => {
  const app = render(<App />)
  const panel = artboardSettings()
  const original = savedDocument()
  expect(dimension(panel, 'Width').value).toBe('900')
  const initialViewBox = artwork().getAttribute('viewBox')
  await chooseUnits(panel, 'Inches')
  expect(dimension(panel, 'Width').value).toBe('9.375')
  expect(artwork().getAttribute('viewBox')).toBe(initialViewBox)
  fireEvent.change(dimension(panel, 'Width'), { target: { value: '8.5' } })
  fireEvent.change(dimension(panel, 'Height'), { target: { value: '11' } })
  fireEvent.submit(panel.querySelector('form')!)
  expect(savedDocument().frame).toEqual({ width: 816, height: 1056, unit: 'in' })
  expect(savedDocument().items).toEqual(original.items)
  expect(exportDocument(savedDocument())).toContain('viewBox="0 0 816 1056" width="8.5in" height="11in"')
  click('Undo')
  expect(artwork().getAttribute('viewBox')).toBe(initialViewBox)
  expect(dimension(panel, 'Width').value).toBe('9.375')
  click('Redo')
  await chooseUnits(panel, 'Millimeters')
  expect(dimension(panel, 'Width').value).toBe('215.9')
  expect(dimension(panel, 'Height').value).toBe('279.4')
  expect(artwork().getAttribute('viewBox')).toBe('0 0 816 1056')
  fireEvent.change(dimension(panel, 'Width'), { target: { value: '210' } })
  fireEvent.change(dimension(panel, 'Height'), { target: { value: '297' } })
  fireEvent.submit(panel.querySelector('form')!)
  expect(exportDocument(savedDocument())).toContain('width="210mm" height="297mm"')
  const physicalFrame = savedDocument().frame
  app.unmount()

  render(<App />)
  const restored = artboardSettings()
  expect(dimension(restored, 'Width').value).toBe('210')
  expect(dimension(restored, 'Height').value).toBe('297')
  expect(savedDocument().frame).toEqual(physicalFrame)
  await chooseUnits(restored, 'Pixels')
  fireEvent.submit(restored.querySelector('form')!)
  expect(savedDocument().frame).toEqual({ ...physicalFrame, unit: 'px' })
})

test('swaps the artboard orientation without moving the artwork and handles a square artboard', async () => {
  render(<App />)
  const panel = artboardSettings()
  const options = within(within(panel).getByRole('group', { name: 'Artboard orientation' }))
  const landscape = options.getByRole('button', { name: 'Landscape' }) as HTMLButtonElement
  const portrait = options.getByRole('button', { name: 'Portrait' }) as HTMLButtonElement
  const items = savedDocument().items
  const width = savedDocument().frame.width
  const height = savedDocument().frame.height
  await chooseUnits(panel, 'Inches')
  expect(landscape.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(portrait)
  expect(portrait.getAttribute('aria-pressed')).toBe('true')
  expect(savedDocument().frame).toEqual({ width: height, height: width, unit: 'in' })
  expect(savedDocument().items).toEqual(items)
  expect(artwork().getAttribute('viewBox')).toBe(`0 0 ${height} ${width}`)
  fireEvent.click(portrait)
  click('Undo')
  expect(landscape.getAttribute('aria-pressed')).toBe('true')
  expect(savedDocument().frame).toEqual({ width, height, unit: 'in' })
  click('Redo')
  fireEvent.click(landscape)
  expect(savedDocument().frame).toEqual({ width, height, unit: 'in' })
  fireEvent.click(within(panel).getByRole('button', { name: '1:1' }))
  expect(landscape.disabled).toBe(true)
  expect(portrait.disabled).toBe(true)
  expect(landscape.getAttribute('aria-pressed')).toBe('false')
  expect(portrait.getAttribute('aria-pressed')).toBe('false')
})

test('edits the artboard background through the color picker and restores it in both artwork views', () => {
  const app = render(<App />)
  const panel = artboardSettings()
  const background = () => artwork().querySelector(':scope > rect')?.getAttribute('fill')
  const input = within(panel).getByRole('textbox', { name: 'Background hex' }) as HTMLInputElement
  const items = savedDocument().items
  expect(background()).toBe('#ffffff')
  expect(input.value).toBe('#ffffff')
  fireEvent.change(input, { target: { value: '223344' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(background()).toBe('#223344')
  expect(savedDocument().frame.color).toBe('#223344')
  expect(savedDocument().items).toEqual(items)
  expect(exportDocument(savedDocument())).toContain('<rect width="900" height="620" fill="#223344"/>')
  click('Undo')
  expect(background()).toBe('#ffffff')
  click('Redo')
  app.unmount()

  render(<App />)
  expect(background()).toBe('#223344')
  click('Edit motif')
  expect(background()).toBe('#223344')
  expect(screen.getByRole('img', { name: 'Motif artwork' }).querySelector(':scope > rect')).toBeNull()
  click('New project')
  expect(background()).toBe('#ffffff')
})
