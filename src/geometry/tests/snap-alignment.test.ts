/**
 * @file Checks how snapping measures visible bounds, resolves matches, and spans guides.
 */

import { expect, test } from 'bun:test'
import { createShape, type Item } from '@/document/document'
import { dragBounds, snapTranslation } from '../snap-alignment'

function shape(id: string, x: number, y: number, hidden = false) {
  return { ...createShape(id, id, { path: 'M0 0H20V20H0Z', bounds: { x: 2, y: 3, width: 20, height: 20 }, filled: true }),
    position: { x, y }, hidden }
}

test('Measures translated bounds for the selection and skips hidden and selected targets', () => {
  const group: Item = { id: 'group', name: 'Group', kind: 'group', hidden: false, children: [shape('a', 0, 0), shape('b', 20, 20)] }
  const items = [group, shape('c', 80, 90), shape('hidden', 100, 100, true)]
  expect(dragBounds(items, ['group'])).toEqual({
    moving: { x: 2, y: 3, width: 40, height: 40 },
    targets: [{ x: 82, y: 93, width: 20, height: 20 }],
  })
  expect(dragBounds(items, ['a'])).toEqual({
    moving: { x: 2, y: 3, width: 20, height: 20 },
    targets: [{ x: 22, y: 23, width: 20, height: 20 }, { x: 82, y: 93, width: 20, height: 20 }],
  })
  expect(dragBounds(items, ['group', 'c'])).toBeNull()
})

test('Snaps the nearest edge and center independently and uses the final position for guide spans', () => {
  const moving = { x: 20, y: 210, width: 30, height: 30 }
  const target = { x: 100, y: 100, width: 50, height: 50 }
  const bounds = { moving, targets: [target] }
  expect(snapTranslation(bounds, { x: 47, y: -98 }, { x: 6, y: 6 })).toEqual({
    offset: { x: 50, y: -100 },
    guides: [{ axis: 'x', coordinate: 100, start: 94, end: 156 }, { axis: 'y', coordinate: 125, start: 64, end: 156 }],
  })
  expect(snapTranslation(bounds, { x: 47, y: -98 }, { x: 2, y: 1 })).toEqual({ offset: { x: 47, y: -98 }, guides: [] })
})
