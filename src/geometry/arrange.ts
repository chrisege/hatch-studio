/**
 * @file Measures visible paths in artboard coordinates and applies alignment, distribution, and
 *       boolean geometry operations.
 */

import type { Path, PathKit } from 'pathkit-wasm'
import { round, type Bounds } from '@/hatch/hatch'
import { translateItem, type Frame, type Item, type ShapeItem } from '@/document/document'

export type Axis = 'x' | 'y'
export type Alignment = 'start' | 'center' | 'end'
export type BooleanOperation = 'Unite' | 'Minus front' | 'Minus back' | 'Intersect' | 'Exclude' | 'Divide' | 'Trim' | 'Crop'

function shiftPath(path: Path, x: number, y: number) {
  path.transform(1, 0, x, 0, 1, y, 0, 0, 1)
}

/**
 * Owns temporary PathKit handles for one operation and releases them even when the operation
 * throws.
 */
function withPaths<T>(kit: PathKit, run: (paths: {
  fromItem: (item: ShapeItem) => Path
  combine: (left: Path, right: Path, operation: keyof PathKit['PathOp']) => Path
}) => T): T {
  const owned: Path[] = []
  function own(path: Path | null) {
    if (!path) throw new Error('The vector operation could not process these paths.')
    owned.push(path)
    return path
  }

  try {
    return run({
      fromItem(item) {
        const path = own(kit.FromSVGString(item.hatch.boundary.path))
        path.setFillType(kit.FillType.EVENODD)
        shiftPath(path, item.position.x, item.position.y)
        return path
      },
      combine(left, right, operation) {
        return own(kit.MakeFromOp(left, right, kit.PathOp[operation]))
      },
    })
  } finally {
    for (const path of owned) path.delete()
  }
}

function boundsOf(path: Path): Bounds {
  const { fLeft, fTop, fRight, fBottom } = path.computeTightBounds()
  return { x: fLeft, y: fTop, width: fRight - fLeft, height: fBottom - fTop }
}

function measure(items: Item[], frame: Frame | null, kit: PathKit) {
  return withPaths(kit, ({ fromItem }) => {
    const all: { item: Item; bounds: Bounds }[] = []
    function bound(item: Item): Bounds | undefined {
      if (item.hidden) return undefined
      if (item.kind === 'shape') return boundsOf(fromItem(item))
      return unionBounds(item.children.flatMap(child => {
        const measured = bound(child)
        return measured ? [measured] : []
      }))
    }
    for (const item of items) {
      const bounds = bound(item)
      if (bounds) all.push({ item, bounds })
    }
    const target = frame ? { x: 0, y: 0, ...frame } : unionBounds(all.map(entry => entry.bounds))
    return { all, target }
  })
}

/**
 * Encloses all supplied boxes in one bounds rectangle and returns undefined for an empty
 * collection.
 */
export function unionBounds(bounds: Bounds[]): Bounds | undefined {
  if (!bounds.length) return undefined
  const x = Math.min(...bounds.map(box => box.x))
  const y = Math.min(...bounds.map(box => box.y))
  return { x, y, width: Math.max(...bounds.map(box => box.x + box.width)) - x,
    height: Math.max(...bounds.map(box => box.y + box.height)) - y }
}

const lengthOn = (bounds: Bounds, axis: Axis) => axis === 'x' ? bounds.width : bounds.height

function offset(item: Item, axis: Axis, value: number) {
  const delta = round(value)
  return delta ? translateItem(item, axis === 'x' ? delta : 0, axis === 'y' ? delta : 0) : item
}

/**
 * Aligns a requested edge or center to the artboard, or to the visible selection’s bounds when
 * no frame is supplied.
 */
export function alignItems(items: Item[], axis: Axis, alignment: Alignment, frame: Frame | null, kit: PathKit): Item[] {
  const { all, target } = measure(items, frame, kit)
  if (!target) return items
  const fraction = { start: 0, center: 0.5, end: 1 }[alignment]
  const coordinate = (bounds: Bounds) => bounds[axis] + lengthOn(bounds, axis) * fraction
  const changes = new Map(all.map(({ item, bounds }) => [item.id, offset(item, axis, coordinate(target) - coordinate(bounds))]))
  return items.map(item => changes.get(item.id) ?? item)
}

