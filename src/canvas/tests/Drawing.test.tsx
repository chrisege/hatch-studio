/**
 * @file Checks drawing gestures, path construction, artboard clipping, and draft cancellation.
 */

import { afterEach, expect, mock, test } from 'bun:test'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import Drawing, { type Tool } from '../Drawing'
import { artboard, motifBoard, motifs, type Shape } from '@/hatch/hatch'
import { dragPointer, drawPoint, prepareDrawing } from './drawing-gestures'

afterEach(cleanup)

function setup(tool: Tool, role: 'Motif' | 'Artboard' = 'Motif') {
  const onDraw = mock((_shape: Shape) => {})
  const keyboard: { current: ((key: string) => boolean) | null } = { current: null }
  render(<Drawing tool={tool} role={role} frame={role === 'Motif' ? motifBoard : artboard}
    shape={motifs.Ripple} onDraw={onDraw} keyboard={keyboard} />)
  const svg = prepareDrawing(`${role} drawing area`, screen.getByLabelText)
  const press = (key: string) => {
    let handled = false
    act(() => { handled = keyboard.current!(key) })
    return handled
  }
  return { svg, press, onDraw }
}

test('draws a filled rectangle in either drag direction and clips coordinates to the artboard', () => {
  const { svg, onDraw } = setup('rectangle')
  dragPointer(svg, [210, 180], [-12, 20])
  expect(onDraw).toHaveBeenCalledWith({
    path: 'M 0 20 H 210 V 180 H 0 Z',
    bounds: { x: 0, y: 20, width: 210, height: 160 },
    filled: true,
  })
})

test('draws a filled ellipse with the expected center, radii, and bounds', () => {
  const { svg, onDraw } = setup('ellipse', 'Artboard')
  dragPointer(svg, [100, 50], [300, 150])
  expect(onDraw).toHaveBeenCalledWith({
    path: 'M 200 50 A 100 50 0 1 1 200 150 A 100 50 0 1 1 200 50 Z',
    bounds: { x: 100, y: 50, width: 200, height: 100 },
    filled: true,
  })
})

test('ignores pointer-tool drawing, secondary buttons, tiny drags, and cancelled shapes', () => {
  const pointer = setup('select')
  dragPointer(pointer.svg, [10, 10], [100, 100])
  expect(pointer.onDraw).not.toHaveBeenCalled()
  cleanup()
  const { svg, onDraw } = setup('rectangle')
  dragPointer(svg, [30, 30], [31, 32])
  fireEvent.pointerDown(svg, { button: 2, pointerId: 1, clientX: 20, clientY: 20 })
  fireEvent.pointerUp(svg, { pointerId: 1, clientX: 200, clientY: 200 })
  fireEvent.pointerDown(svg, { button: 0, pointerId: 1, clientX: 20, clientY: 20 })
  fireEvent.pointerMove(svg, { pointerId: 2, clientX: 200, clientY: 200 })
  fireEvent.pointerUp(svg, { pointerId: 2, clientX: 200, clientY: 200 })
  fireEvent.pointerCancel(svg, { pointerId: 1 })
  expect(onDraw).not.toHaveBeenCalled()
  expect(svg.querySelectorAll('path')).toHaveLength(1)
})

test('uses a mirrored handle for a cubic pen segment and finishes an open motif with Enter', () => {
  const { svg, onDraw, press } = setup('pen')
  drawPoint(svg, 20, 20)
  expect(press('Enter')).toBe(false)
  fireEvent.pointerMove(svg, { pointerId: 1, clientX: 41, clientY: 35 })
  expect(svg.querySelector('path[stroke-dasharray]')?.getAttribute('d')).toBe('M 20 20 L 41 35')
  fireEvent.pointerOut(svg)
  expect(svg.querySelector('path[stroke-dasharray]')).toBeNull()
  dragPointer(svg, [80, 70], [100, 75])
  expect(svg.querySelector('line')?.getAttribute('x1')).toBe('60')
  expect(press('Enter')).toBe(true)
  expect(onDraw).toHaveBeenCalledWith({
    path: 'M 20 20 C 20 20 60 65 80 70',
    bounds: { x: 20, y: 20, width: 80, height: 55 },
    filled: false,
  })
  expect(svg.querySelector('circle')).toBeNull()
})

test('closes a motif by clicking its first point without adding a duplicate anchor', () => {
  const { svg, onDraw } = setup('pen')
  drawPoint(svg, 20, 20)
  drawPoint(svg, 80, 20)
  drawPoint(svg, 60, 70)
  drawPoint(svg, 21, 21)
  expect(onDraw).toHaveBeenCalledTimes(1)
  expect(onDraw).toHaveBeenCalledWith({
    path: 'M 20 20 L 80 20 L 60 70 L 20 20 Z',
    bounds: { x: 20, y: 20, width: 60, height: 50 },
    filled: true,
  })
})

