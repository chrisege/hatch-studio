/**
 * @file Renders a compact SVG preview of a hatch motif for the inspector picker.
 */

import { motifTransform, type Shape } from './hatch'

export default function MotifIcon({ shape }: { shape: Shape }) {
  return (
    <svg viewBox="-23 -23 46 46" aria-hidden="true">
      <path d={shape.path} transform={motifTransform(shape)} fill={shape.filled ? 'currentColor' : 'none'} fillRule="evenodd"
        stroke="currentColor" strokeWidth={Math.max(shape.bounds.width, shape.bounds.height) / 20} strokeLinecap="round" />
    </svg>
  )
}
