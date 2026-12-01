import { useState } from 'react'
import {
  AlignEndHorizontal, AlignEndVertical, AlignStartHorizontal, AlignStartVertical,
  AlignCenterHorizontal, AlignCenterVertical, BringToFront, SendToBack, LayoutGrid,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import Panel from '@/hatch/Panel'
import TooltipButton from '@/components/TooltipButton'
import type { Alignment, Axis, BooleanOperation } from '@/geometry/arrange'

const alignments = [
  { label: 'Align left', icon: AlignStartVertical, axis: 'x', alignment: 'start' },
  { label: 'Align horizontal centers', icon: AlignCenterVertical, axis: 'x', alignment: 'center' },
  { label: 'Align right', icon: AlignEndVertical, axis: 'x', alignment: 'end' },
  { label: 'Align top', icon: AlignStartHorizontal, axis: 'y', alignment: 'start' },
  { label: 'Align vertical centers', icon: AlignCenterHorizontal, axis: 'y', alignment: 'center' },
  { label: 'Align bottom', icon: AlignEndHorizontal, axis: 'y', alignment: 'end' },
] as const
const operations: BooleanOperation[] = ['Unite', 'Minus front', 'Minus back', 'Intersect', 'Exclude', 'Divide', 'Trim', 'Crop']

export default function ArrangePanel({ count, shapeCount, busy, onAlign, onDistribute, onBoolean, onStack }: {
  count: number
  shapeCount: number
  busy: boolean
  onAlign: (axis: Axis, alignment: Alignment, artboard: boolean) => void
  onDistribute: (axis: Axis, mode: 'centers' | 'gaps') => void
  onBoolean: (operation: BooleanOperation) => void
  onStack: (direction: 'front' | 'back') => void
}) {
  const [alignTo, setAlignTo] = useState<'selection' | 'artboard'>('selection')
  return (
    <Panel title="Arrange and combine" icon={LayoutGrid} className="arrange-panel" defaultOpen={false}>
      <fieldset>
        <legend>Stacking</legend>
        <Button variant="outline" size="sm" disabled={!count || busy} onClick={() => onStack('front')}><BringToFront /> Bring to front</Button>
        <Button variant="outline" size="sm" disabled={!count || busy} onClick={() => onStack('back')}><SendToBack /> Send to back</Button>
      </fieldset>
      <fieldset>
        <legend>Align to</legend>
        <div className="align-target">
          <Button variant="outline" size="sm" aria-pressed={alignTo === 'selection'} onClick={() => setAlignTo('selection')}>Selection</Button>
          <Button variant="outline" size="sm" aria-pressed={alignTo === 'artboard'} onClick={() => setAlignTo('artboard')}>Artboard</Button>
        </div>
        <div className="alignment-buttons">
          {alignments.map(({ label, icon: Icon, axis, alignment }) => (
            <TooltipButton key={label} size="icon" variant="ghost" aria-label={label} title={label}
              disabled={count < (alignTo === 'artboard' ? 1 : 2) || busy}
              onClick={() => onAlign(axis, alignment, alignTo === 'artboard')}><Icon /></TooltipButton>
          ))}
        </div>
      </fieldset>
      {count >= 3 && <fieldset>
        <legend>Distribute</legend>
        <div className="arrange-grid">
          {(['x', 'y'] as const).map(axis => (['centers', 'gaps'] as const).map(mode => (
            <Button key={axis + mode} variant="outline" size="sm" disabled={busy}
              onClick={() => onDistribute(axis, mode)}>{axis === 'x' ? 'Horizontal' : 'Vertical'} {mode}</Button>
          )))}
        </div>
      </fieldset>}
      {shapeCount >= 2 && <fieldset>
        <legend>Pathfinder</legend>
        <div className="arrange-grid">
          {operations.map(operation => <Button key={operation} variant="outline" size="sm"
            disabled={busy || (operation === 'Divide' && shapeCount !== 2)}
            onClick={() => onBoolean(operation)}>{operation}</Button>)}
        </div>
      </fieldset>}
    </Panel>
  )
}