test('requires three boundary anchors and closes the outline when finished with Enter', () => {
  const { svg, onDraw, press } = setup('pen', 'Artboard')
  drawPoint(svg, 20, 20)
  drawPoint(svg, 90, 20)
  expect(press('Enter')).toBe(false)
  drawPoint(svg, 60, 80)
  expect(press('Enter')).toBe(true)
  expect(onDraw.mock.calls[0][0]).toMatchObject({
    path: 'M 20 20 L 90 20 L 60 80 L 20 20 Z', filled: true,
  })
})

test('supports removing an anchor, cancelling the draft, and finishing a straight path by double-click', () => {
  const { svg, onDraw, press } = setup('pen')
  expect(press('Delete')).toBe(false)
  drawPoint(svg, 30, 30)
  drawPoint(svg, 50, 30)
  expect(press('Backspace')).toBe(true)
  expect(svg.querySelectorAll('circle')).toHaveLength(1)
  fireEvent.pointerDown(svg, { pointerId: 1, button: 0, clientX: 60, clientY: 60 })
  fireEvent.pointerCancel(svg, { pointerId: 1 })
  expect(svg.querySelectorAll('circle')).toHaveLength(1)
  expect(press('Escape')).toBe(true)
  expect(press('Escape')).toBe(false)
  expect(onDraw).not.toHaveBeenCalled()
  drawPoint(svg, 10, 50)
  drawPoint(svg, 100, 50)
  drawPoint(svg, 100, 50, 2)
  expect(onDraw).toHaveBeenCalledTimes(1)
  expect(onDraw.mock.calls[0][0]).toMatchObject({
    path: 'M 10 50 L 100 50', bounds: { x: 10, y: 50, width: 90, height: 0.1 }, filled: false,
  })
})

test('updates a rectangle preview as Shift is held and released without moving the pointer', () => {
  const { svg, onDraw } = setup('rectangle')
  const end = { pointerId: 1, clientX: 110, clientY: 70 }
  const preview = () => svg.querySelector('path:last-of-type')?.getAttribute('d')
  fireEvent.pointerDown(svg, { pointerId: 1, button: 0, clientX: 30, clientY: 40 })
  fireEvent.pointerMove(svg, end)
  expect(preview()).toBe('M 30 40 H 110 V 70 H 30 Z')
  fireEvent.keyDown(svg, { key: 'Shift', shiftKey: true })
  expect(preview()).toBe('M 30 40 H 110 V 120 H 30 Z')
  fireEvent.keyUp(svg, { key: 'Shift', shiftKey: false })
  expect(preview()).toBe('M 30 40 H 110 V 70 H 30 Z')
  fireEvent.pointerUp(svg, end)
  expect(onDraw).toHaveBeenCalledWith({
    path: 'M 30 40 H 110 V 70 H 30 Z', bounds: { x: 30, y: 40, width: 80, height: 30 }, filled: true,
  })
})

test('commits a Shift-constrained circle without crossing the canvas edge on a reverse drag', () => {
  const { svg, onDraw } = setup('ellipse')
  const end = { pointerId: 1, clientX: 45, clientY: 5, shiftKey: true }
  fireEvent.pointerDown(svg, { pointerId: 1, button: 0, clientX: 145, clientY: 40, shiftKey: true })
  fireEvent.pointerMove(svg, end)
  const path = svg.querySelector('path:last-of-type')?.getAttribute('d')
  expect(path).toBe('M 125 0 A 20 20 0 1 1 125 40 A 20 20 0 1 1 125 0 Z')
  fireEvent.pointerUp(svg, end)
  expect(onDraw).toHaveBeenCalledWith({
    path, bounds: { x: 105, y: 0, width: 40, height: 40 }, filled: true,
  })
})

test('respects the Shift modifier on release and expands inward from an artboard edge', () => {
  const { svg, onDraw } = setup('rectangle')
  const end = { pointerId: 1, clientX: 180, clientY: motifBoard.height }
  fireEvent.pointerDown(svg, { pointerId: 1, button: 0, clientX: 80, clientY: motifBoard.height })
  fireEvent.pointerMove(svg, end)
  fireEvent.pointerUp(svg, { ...end, shiftKey: true })
  expect(onDraw).toHaveBeenCalledWith({
    path: 'M 80 140 H 180 V 240 H 80 Z', bounds: { x: 80, y: 140, width: 100, height: 100 }, filled: true,
  })
})
