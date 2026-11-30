import type { PathKit } from 'pathkit-wasm'
import { isShape, round, type Bounds, type Point, type Shape } from '@/hatch/hatch'

type Anchor = { point: Point; incoming?: Point; outgoing?: Point }
type Contour = { anchors: Anchor[]; closed: boolean }
export type EditablePath = Contour[]
export type NodeTarget = { contour: number; anchor: number; part: keyof Anchor }
export type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number]

const point = (x: number, y: number): Point => ({ x, y })

function interpolate(start: Point, end: Point, factor: number) {
  return point(start.x + (end.x - start.x) * factor, start.y + (end.y - start.y) * factor)
}

export function readNodes(shape: Shape, kit: PathKit): EditablePath {
  const path = kit.FromSVGString(shape.path)
  if (!path) throw new Error('This shape could not be opened for editing.')
  const contours: EditablePath = []
  try {
    for (const [verb, x1, y1, x2, y2, x3, y3] of path.toCmds()) {
      if (verb === kit.MOVE_VERB) {
        contours.push({ anchors: [{ point: point(x1, y1) }], closed: false })
        continue
      }
      const contour = contours.at(-1)!
      const previous = contour.anchors.at(-1)!
      if (verb === kit.CLOSE_VERB) {
        contour.closed = true
        const first = contour.anchors[0]
        if (previous !== first && previous.point.x === first.point.x && previous.point.y === first.point.y) {
          first.incoming = previous.incoming
          contour.anchors.pop()
        }
      } else if (verb === kit.LINE_VERB) {
        contour.anchors.push({ point: point(x1, y1) })
      } else if (verb === kit.CUBIC_VERB) {
        previous.outgoing = point(x1, y1)
        contour.anchors.push({ point: point(x3, y3), incoming: point(x2, y2) })
      } else {
        const control = point(x1, y1)
        const end = point(x2, y2)
        // Match a rational quadratic's midpoint and endpoint tangents with one cubic.
        const factor = verb === kit.CONIC_VERB ? 4 * x3 / (3 * (1 + x3)) : 2 / 3
        previous.outgoing = interpolate(previous.point, control, factor)
        contour.anchors.push({ point: end, incoming: interpolate(end, control, factor) })
      }
    }
    if (!contours.length) throw new Error('This shape has no editable points.')
    return contours
  } finally {
    path.delete()
  }
}

function transformPoint({ x, y }: Point, [a, b, c, d, e, f]: Matrix): Point {
  return point(a * x + c * y + e, b * x + d * y + f)
}

export function writeNodes(contours: EditablePath, matrix?: Matrix): string {
  function xy(p: Point) {
    const { x, y } = matrix ? transformPoint(p, matrix) : p
    return `${round(x)} ${round(y)}`
  }

  function segment(from: Anchor, to: Anchor) {
    if (!from.outgoing && !to.incoming) return ` L ${xy(to.point)}`
    return ` C ${xy(from.outgoing ?? from.point)} ${xy(to.incoming ?? to.point)} ${xy(to.point)}`
  }

  return contours.map(({ anchors, closed }) => {
    const first = anchors[0]
    const last = anchors[anchors.length - 1]
    const parts = anchors.slice(1).map((anchor, index) => segment(anchors[index], anchor))
    if (closed && (last.outgoing || first.incoming)) parts.push(segment(last, first))
    return `M ${xy(first.point)}${parts.join('')}${closed ? ' Z' : ''}`
  }).join(' ')
}

export function moveNode(contours: EditablePath, target: NodeTarget, delta: Point): EditablePath {
  const shift = (p: Point) => point(p.x + delta.x, p.y + delta.y)
  return contours.map((contour, contourIndex) => contourIndex !== target.contour ? contour : {
    ...contour, anchors: contour.anchors.map((anchor, anchorIndex) => {
      if (anchorIndex !== target.anchor) return anchor
      if (target.part === 'point') {
        return { point: shift(anchor.point), incoming: anchor.incoming && shift(anchor.incoming),
          outgoing: anchor.outgoing && shift(anchor.outgoing) }
      }
      return { ...anchor, [target.part]: shift(anchor[target.part]!) }
    }),
  })
}

export function shapeFromNodes(shape: Shape, nodes: EditablePath, kit: PathKit, matrix?: Matrix): Shape {
  const pathData = writeNodes(nodes, matrix)
  const path = pathData && kit.FromSVGString(pathData)
  if (!path) throw new Error('This edit could not be applied to the shape.')
  try {
    const { fLeft, fTop, fRight, fBottom } = path.computeTightBounds()
    const next = { ...shape, path: pathData, bounds: {
      x: round(fLeft), y: round(fTop), width: Math.max(0.1, round(fRight - fLeft)), height: Math.max(0.1, round(fBottom - fTop)),
    } }
    if (!isShape(next, 100_000, 100_000)) throw new Error('This edit exceeds the supported shape bounds.')
    return next
  } finally {
    path.delete()
  }
}

export function translateShape(shape: Shape, dx: number, dy: number, kit: PathKit): Shape {
  const path = writeNodes(readNodes(shape, kit), [1, 0, 0, 1, dx, dy])
  return { ...shape, path, bounds: { ...shape.bounds, x: round(shape.bounds.x + dx), y: round(shape.bounds.y + dy) } }
}

export type Corner = 'nw' | 'ne' | 'se' | 'sw'

export function cornerPosition(bounds: Bounds, corner: Corner): Point {
  return point(bounds.x + (corner.includes('e') ? bounds.width : 0), bounds.y + (corner.includes('s') ? bounds.height : 0))
}

export function resizeMatrix(bounds: Bounds, corner: Corner, delta: Point, lockRatio: boolean): Matrix {
  const ends = cornerPosition(bounds, corner)
  const fixed = cornerPosition(bounds, { nw: 'se', ne: 'sw', se: 'nw', sw: 'ne' }[corner] as Corner)
  const sx = Math.max(0.01, 1 + delta.x / (ends.x - fixed.x))
  const sy = Math.max(0.01, 1 + delta.y / (ends.y - fixed.y))
  const uniform = Math.abs(sx - 1) >= Math.abs(sy - 1) ? sx : sy
  const x = lockRatio ? uniform : sx
  const y = lockRatio ? uniform : sy
  return [x, 0, 0, y, fixed.x * (1 - x), fixed.y * (1 - y)]
}

export function rotationMatrix(bounds: Bounds, start: Point, end: Point, snap: boolean): Matrix {
  const x = bounds.x + bounds.width / 2
  const y = bounds.y + bounds.height / 2
  const delta = Math.atan2(end.y - y, end.x - x) - Math.atan2(start.y - y, start.x - x)
  const angle = snap ? Math.round(delta / (Math.PI / 12)) * Math.PI / 12 : delta
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return [cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y]
}
