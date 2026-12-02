/**
 * @file Converts SVG paths into editable contours and implements node edits and transforms in
 *       shape- local coordinates.
 */

import type { PathKit } from 'pathkit-wasm'
import { clamp, isShape, round, type Bounds, type Point, type Shape } from '@/hatch/hatch'

type Anchor = { point: Point; incoming?: Point; outgoing?: Point }
type Contour = { anchors: Anchor[]; closed: boolean }
/**
 * Represents a path as independent contours, with anchors and Bézier handles in shape-local
 * coordinates.
 */
export type EditablePath = Contour[]
export type SegmentTarget = { contour: number; segment: number }
type Segment = { from: Anchor; to: Anchor }
export type NodeTarget = { contour: number; anchor: number; part: keyof Anchor }
export type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number]

const point = (x: number, y: number): Point => ({ x, y })

function interpolate(start: Point, end: Point, factor: number) {
  return point(start.x + (end.x - start.x) * factor, start.y + (end.y - start.y) * factor)
}

/** Normalizes SVG path commands into explicit contours and releases the temporary PathKit path. */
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

/** Returns neighboring anchors as segments, including the closing segment for a closed contour. */
export function contourSegments(contour: Contour): Segment[] {
  const { anchors, closed } = contour
  return anchors.slice(0, closed ? anchors.length : -1)
    .map((from, index) => ({ from, to: anchors[index + 1] ?? anchors[0] }))
}

function segmentCommand({ from, to }: Segment, xy: (p: Point) => string) {
  if (!from.outgoing && !to.incoming) return ` L ${xy(to.point)}`
  return ` C ${xy(from.outgoing ?? from.point)} ${xy(to.incoming ?? to.point)} ${xy(to.point)}`
}

/** Writes one segment as its own SVG path for pointer and keyboard hit targets. */
export function segmentPath(segment: Segment) {
  const xy = (p: Point) => `${p.x} ${p.y}`
  return `M ${xy(segment.from.point)}${segmentCommand(segment, xy)}`
}

/** Serializes editable contours and applies an optional affine transform to anchors and handles. */
export function writeNodes(contours: EditablePath, matrix?: Matrix): string {
  function xy(p: Point) {
    const { x, y } = matrix ? transformPoint(p, matrix) : p
    return `${round(x)} ${round(y)}`
  }

  return contours.map(({ anchors, closed }) => {
    const first = anchors[0]
    const last = anchors[anchors.length - 1]
    const parts = anchors.slice(1).map((anchor, index) => segmentCommand({ from: anchors[index], to: anchor }, xy))
    if (closed && (last.outgoing || first.incoming)) parts.push(segmentCommand({ from: last, to: first }, xy))
    return `M ${xy(first.point)}${parts.join('')}${closed ? ' Z' : ''}`
  }).join(' ')
}

/**
 * Moves an anchor with both handles, or moves just the selected handle, without mutating the
 * input.
 */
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

function splitSegment({ from, to }: Segment, t: number) {
  const a = interpolate(from.point, from.outgoing ?? from.point, t)
  const b = interpolate(from.outgoing ?? from.point, to.incoming ?? to.point, t)
  const c = interpolate(to.incoming ?? to.point, to.point, t)
  const incoming = interpolate(a, b, t)
  const outgoing = interpolate(b, c, t)
  return { a, c, incoming, outgoing, point: interpolate(incoming, outgoing, t) }
}

/** Samples the straight or cubic segment at a normalized parameter. */
export function pointOnSegment(segment: Segment, t: number): Point {
  return segment.from.outgoing || segment.to.incoming ? splitSegment(segment, t).point
    : interpolate(segment.from.point, segment.to.point, t)
}

