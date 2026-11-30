import { memo, useId, useMemo } from 'react'
import { generateHatch, getMotif, motifStrokeWidth, motifTransform, type Hatch } from '@/hatch/hatch'

export const HatchGraphic = memo(function HatchGraphic({ hatch }: { hatch: Hatch }) {
  const id = useId()
  const motif = getMotif(hatch)
  const copies = useMemo(() => hatch.enabled === false ? [] : generateHatch(hatch), [hatch])
  const fill = hatch.keepFill && <path d={hatch.boundary.path} fill={hatch.paper} fillRule="evenodd" />
  if (hatch.enabled === false) return fill
  return (
    <>
      <defs>
        <clipPath id={`${id}-clip`}><path d={hatch.boundary.path} clipRule="evenodd" /></clipPath>
        <path id={`${id}-motif`} d={motif.path} transform={motifTransform(motif)} fill={motif.filled ? hatch.ink : 'none'}
          stroke={hatch.ink} strokeWidth={copies[0]?.strokeWidth === undefined ? motifStrokeWidth(motif, hatch.thickness) : undefined}
          strokeLinecap="round" strokeLinejoin="round" fillRule="evenodd" />
      </defs>
      {fill}
      <g clipPath={`url(#${id}-clip)`}>
        {copies.map(copy => <use key={copy.id} href={`#${id}-motif`} transform={copy.transform} strokeWidth={copy.strokeWidth} />)}
      </g>
    </>
  )
})
