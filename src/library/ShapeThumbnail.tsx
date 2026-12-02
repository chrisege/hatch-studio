/**
 * @file Fits a library shape into a small SVG silhouette using its path bounds and fill flag.
 */

import type { Shape } from '@/hatch/hatch'

export default function ShapeThumbnail({ shape }: { shape: Shape }) {
  const { x, y, width, height } = shape.bounds
  const padding = Math.max(width, height) / 10
  return (
    <svg viewBox={`${x - padding} ${y - padding} ${width + padding * 2} ${height + padding * 2}`} aria-hidden="true">
      <path d={shape.path} fill={shape.filled ? 'currentColor' : 'none'} fillRule="evenodd"
        stroke="currentColor" strokeWidth={shape.filled ? 0 : 1.6} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
