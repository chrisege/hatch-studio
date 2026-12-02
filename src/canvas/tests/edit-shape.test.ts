/**
 * @file Checks path normalization, Bézier operations, and matrices against editable SVG geometry.
 */

import { beforeAll, expect, test } from 'bun:test'
import type { PathKit } from 'pathkit-wasm'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { contourSegments, insertNode, moveNode, pointOnSegment, readNodes, removeNode, resizeMatrix, rotationMatrix, shapeFromNodes, writeNodes } from '../edit-shape'
import type { Shape } from '@/hatch/hatch'

let kit: PathKit
beforeAll(async () => {
  kit = await loadTestGeometry()
})

const shape: Shape = {
  path: 'M 20 10 L 110 10 Q 130 50 110 90 C 90 110 20 90 20 10 Z M 40 50 A 10 10 0 0 1 60 50 A 10 10 0 0 1 40 50 Z',
  bounds: { x: 20, y: 10, width: 110, height: 100 },
  filled: true,
}

test('normalizes cubic, quadratic, and arc segments without duplicating closed endpoints', () => {
  const contours = readNodes(shape, kit)
  expect(contours.map(contour => contour.anchors.length)).toEqual([3, 4])
  expect(contours.every(contour => contour.closed)).toBe(true)
  const first = contours[0].anchors[0]
  expect(first.incoming).toEqual({ x: 20, y: 90 })
  const moved = moveNode(contours, { contour: 0, anchor: 0, part: 'point' }, { x: 5, y: -2 })
  expect(moved[0].anchors[0]).toMatchObject({ point: { x: 25, y: 8 }, incoming: { x: 25, y: 88 } })
  expect(moved[1]).toBe(contours[1])
  expect(writeNodes(moved)).toContain('25 88 25 8 Z M 40 50')
  expect(shapeFromNodes(shape, moved, kit).filled).toBe(true)
})

test('resizes from either diagonal and rotates around the boundary center', () => {
  const rect: Shape = { path: 'M0 0 H100 V50 H0 Z', bounds: { x: 0, y: 0, width: 100, height: 50 }, filled: true }
  const nodes = readNodes(rect, kit)
  const out = resizeMatrix(rect.bounds, 'nw', { x: -25, y: -10 }, false)
  expect(shapeFromNodes(rect, nodes, kit, out).bounds).toEqual({ x: -25, y: -10, width: 125, height: 60 })
  const rotate = rotationMatrix(rect.bounds, { x: 50, y: 0 }, { x: 80, y: 25 }, true)
  expect(shapeFromNodes(rect, nodes, kit, rotate).bounds).toEqual({ x: 25, y: -25, width: 50, height: 100 })
  expect(() => readNodes({ ...rect, path: 'invalid' }, kit)).toThrow('could not be opened')
  expect(() => shapeFromNodes(rect, [], kit)).toThrow('could not be applied')
  expect(() => shapeFromNodes(rect, nodes, kit, [1, 0, 0, 1, 1_000_000, 0])).toThrow('supported shape bounds')
})

test('inserts straight points on the chosen edge, including a closed contour’s last edge', () => {
  const nodes = readNodes({ ...shape, path: 'M0 0 H100 V100 H0 Z M 20 20 H 40 V 40 H 20 Z' }, kit)
  const inserted = insertNode(nodes, { contour: 0, segment: 3 }, { x: -4, y: 35 })
  expect(writeNodes(inserted)).toBe('M 0 0 L 100 0 L 100 100 L 0 100 L 0 35 Z M 20 20 L 40 20 L 40 40 L 20 40 Z')
  expect(inserted[1]).toBe(nodes[1])
  expect(insertNode(nodes, { contour: 0, segment: 0 }, { x: -1, y: 0 })).toBe(nodes)
  expect(insertNode(nodes, { contour: 1, segment: 7 })).toBe(nodes)
})

test('splits a cubic at the clicked point while preserving the original curve', () => {
  const nodes = readNodes({ ...shape, path: 'M0 0 C0 100 100 100 100 0', filled: false }, kit)
  const [curve] = contourSegments(nodes[0])
  const inserted = insertNode(nodes, { contour: 0, segment: 0 }, pointOnSegment(curve, 0.25))
  const [first, second] = contourSegments(inserted[0])
  for (const factor of [0, 0.25, 0.5, 0.75, 1]) {
    const originalFirst = pointOnSegment(curve, factor * 0.25)
    const originalSecond = pointOnSegment(curve, 0.25 + factor * 0.75)
    expect(pointOnSegment(first, factor).x).toBeCloseTo(originalFirst.x, 3)
    expect(pointOnSegment(first, factor).y).toBeCloseTo(originalFirst.y, 3)
    expect(pointOnSegment(second, factor).x).toBeCloseTo(originalSecond.x, 3)
    expect(pointOnSegment(second, factor).y).toBeCloseTo(originalSecond.y, 3)
  }
  expect(writeNodes(insertNode(nodes, { contour: 0, segment: 0 })))
    .toBe('M 0 0 C 0 50 25 75 50 75 C 75 75 100 50 100 0')
})

test('removes open endpoints and keeps each contour above its minimum point count', () => {
  const open = readNodes({ ...shape, path: 'M 0 0 C 0 20 20 20 20 0 C 20 30 80 30 80 0 L 100 0', filled: false }, kit)
  const head = removeNode(open, { contour: 0, anchor: 0 })
  expect(head[0].anchors[0].incoming).toBeUndefined()
  const tail = removeNode(head, { contour: 0, anchor: 2 })
  expect(tail[0].anchors.at(-1)?.outgoing).toBeUndefined()
  expect(removeNode(tail, { contour: 0, anchor: 0 })).toBe(tail)

  const rectangle = readNodes({ ...shape, path: 'M0 0 H100 V100 H0 Z' }, kit)
  const triangle = removeNode(rectangle, { contour: 0, anchor: 1 })
  expect(writeNodes(triangle)).toBe('M 0 0 L 100 100 L 0 100 Z')
  expect(removeNode(triangle, { contour: 0, anchor: 1 })).toBe(triangle)
  expect(removeNode(triangle, { contour: 2, anchor: 1 })).toBe(triangle)
})
