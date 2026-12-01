import { clamp, motifStrokeWidth, round, type Hatch, type Shape } from '@/hatch/hatch'
import { pathStrokeLimits, type FillPaint, type MotifPaintMode, type PathPaint, type StrokePaint } from '@/hatch/paint'
import { hatchFor, withHatch, withoutBoundary, type ShapeItem } from './document'

export function shapeFill(item: ShapeItem): FillPaint {
  return item.paint?.fill ?? { mode: 'hatch', color: item.hatch.paper }
}

export function shapeStroke(item: ShapeItem): StrokePaint {
  return item.paint?.stroke ?? { mode: 'transparent', color: item.hatch.ink, width: 2 }
}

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

export function motifFill(shape: Shape, hatch: Hatch): FillPaint<MotifPaintMode> {
  return shape.paint?.fill ?? { mode: shape.filled ? 'solid' : 'transparent', color: hatch.ink }
}

export function motifStroke(shape: Shape, hatch: Hatch): StrokePaint<MotifPaintMode> {
  const width = clamp(round(motifStrokeWidth(shape, hatch.thickness)), pathStrokeLimits.min, pathStrokeLimits.max)
  return shape.paint?.stroke ?? { mode: 'solid', color: hatch.ink, width }
}

export function swapMotifPaint(shape: Shape, hatch: Hatch): Shape {
  const fill = motifFill(shape, hatch)
  const { width, cap, ...stroke } = motifStroke(shape, hatch)
  return { ...shape, paint: { fill: stroke, stroke: { ...fill, width, ...(cap && { cap }) } } }
}
