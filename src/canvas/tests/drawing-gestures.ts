/**
 * @file Provides pointer fixtures that drive drawing SVGs in artboard coordinates under Happy DOM.
 */

import { fireEvent } from '@testing-library/react'

export function prepareDrawing(label: 'Motif drawing area' | 'Artboard drawing area', getByLabel: (label: string) => HTMLElement) {
  const svg = getByLabel(label) as unknown as SVGSVGElement
  // The DOM test environment has no rendered SVG coordinate system.
  Object.defineProperty(svg, 'getScreenCTM', { value: () => new DOMMatrix() })
  return svg
}

export function drawPoint(svg: SVGSVGElement, x: number, y: number, detail = 1) {
  const pointer = { pointerId: 1, button: 0, clientX: x, clientY: y, detail }
  fireEvent.pointerDown(svg, pointer)
  fireEvent.pointerUp(svg, pointer)
}

export function dragPointer(svg: SVGSVGElement, from: [number, number], to: [number, number]) {
  fireEvent.pointerDown(svg, { pointerId: 1, button: 0, clientX: from[0], clientY: from[1] })
  fireEvent.pointerMove(svg, { pointerId: 1, clientX: to[0], clientY: to[1] })
  fireEvent.pointerUp(svg, { pointerId: 1, clientX: to[0], clientY: to[1] })
}