function nearestParameter(segment: Segment, near: Point) {
  const { from, to } = segment
  if (!from.outgoing && !to.incoming) {
    const dx = to.point.x - from.point.x
    const dy = to.point.y - from.point.y
    return clamp(((near.x - from.point.x) * dx + (near.y - from.point.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
  }

  function distance(t: number) {
    const p = pointOnSegment(segment, t)
    return (near.x - p.x) ** 2 + (near.y - p.y) ** 2
  }

  // Find the closest span before refining so a loop can have several local minima.
  const divisions = 48
  let closest = 0
  for (let sample = 1; sample <= divisions; sample++) {
    if (distance(sample / divisions) < distance(closest / divisions)) closest = sample
  }
  let low = Math.max(0, (closest - 1) / divisions)
  let high = Math.min(1, (closest + 1) / divisions)
  for (let step = 0; step < 24; step++) {
    const left = (2 * low + high) / 3
    const right = (low + 2 * high) / 3
    if (distance(left) < distance(right)) high = right
    else low = left
  }
  return (low + high) / 2
}

/** Splits the target segment at its midpoint or nearest point while preserving its geometry. */
export function insertNode(contours: EditablePath, target: SegmentTarget, near?: Point): EditablePath {
  const contour = contours[target.contour]
  const segment = contour && contourSegments(contour)[target.segment]
  if (!segment) return contours
  const { from, to } = segment
  const t = near ? nearestParameter(segment, near) : 0.5
  const inserted = pointOnSegment(segment, t)
  if ([from.point, to.point].some(p => round(p.x) === round(inserted.x) && round(p.y) === round(inserted.y))) return contours

  const anchors = [...contour.anchors]
  const nextIndex = (target.segment + 1) % anchors.length
  let anchor: Anchor = { point: inserted }
  if (from.outgoing || to.incoming) {
    const { a, c, incoming, outgoing } = splitSegment(segment, t)
    anchors[target.segment] = { ...from, outgoing: a }
    anchors[nextIndex] = { ...anchors[nextIndex], incoming: c }
    anchor = { point: inserted, incoming, outgoing }
  }
  anchors.splice(target.segment + 1, 0, anchor)
  return contours.map((entry, index) => index === target.contour ? { ...entry, anchors } : entry)
}

/** Removes an anchor only when the remaining contour can still represent its open or closed path. */
export function removeNode(contours: EditablePath, { contour: index, anchor }: Pick<NodeTarget, 'contour' | 'anchor'>): EditablePath {
  const contour = contours[index]
  if (!contour?.anchors[anchor] || contour.anchors.length <= (contour.closed ? 3 : 2)) return contours

  const anchors = contour.anchors.filter((_, i) => i !== anchor)
  if (!contour.closed && anchor === 0) anchors[0] = { ...anchors[0], incoming: undefined }
  if (!contour.closed && anchor === anchors.length) anchors[anchor - 1] = { ...anchors[anchor - 1], outgoing: undefined }
  return contours.map((entry, i) => i === index ? { ...entry, anchors } : entry)
}

/** Validates the reconstructed path and recomputes tight bounds while retaining the source paint. */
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

/** Bakes a translation into a path and refreshes its bounds in the same coordinate space. */
export function translateShape(shape: Shape, dx: number, dy: number, kit: PathKit): Shape {
  const path = writeNodes(readNodes(shape, kit), [1, 0, 0, 1, dx, dy])
  return { ...shape, path, bounds: { ...shape.bounds, x: round(shape.bounds.x + dx), y: round(shape.bounds.y + dy) } }
}

export type Corner = 'nw' | 'ne' | 'se' | 'sw'

/** Returns the chosen corner of the stored shape bounds. */
export function cornerPosition(bounds: Bounds, corner: Corner): Point {
  return point(bounds.x + (corner.includes('e') ? bounds.width : 0), bounds.y + (corner.includes('s') ? bounds.height : 0))
}

/** Scales around the opposite corner and optionally preserves the aspect ratio. */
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

/** Rotates around the center of the bounds, optionally snapping to 15-degree increments. */
export function rotationMatrix(bounds: Bounds, start: Point, end: Point, snap: boolean): Matrix {
  const x = bounds.x + bounds.width / 2
  const y = bounds.y + bounds.height / 2
  const delta = Math.atan2(end.y - y, end.x - x) - Math.atan2(start.y - y, start.x - x)
  const angle = snap ? Math.round(delta / (Math.PI / 12)) * Math.PI / 12 : delta
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return [cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y]
}
