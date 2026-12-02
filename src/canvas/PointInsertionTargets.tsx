/**
 * @file Provides pointer and keyboard hit targets for inserting anchors into existing path
 *       segments.
 */

import { contourSegments, segmentPath, type EditablePath, type SegmentTarget } from './edit-shape'
import type { Point } from '@/hatch/hatch'
import type { MouseEvent } from 'react'

export default function PointInsertionTargets({ nodes, local, onInsert }: {
  nodes: EditablePath
  local: (event: MouseEvent<SVGPathElement>) => Point
  onInsert: (target: SegmentTarget, near?: Point) => void
}) {
  return nodes.flatMap((contour, index) => contourSegments(contour).map((segment, i) => {
    const target = { contour: index, segment: i }
    return <path key={`${index}-${i}`} d={segmentPath(segment)} className="point-insertion-target"
      vectorEffect="non-scaling-stroke" role="button" tabIndex={0}
      aria-label={`Add point on contour ${index + 1} segment ${i + 1}`}
      onDoubleClick={event => {
        event.preventDefault()
        event.stopPropagation()
        onInsert(target, local(event))
      }}
      onKeyDown={event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        event.stopPropagation()
        onInsert(target)
      }} />
  }))
}
