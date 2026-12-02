/**
 * @file Provides shared editor storage, rendering, and input helpers for integration tests.
 */

import { afterEach, beforeEach } from 'bun:test'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { defaultProject, type Project } from '@/hatch/hatch'
import { parseDocument, type ShapeItem } from '@/document/document'
import { dragPointer, prepareDrawing } from '@/canvas/tests/drawing-gestures'

const projectKey = 'hatch-studio.project.v1'
export const documentKey = 'hatch-studio.project.v2'
export const lightProject = { ...defaultProject, density: 20 }

/** Seeds a lightweight project for each test and clears storage after React cleanup. */
export function registerEditorTestHooks() {
  beforeEach(() => {
    localStorage.setItem(projectKey, JSON.stringify(lightProject))
  })
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })
}

export function savedDocument() {
  return parseDocument(localStorage.getItem(documentKey)!)
}

/**
 * Projects the first layer back into the legacy format for tests written around single-hatch
 * settings.
 */
export function savedProject(): Project {
  const { items, name } = savedDocument()
  const hatch = (items[0] as ShapeItem).hatch
  return name === undefined ? { ...hatch, version: 1 } : { ...hatch, version: 1, name }
}

export function button(name: string) {
  return screen.getByRole('button', { name }) as HTMLButtonElement
}

export function click(name: string) {
  fireEvent.click(button(name))
}

export function artwork() {
  return screen.getByRole('img', { name: 'Live hatch artwork' })
}

/** Activates a Radix hatch-channel tab using the pointer event it handles. */
export function chooseHatchTab(name: 'Fill hatch' | 'Stroke hatch') {
  const tab = screen.getByRole('tab', { name })
  fireEvent.mouseDown(tab, { button: 0, ctrlKey: false })
  return tab
}

export function slider(name: string) {
  return screen.getByRole('slider', { name })
}

export function projectName() {
  return screen.getByRole('textbox', { name: 'Project name' }) as HTMLInputElement
}

export function switchTo(name: 'Motif' | 'Artboard') {
  click(name === 'Motif' ? 'Edit motif' : 'Back to artboard')
}

export function fileInput() {
  return document.querySelector<HTMLInputElement>('input[type="file"]')!
}

export function openFile(filename: string, data: string) {
  const file = new File([data], filename, { type: 'application/json' })
  fireEvent.change(fileInput(), { target: { files: [file] } })
}

/** Draws through the editor’s actual rectangle tool and returns to Pointer afterward. */
export function drawRectangle(from: [number, number], to: [number, number]) {
  click('Rectangle')
  dragPointer(prepareDrawing('Artboard drawing area', screen.getByLabelText), from, to)
  click('Pointer')
}
