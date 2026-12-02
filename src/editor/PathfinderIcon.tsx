/**
 * @file Draws distinct glyphs for the boolean operations in the arrangement toolbar.
 */

import type { ReactNode } from 'react'
import type { BooleanOperation } from '@/geometry/arrange'

const back = 'M3 3H14V14H3Z'
const front = 'M10 10H21V21H10Z'
const backOnly = 'M3 3H14V10H10V14H3Z'
const frontOnly = 'M14 10H21V21H10V14H14Z'
const overlap = 'M10 10H14V14H10Z'

const icons: Record<BooleanOperation, ReactNode> = {
  Unite: <path d="M3 3H14V10H21V21H10V14H3Z" fill="currentColor" fillOpacity=".25" />,
  'Minus front': <><path d={front} strokeDasharray="1.5 2" opacity=".55" /><path d={backOnly} fill="currentColor" fillOpacity=".25" /></>,
  'Minus back': <><path d={back} strokeDasharray="1.5 2" opacity=".55" /><path d={frontOnly} fill="currentColor" fillOpacity=".25" /></>,
  Intersect: <><path d={`${back} ${front}`} strokeOpacity=".4" /><path d={overlap} fill="currentColor" /></>,
  Exclude: <path d={`${backOnly} ${frontOnly}`} fill="currentColor" fillOpacity=".25" />,
  Divide: <><path d={`${backOnly} ${frontOnly}`} /><path d={overlap} fill="currentColor" fillOpacity=".3" /><path d="M2 17H6M4 15V19M18 5H22M20 3V7" /></>,
  Trim: <><path d={backOnly} fill="currentColor" fillOpacity=".12" /><path d={front} fill="currentColor" fillOpacity=".35" /></>,
  Crop: <><path d={back} strokeDasharray="1.5 2" opacity=".55" /><path d={overlap} fill="currentColor" /><path d="M8 10H21V23M10 8V21H23" /></>,
}

export default function PathfinderIcon({ operation }: { operation: BooleanOperation }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
      {icons[operation]}
    </svg>
  )
}
