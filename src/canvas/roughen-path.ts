/**
 * @file Samples and perturbs path contours with repeatable noise while preserving closure and fill.
 */

import type { PathKit } from 'pathkit-wasm'
import type { Point, Shape } from '@/hatch/hatch'
import { contourSegments, pointOnSegment, shapeFromNodes, type EditablePath } from './edit-shape'

/** Starts the preview with a subtle offset amount, expressed as a percentage of shape size. */
export const initialRoughness = { amount: 0.3, detail: 16, seed: 1, smooth: true }

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function signedNoise(seed: number, contour: number, point: number) {
  const hash = Math.imul(seed + 1, 0x9e3779b9) ^ Math.imul(contour + 1, 0x85ebca6b) ^ Math.imul(point + 1, 0xc2b2ae35)
  const mixed = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b)
  return ((mixed ^ (mixed >>> 16)) >>> 0) / 0x80000000 - 1
}

/**
 * Returns an editable path with seeded offsets. Zero amount preserves the original shape, and
 * smoothness determines the handles on sampled contours.
 */
export function roughenPath(shape: Shape, nodes: EditablePath, settings: typeof initialRoughness, kit: PathKit) {
  if (!settings.amount) return shape
  const size = Math.max(shape.bounds.width, shape.bounds.height)
  const measured = nodes.map(contour => contourSegments(contour).map(segment => {
    let previous = segment.from.point
    let length = 0
    for (let step = 1; step <= 16; step++) {
      const next = pointOnSegment(segment, step / 16)
      length += distance(previous, next)
      previous = next
    }
    return { segment, length }
  }))
  const totalLength = measured.flat().reduce((sum, segment) => sum + segment.length, 0)
  const spacing = Math.max(size / settings.detail, totalLength / 550)
  const amplitude = size * settings.amount / 100

  const roughened = nodes.map((contour, index) => {
    const samples = measured[index].flatMap(({ segment, length }) => {
      const count = Math.max(1, Math.ceil(length / spacing))
      return Array.from({ length: count }, (_, i) => pointOnSegment(segment, i / count))
    })
    if (!contour.closed || !samples.length) samples.push(contour.anchors.at(-1)!.point)
    if (samples.length < 2) return contour

    const shifted = samples.map((point, i) => {
      const previous = samples[i - 1] ?? (contour.closed ? samples.at(-1)! : undefined)
      const next = samples[i + 1] ?? (contour.closed ? samples[0] : undefined)
      if (!previous || !next) return point
      const chord = distance(previous, next)
      if (!chord) return point
      const offset = signedNoise(settings.seed, index, i)
        * Math.min(amplitude, 0.6 * Math.min(distance(point, previous), distance(point, next))) / chord
      return { x: point.x - (next.y - previous.y) * offset, y: point.y + (next.x - previous.x) * offset }
    })

    const anchors = shifted.map((point, i) => {
      if (!settings.smooth) return { point }
      const previous = shifted[i - 1] ?? (contour.closed ? shifted.at(-1)! : point)
      const next = shifted[i + 1] ?? (contour.closed ? shifted[0] : point)
      const tx = (next.x - previous.x) / 6
      const ty = (next.y - previous.y) / 6
      return {
        point,
        incoming: previous !== point ? { x: point.x - tx, y: point.y - ty } : undefined,
        outgoing: next !== point ? { x: point.x + tx, y: point.y + ty } : undefined,
      }
    })
    return { ...contour, anchors }
  })
  return shapeFromNodes(shape, roughened, kit)
}
