/**
 * @file Checks alignment, distribution, and boolean path operations using the actual geometry
 *       engine.
 */

import { beforeAll, describe, expect, test } from 'bun:test'
import type { PathKit } from 'pathkit-wasm'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { alignItems, booleanItems, distributeItems, type BooleanOperation } from '../arrange'
import { createShape, parseDocument, type Group, type Item, type ShapeItem } from '@/document/document'

let kit: PathKit
beforeAll(async () => {
  kit = await loadTestGeometry()
})

function rect(id: string, x: number, y: number, width: number, height: number): ShapeItem {
  const item = createShape(id, id, { path: `M0 0 H${width} V${height} H0 Z`, bounds: { x: 0, y: 0, width, height }, filled: true })
  return { ...item, position: { x, y } }
}

const lower = { ...rect('Lower', 10, 20, 40, 40), hatch: { ...rect('Lower', 10, 20, 40, 40).hatch, ink: '#451090' } }
const upper = rect('Upper', 30, 20, 50, 40)

function positionOf(item: Item) {
  return (item as ShapeItem).position
}

describe('alignment and distribution', () => {
  test('aligns edges and centers to the selection and to the artboard', () => {
    expect(alignItems([lower, upper], 'x', 'start', null, kit).map(positionOf)).toEqual([{ x: 10, y: 20 }, { x: 10, y: 20 }])
    expect(alignItems([lower, upper], 'x', 'end', null, kit).map(positionOf)).toEqual([{ x: 40, y: 20 }, { x: 30, y: 20 }])
    const frame = { width: 200, height: 120 }
    expect(alignItems([lower], 'x', 'center', frame, kit).map(positionOf)).toEqual([{ x: 80, y: 20 }])
    expect(alignItems([lower], 'y', 'center', frame, kit).map(positionOf)).toEqual([{ x: 10, y: 40 }])
    expect(alignItems([lower], 'y', 'start', frame, kit).map(positionOf)).toEqual([{ x: 10, y: 0 }])
    expect(alignItems([lower], 'y', 'end', frame, kit).map(positionOf)).toEqual([{ x: 10, y: 80 }])
    expect(alignItems([], 'y', 'end', null, kit)).toEqual([])
  })

  test('measures visible curve bounds inside a group and moves the whole group together', () => {
    const curve = { ...lower, hatch: { ...lower.hatch, boundary: {
      path: 'M 0 0 C 0 80 40 80 40 0 Z', filled: true,
      bounds: { x: 0, y: 0, width: 40, height: 80 },
    } } }
    const hidden = { ...rect('Hidden', 0, 0, 100, 100), hidden: true }
    const group: Group = { id: 'g', name: 'Group', hidden: false, kind: 'group', children: [curve, hidden] }
    const [aligned] = alignItems([group], 'y', 'end', { width: 200, height: 120 }, kit)
    expect((aligned as Group).children.map(positionOf)).toEqual([{ x: 10, y: 60 }, { x: 0, y: 40 }])
  })

  test('distributes equal center distances or edge gaps while leaving endpoints and layer order intact', () => {
    const first = rect('first', 0, 0, 20, 20)
    const middle = rect('middle', 15, 18, 30, 30)
    const last = rect('last', 120, 100, 40, 40)
    const stack = [last, middle, first]
    expect(distributeItems(stack, 'x', 'centers', kit).map(positionOf)).toEqual([{ x: 120, y: 100 }, { x: 60, y: 18 }, { x: 0, y: 0 }])
    expect(distributeItems(stack, 'x', 'gaps', kit).map(positionOf)).toEqual([{ x: 120, y: 100 }, { x: 55, y: 18 }, { x: 0, y: 0 }])
    expect(distributeItems(stack, 'y', 'gaps', kit).map(positionOf)).toEqual([{ x: 120, y: 100 }, { x: 15, y: 45 }, { x: 0, y: 0 }])
    expect(distributeItems([first, last], 'y', 'centers', kit)).toEqual([first, last])
  })
})

