/**
 * @file Renders a shape’s paint and hatch repeats with shared SVG definitions, a fill clip, and a
 *       stroke mask.
 */

import { memo, useId, useMemo } from 'react'
import { describePattern, outlineBounds, shapePaint, type Hatch, type HatchSettings } from '@/hatch/hatch'
import type { PathPaint } from '@/hatch/paint'

export const HatchGraphic = memo(function HatchGraphic({ hatch, paint, strokeHatch }: {
  hatch: Hatch
  paint?: PathPaint
  strokeHatch?: HatchSettings
}) {
  const id = useId()
  const style = shapePaint(hatch, paint, strokeHatch)
  const { hatchFill, hatchStroke, width, cap, outlineWidth } = style
  const fillPadding = hatchStroke && !strokeHatch ? outlineWidth : 0
  const fillPattern = useMemo(() => hatchFill ? describePattern(hatch, fillPadding) : null, [hatch, hatchFill, fillPadding])
  const strokePattern = useMemo(() => hatchStroke
    ? describePattern(strokeHatch ? { ...strokeHatch, boundary: hatch.boundary } : hatch, outlineWidth) : null,
  [hatch, strokeHatch, hatchStroke, outlineWidth])
  const path = hatch.boundary.path
  const fill = style.fill && <path d={path} fill={style.fill} fillRule="evenodd" />
  const stroke = style.stroke && <path d={path} fill="none" stroke={style.stroke} strokeWidth={width} strokeLinecap={cap} strokeLinejoin="round" />
  if (!fillPattern && !strokePattern) return <>{fill}{stroke}</>

  function definition(pattern: ReturnType<typeof describePattern>, motifId: string) {
    const { path, transform, fill, stroke, strokeWidth, cap } = pattern
    return <path id={motifId} d={path} transform={transform} fill={fill} stroke={stroke}
      strokeWidth={strokeWidth} strokeLinecap={cap} strokeLinejoin="round" fillRule="evenodd" />
  }

  function repeats(pattern: ReturnType<typeof describePattern>, motifId: string) {
    return pattern.copies.map(copy => <use key={copy.id} href={`#${motifId}`} transform={copy.transform} strokeWidth={copy.strokeWidth} />)
  }

  const fillId = `${id}-motif`
  const strokeId = fillPattern ? `${id}-stroke-motif` : fillId
  const maskBounds = outlineBounds(hatch.boundary.bounds, outlineWidth)
  return (
    <>
      <defs>
        {fillPattern && <clipPath id={`${id}-clip`}><path d={path} clipRule="evenodd" /></clipPath>}
        {strokePattern && <mask id={`${id}-stroke`} maskUnits="userSpaceOnUse" {...maskBounds}>
          <path d={path} fill="none" stroke="white" strokeWidth={width} strokeLinecap={cap} strokeLinejoin="round" />
        </mask>}
        {fillPattern && definition(fillPattern, fillId)}
        {strokePattern && definition(strokePattern, strokeId)}
      </defs>
      {fill}
      {fillPattern && <g clipPath={`url(#${id}-clip)`}>{repeats(fillPattern, fillId)}</g>}
      {stroke}
      {strokePattern && <g mask={`url(#${id}-stroke)`}>{repeats(strokePattern, strokeId)}</g>}
    </>
  )
})
