/**
 * @file Checks the starter silhouettes, library storage validation, and geometry fitting.
 */

import { beforeAll, expect, test } from 'bun:test'
import type { PathKit } from 'pathkit-wasm'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { fitShape, libraryPosition, readLibrary, starterShapes } from '../shape-library'
import { motifBoard, type Shape } from '@/hatch/hatch'

let kit: PathKit
beforeAll(async () => {
  kit = await loadTestGeometry()
})

test('builds safe, distinct starter silhouettes that fit the motif artboard', () => {
  expect(starterShapes).toHaveLength(9)
  expect(new Set(starterShapes.map(shape => shape.id)).size).toBe(9)
  for (const { shape } of starterShapes) {
    const path = kit.FromSVGString(shape.path)!
    try {
      const bounds = path.computeTightBounds()
      expect(bounds.fLeft).toBeGreaterThanOrEqual(0)
      expect(bounds.fRight).toBeLessThanOrEqual(motifBoard.width)
      expect(bounds.fBottom - bounds.fTop).toBeGreaterThan(0)
    } finally {
      path.delete()
    }
  }
})

test('keeps only valid custom shapes in storage and reserves starter IDs', () => {
  const shape = starterShapes[0].shape
  const good = { id: 'my-shape', name: 'My shape', shape }
  const entries = [
    good, { ...good, name: 'Duplicate' }, { ...good, id: 'triangle' }, { ...good, id: 'nameless', name: ' ' },
    null, { id: '', name: 'Empty ID', shape }, { id: 'bad', name: 'Bad path', shape: { ...shape, path: '<path />' } },
    { id: 'bad-bounds', name: 'Out of bounds', shape: { ...shape, bounds: { ...shape.bounds, x: 200 } } },
  ]
  expect(readLibrary(JSON.stringify(entries))).toEqual([good])
  expect(readLibrary(null)).toEqual([])
  expect(readLibrary('[]')).toEqual([])
  expect(readLibrary('{}')).toEqual([])
  expect(() => readLibrary('{')).toThrow(SyntaxError)
})

test('fits even-odd compound geometry and straight strokes without changing their fill mode', () => {
  const ring = starterShapes.find(entry => entry.id === 'ring')!.shape
  const fitted = fitShape(ring, { width: 80, height: 40 }, kit)
  expect(fitted.bounds.x).toBeCloseTo(23.2, 1)
  expect(fitted.bounds.y).toBeCloseTo(3.2, 1)
  expect(fitted.bounds.width).toBeCloseTo(33.6, 1)
  expect(fitted.bounds.height).toBeCloseTo(33.6, 1)
  expect(fitted.path.match(/M/g)).toHaveLength(2)
  expect(fitted.filled).toBe(true)
  expect(libraryPosition(fitted, { width: 80, height: 40 })).toEqual({ x: 0, y: 0 })
  const line: Shape = { path: 'M300 400 L1000 400', bounds: { x: 300, y: 400, width: 700, height: 0.1 }, filled: false }
  expect(fitShape(line, motifBoard, kit)).toMatchObject({
    filled: false, bounds: { x: 19.2, y: 120, width: 201.6, height: 0.1 },
  })
  expect(() => fitShape({ ...line, path: 'invalid' }, motifBoard, kit)).toThrow('could not be added')
  expect(() => fitShape({ ...line, path: 'M 0 0 Z' }, motifBoard, kit)).toThrow('two distinct points')
})
