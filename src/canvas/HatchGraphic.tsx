import { memo, useId, useMemo } from 'react'
import { generateHatch, getMotif, motifColors, motifStrokeWidth, motifTransform, outlineBounds, shapePaint, type Hatch } from '@/hatch/hatch'
import type { PathPaint } from '@/hatch/paint'

export const HatchGraphic = memo(function HatchGraphic({ hatch, paint }: { hatch: Hatch; paint?: PathPaint }) {
  const id = useId()
  const style = shapePaint(hatch, paint)
  const { hatchFill, hatchStroke, width } = style
  const motif = getMotif(hatch)
  const copies = useMemo(() => hatchFill || hatchStroke ? generateHatch(hatch, hatchStroke ? width : 0) : [], [hatch, hatchFill, hatchStroke, width])
  const path = hatch.boundary.path
  const fill = style.fill && <path d={path} fill={style.fill} fillRule="evenodd" />
  const stroke = style.stroke && <path d={path} fill="none" stroke={style.stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
  if (!hatchFill && !hatchStroke) return <>{fill}{stroke}</>

  const colors = motifColors(motif, hatch.ink)
  const strokeWidth = copies[0]?.strokeWidth === undefined ? motif.paint?.stroke?.width ?? motifStrokeWidth(motif, hatch.thickness) : undefined
  const maskBounds = outlineBounds(hatch.boundary.bounds, width)
  const pattern = copies.map(copy => <use key={copy.id} href={`#${id}-motif`} transform={copy.transform} strokeWidth={copy.strokeWidth} />)
  return (
    <>
      <defs>
        {hatchFill && <clipPath id={`${id}-clip`}><path d={path} clipRule="evenodd" /></clipPath>}
        {hatchStroke && <mask id={`${id}-stroke`} maskUnits="userSpaceOnUse" {...maskBounds}>
          <path d={path} fill="none" stroke="white" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
        </mask>}
        <path id={`${id}-motif`} d={motif.path} transform={motifTransform(motif)} {...colors}
          strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fillRule="evenodd" />
      </defs>
      {fill}
      {hatchFill && <g clipPath={`url(#${id}-clip)`}>{pattern}</g>}
      {stroke}
      {hatchStroke && <g mask={`url(#${id}-stroke)`}>{pattern}</g>}
    </>
  )
})