describe('path operations', () => {
  const cases: [BooleanOperation, number, number, string][] = [
    ['Unite', 10, 70, upper.hatch.ink],
    ['Intersect', 30, 20, upper.hatch.ink],
    ['Minus front', 10, 20, lower.hatch.ink],
    ['Minus back', 50, 30, upper.hatch.ink],
    ['Exclude', 10, 70, upper.hatch.ink],
  ]
  test.each(cases)('%s respects layer order and keeps the correct hatch on the result', (operation, x, width, ink) => {
    const result = booleanItems([lower, upper], operation, kit, () => 'result')
    expect(result).toMatchObject({ kind: 'shape', id: 'result', position: { x, y: 20 }, hatch: {
      ink, boundary: { bounds: { x: 0, y: 0, width, height: 40 }, filled: true },
    } })
    if (!result) throw new Error('Expected path area')
    const doc = { version: 2 as const, frame: { width: 100, height: 100 }, items: [result] }
    expect(parseDocument(JSON.stringify(doc))).toEqual(doc)
    if (operation === 'Exclude') expect((result as ShapeItem).hatch.boundary.path.match(/M/g)).toHaveLength(2)
  })

  test('divides two paths into separately editable regions with appropriate hatches', () => {
    let id = 0
    const split = booleanItems([lower, upper], 'Divide', kit, () => `piece-${++id}`) as Group
    expect(split.children).toHaveLength(3)
    expect(split.children.map(positionOf)).toEqual([{ x: 10, y: 20 }, { x: 30, y: 20 }, { x: 50, y: 20 }])
    expect(split.children.map(item => (item as ShapeItem).hatch.ink)).toEqual([lower.hatch.ink, upper.hatch.ink, upper.hatch.ink])
    expect(booleanItems([lower, upper, rect('third', 0, 0, 20, 20)], 'Divide', kit, () => 'id')).toBeNull()
  })

  test('keeps real curves, honors holes, and reports intersections without area', () => {
    const ring = createShape('ring', 'ring', { path: 'M0 0 H100 V100 H0 Z M20 20 H80 V80 H20 Z',
      filled: true, bounds: { x: 0, y: 0, width: 100, height: 100 } })
    expect(booleanItems([ring, rect('square', 30, 30, 10, 10)], 'Intersect', kit, () => 'id')).toBeNull()
    expect(booleanItems([ring], 'Intersect', kit, () => 'id')).toBeNull()
    const curve = createShape('curve', 'curve', { path: 'M0 0 C0 80 100 80 100 0 Z',
      filled: true, bounds: { x: 0, y: 0, width: 100, height: 80 } })
    const result = booleanItems([curve, rect('right', 50, 0, 100, 100)], 'Intersect', kit, () => 'id') as ShapeItem
    expect(result.hatch.boundary.path).toContain('C')
    expect(result.position.x).toBeCloseTo(50, 3)
    expect(result.hatch.boundary.bounds.height).toBeCloseTo(60, 3)
  })
})

test('trims occluded geometry and crops underneath layers with the frontmost shape as mask', () => {
  let id = 0
  const next = () => `path-${++id}`
  const third = rect('Mask', 35, 20, 20, 40)
  const cropped = booleanItems([lower, upper, third], 'Crop', kit, next) as Group
  expect(cropped.children).toMatchObject([
    { name: 'Lower', position: { x: 35, y: 20 }, hatch: { ink: lower.hatch.ink, boundary: { bounds: { width: 15 } } } },
    { name: 'Upper', position: { x: 35, y: 20 }, hatch: { ink: upper.hatch.ink, boundary: { bounds: { width: 20 } } } },
  ])
  const trimmed = booleanItems([lower, upper, third], 'Trim', kit, next) as Group
  expect(trimmed.children).toMatchObject([
    { name: 'Lower', position: { x: 10, y: 20 }, hatch: { boundary: { bounds: { width: 20 } } } },
    { name: 'Upper', position: { x: 30, y: 20 } },
    { name: 'Mask', position: third.position, hatch: third.hatch },
  ])
  expect((trimmed.children[1] as ShapeItem).hatch.boundary.path.match(/M/g)).toHaveLength(2)
})