/** Equalizes centers or gaps along one axis while keeping the extreme items in place. */
export function distributeItems(items: Item[], axis: Axis, mode: 'centers' | 'gaps', kit: PathKit): Item[] {
  const { all } = measure(items, null, kit)
  if (all.length < 3) return items
  const coordinate = (bounds: Bounds) => bounds[axis] + (mode === 'centers' ? lengthOn(bounds, axis) / 2 : 0)
  all.sort((left, right) => coordinate(left.bounds) - coordinate(right.bounds))
  const first = all[0].bounds
  const last = all[all.length - 1].bounds
  const interval = mode === 'centers'
    ? (coordinate(last) - coordinate(first)) / (all.length - 1)
    : (last[axis] + lengthOn(last, axis) - first[axis] - all.reduce((sum, { bounds }) => sum + lengthOn(bounds, axis), 0)) / (all.length - 1)
  let cursor = coordinate(first)
  const changes = new Map(all.map(({ item, bounds }) => {
    const changed = offset(item, axis, cursor - coordinate(bounds))
    cursor += interval + (mode === 'gaps' ? lengthOn(bounds, axis) : 0)
    return [item.id, changed]
  }))
  return items.map(item => changes.get(item.id) ?? item)
}

/**
 * Combines paths in stacking order and returns null when the operation leaves no drawable area.
 *
 * @param items - The operand shapes, ordered from back to front.
 * @param operation - The Pathfinder operation to perform.
 * @param kit - The initialized geometry engine.
 * @param nextId - Supplies fresh IDs for the resulting layers.
 * @returns The combined layer, or null if the operands cannot produce drawable geometry.
 */
export function booleanItems(items: ShapeItem[], operation: BooleanOperation, kit: PathKit, nextId: () => string): Item | null {
  if (items.length < 2 || (operation === 'Divide' && items.length !== 2)) return null
  return withPaths(kit, ({ fromItem, combine }) => {
    const behind = items[0]
    const front = items[items.length - 1]
    const paths = items.map(fromItem)

    function result(path: Path, style: ShapeItem, name: string): ShapeItem | null {
      const bounds = boundsOf(path)
      if (bounds.width < 0.1 || bounds.height < 0.1) return null
      shiftPath(path, -bounds.x, -bounds.y)
      return {
        ...style,
        id: nextId(), name, hidden: false,
        position: { x: bounds.x, y: bounds.y },
        hatch: { ...style.hatch, boundary: {
          path: path.toSVGString(), bounds: { x: 0, y: 0, width: bounds.width, height: bounds.height }, filled: true,
        } },
      }
    }

    function pieces(children: (ShapeItem | null)[]): Item | null {
      const areas = children.filter(child => child !== null)
      return areas.length ? { id: nextId(), kind: 'group', name: operation, hidden: false, children: areas } : null
    }

    if (operation === 'Crop') {
      const mask = paths[paths.length - 1]
      return pieces(paths.slice(0, -1).map((path, index) =>
        result(combine(path, mask, 'INTERSECT'), items[index], items[index].name)))
    }

    if (operation === 'Trim') {
      return pieces(paths.map((path, index) => {
        const item = items[index]
        if (index === paths.length - 1) return { ...item, id: nextId() }
        const visible = paths.slice(index + 1).reduce((area, covering) => combine(area, covering, 'DIFFERENCE'), path)
        return result(visible, item, item.name)
      }))
    }

    if (operation === 'Divide') {
      const [lower, upper] = paths
      return pieces([
        result(combine(lower, upper, 'DIFFERENCE'), behind, behind.name),
        result(combine(lower, upper, 'INTERSECT'), front, 'Intersection'),
        result(combine(upper, lower, 'DIFFERENCE'), front, front.name),
      ])
    }

    const operators = { Unite: 'UNION', 'Minus front': 'DIFFERENCE', 'Minus back': 'DIFFERENCE',
      Intersect: 'INTERSECT', Exclude: 'XOR' } as const
    if (operation === 'Minus back') paths.reverse()
    const combined = paths.reduce((base, path) => combine(base, path, operators[operation]))
    return result(combined, operation === 'Minus front' ? behind : front, operation)
  })
}
