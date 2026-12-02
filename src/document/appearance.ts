/**
 * @file Resolves shape and motif paint defaults and keeps hatch settings paired with their paint
 *       when channels are swapped.
 */

import { clamp, motifStrokeWidth, round, type Hatch, type Shape } from '@/hatch/hatch'
import { pathStrokeLimits, type FillPaint, type MotifPaintMode, type PathPaint, type StrokePaint } from '@/hatch/paint'
import { hatchFor, withHatch, withoutBoundary, type ShapeItem } from './document'

/** Uses the legacy hatched-fill default when the layer has no explicit fill. */
export function shapeFill(item: ShapeItem): FillPaint {
  return item.paint?.fill ?? { mode: 'hatch', color: item.hatch.paper }
}

/** Supplies the transparent default stroke and its editable width when no stroke is stored. */
export function shapeStroke(item: ShapeItem): StrokePaint {
  return item.paint?.stroke ?? { mode: 'transparent', color: item.hatch.ink, width: 2 }
}

/** Updates explicit paint and preserves independent stroke-repeat settings when enabling a hatch. */
export function changeShapePaint(item: ShapeItem, paint: PathPaint): ShapeItem {
  const next = { ...item, paint: { ...item.paint, ...paint } }
  if (paint.stroke?.mode === 'hatch' && item.paint?.stroke?.mode !== 'hatch') {
    return withHatch(next, 'stroke', { ...hatchFor(item, 'stroke'), enabled: true })
  }
  if (paint.fill?.mode === 'hatch' && item.paint?.fill?.mode !== 'hatch' && item.hatch.enabled === false) {
    return withHatch(next, 'fill', { ...item.hatch, enabled: true })
  }
  return next
}

/**
 * Swaps paint modes, colors, and the associated hatch settings while keeping stroke geometry
 * with the stroke channel.
 */
export function swapShapePaint(item: ShapeItem): ShapeItem {
  const fill = shapeFill(item)
  const { width, cap, ...stroke } = shapeStroke(item)
  return {
    ...item,
    paint: { fill: stroke, stroke: { ...fill, width, ...(cap && { cap }) } },
    hatch: hatchFor(item, 'stroke'),
    strokeHatch: withoutBoundary(item.hatch),
  }
}

/** Resolves legacy motif fill from its closed-fill flag and the hatch ink. */
export function motifFill(shape: Shape, hatch: Hatch): FillPaint<MotifPaintMode> {
  return shape.paint?.fill ?? { mode: shape.filled ? 'solid' : 'transparent', color: hatch.ink }
}

/** Resolves an implicit motif stroke from the hatch ink and repeat stroke weight. */
export function motifStroke(shape: Shape, hatch: Hatch): StrokePaint<MotifPaintMode> {
  const width = clamp(round(motifStrokeWidth(shape, hatch.thickness)), pathStrokeLimits.min, pathStrokeLimits.max)
  return shape.paint?.stroke ?? { mode: 'solid', color: hatch.ink, width }
}

/** Exchanges the motif’s resolved fill and stroke while retaining stroke geometry. */
export function swapMotifPaint(shape: Shape, hatch: Hatch): Shape {
  const fill = motifFill(shape, hatch)
  const { width, cap, ...stroke } = motifStroke(shape, hatch)
  return { ...shape, paint: { fill: stroke, stroke: { ...fill, width, ...(cap && { cap }) } } }
}
