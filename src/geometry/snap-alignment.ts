/**
 * @file Matches edges and centers against visible artwork and computes temporary drag offsets and
 *       guide segments.
 */

import type { Item } from '@/document/document'
import type { Bounds, Point } from '@/hatch/hatch'
import { unionBounds, type Axis } from './arrange'

/**
 * Defines the snap radius in screen pixels so it can be translated into artboard units at any
 * zoom.
 */
export const snapTolerance = 6

/**
 * Describes a guide coordinate on the matched axis and its endpoints along the perpendicular
 * axis.
 */
export type AlignmentGuide = { axis: Axis; coordinate: number; start: number; end: number }
type DragBounds = { moving: Bounds; targets: Bounds[] }

type Match = { shift: number; coordinate: number; target: Bounds }

/**
 * Measures the moving selection as one box and collects visible reference boxes, excluding
 * anything being dragged.
 *
 * @param items - The document’s layer tree.
 * @param ids - IDs of the layers being dragged.
 * @returns Artboard-space boxes, or null when the moving or reference bounds are unavailable.
 */
export function dragBounds(items: Item[], ids: string[]): DragBounds | null {
  const selected = new Set(ids)

  function collect(stack: Item[]) {
    const moving: Bounds[] = []
    const targets: Bounds[] = []
    for (const item of stack) {
      if (item.hidden) continue
      const ownBounds = selected.has(item.id) ? moving : targets
      if (item.kind === 'shape') {
        const { bounds } = item.hatch.boundary
        ownBounds.push({ ...bounds, x: bounds.x + item.position.x, y: bounds.y + item.position.y })
        continue
      }
      const children = collect(item.children)
      if (ownBounds === targets && children.moving.length) {
        moving.push(...children.moving)
        targets.push(...children.targets)
      } else {
        const bounds = unionBounds([...children.moving, ...children.targets])
        if (bounds) ownBounds.push(bounds)
      }
    }
    return { moving, targets }
  }

  const { moving, targets } = collect(items)
  const bounds = unionBounds(moving)
  return bounds && targets.length ? { moving: bounds, targets } : null
}

function length(bounds: Bounds, axis: Axis) {
  return axis === 'x' ? bounds.width : bounds.height
}

const anchors = [0.5, 0, 1]

function nearest(axis: Axis, { moving, targets }: DragBounds, delta: number, tolerance: number) {
  let best: Match | undefined
  for (const target of targets) {
    for (const from of anchors) {
      for (const to of anchors) {
        if ((from === 0.5) !== (to === 0.5)) continue
        const coordinate = target[axis] + length(target, axis) * to
        const shift = coordinate - (moving[axis] + length(moving, axis) * from + delta)
        if (Math.abs(shift) <= tolerance && (!best || Math.abs(shift) < Math.abs(best.shift))) {
          best = { shift, coordinate, target }
        }
      }
    }
  }
  return best
}

/**
 * Finds a nearest match independently on each axis and spans guides across the final moving
 * bounds and references.
 *
 * @param bounds - The selection and reference boxes at the start of the drag.
 * @param raw - The pointer’s unsnapped translation in artboard units.
 * @param tolerance - The snap distance on each axis in artboard units.
 * @returns The adjusted translation and the guide segments for matching axes.
 */
export function snapTranslation(bounds: DragBounds, raw: Point, tolerance: Point) {
  const x = nearest('x', bounds, raw.x, tolerance.x)
  const y = nearest('y', bounds, raw.y, tolerance.y)
  const offset = { x: raw.x + (x?.shift ?? 0), y: raw.y + (y?.shift ?? 0) }
  const guides: AlignmentGuide[] = []

  function show(axis: Axis, match: Match) {
    const across = axis === 'x' ? 'y' : 'x'
    const movingStart = bounds.moving[across] + offset[across]
    const targetStart = match.target[across]
    guides.push({ axis, coordinate: match.coordinate,
      start: Math.min(movingStart, targetStart) - tolerance[across],
      end: Math.max(movingStart + length(bounds.moving, across), targetStart + length(match.target, across)) + tolerance[across],
    })
  }

  if (x) show('x', x)
  if (y) show('y', y)
  return { offset, guides }
}
