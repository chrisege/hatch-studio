/**
 * @file Edits stroke width and cap shape while forwarding slider gesture boundaries for undo.
 */

import { Button } from '@/components/ui/button'
import Range, { type RangeGesture } from '@/hatch/Range'
import { pathStrokeLimits, strokeCaps, type StrokePaint } from '@/hatch/paint'

export default function StrokeGeometryControls({ label, stroke, gesture, onChange }: {
  label: string
  stroke: StrokePaint
  gesture: RangeGesture
  onChange: (changes: Partial<Pick<StrokePaint, 'width' | 'cap'>>, fromSlider?: boolean) => void
}) {
  const currentCap = stroke.cap ?? 'round'

  return (
    <div className="stroke-geometry-controls">
      <Range label={`${label} width`} value={stroke.width} step={0.25} {...pathStrokeLimits} {...gesture} unit=" px"
        onChange={(width, fromSlider) => onChange({ width }, fromSlider)} />
      <div className="field-line" role="group" aria-label={`${label} ends`}>
        <span>Ends</span>
        <div className="stroke-caps">
          {strokeCaps.map(cap => <Button key={cap} type="button" size="xs" variant={cap === currentCap ? 'secondary' : 'ghost'}
            aria-pressed={cap === currentCap} onClick={() => { if (cap !== currentCap) onChange({ cap }) }}>
            {cap === 'round' ? 'Round' : 'Square'}
          </Button>)}
        </div>
      </div>
    </div>
  )
}
