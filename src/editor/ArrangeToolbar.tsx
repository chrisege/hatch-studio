/**
 * @file Shows stacking, alignment, distribution, and Pathfinder tools that apply to the current
 *       selection.
 */

import { useState } from 'react'
import {
  AlignEndHorizontal, AlignEndVertical, AlignStartHorizontal, AlignStartVertical,
  AlignCenterHorizontal, AlignCenterVertical, AlignHorizontalDistributeCenter, AlignVerticalDistributeCenter,
  AlignHorizontalSpaceBetween, AlignVerticalSpaceBetween, BringToFront, SendToBack,
} from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import TooltipButton from '@/components/TooltipButton'
import type { BooleanOperation } from '@/geometry/arrange'
import PathfinderIcon from './PathfinderIcon'
import type useArrangement from './useArrangement'

const alignments = [
  { label: 'Align left', icon: AlignStartVertical, axis: 'x', alignment: 'start' },
  { label: 'Align horizontal centers', icon: AlignCenterVertical, axis: 'x', alignment: 'center' },
  { label: 'Align right', icon: AlignEndVertical, axis: 'x', alignment: 'end' },
  { label: 'Align top', icon: AlignStartHorizontal, axis: 'y', alignment: 'start' },
  { label: 'Align vertical centers', icon: AlignCenterHorizontal, axis: 'y', alignment: 'center' },
  { label: 'Align bottom', icon: AlignEndHorizontal, axis: 'y', alignment: 'end' },
] as const
const distributions = [
  { label: 'Horizontal centers', icon: AlignHorizontalDistributeCenter, axis: 'x', mode: 'centers' },
  { label: 'Horizontal gaps', icon: AlignHorizontalSpaceBetween, axis: 'x', mode: 'gaps' },
  { label: 'Vertical centers', icon: AlignVerticalDistributeCenter, axis: 'y', mode: 'centers' },
  { label: 'Vertical gaps', icon: AlignVerticalSpaceBetween, axis: 'y', mode: 'gaps' },
] as const
const operations: BooleanOperation[] = ['Unite', 'Minus front', 'Minus back', 'Intersect', 'Exclude', 'Divide', 'Trim', 'Crop']

export default function ArrangeToolbar({ count, shapeCount, canBringToFront, canSendToBack, busy, onAlign, onDistribute, onBoolean, onStack }: ReturnType<typeof useArrangement>) {
  const [alignTo, setAlignTo] = useState('selection')
  const target = count === 1 ? 'artboard' : alignTo
  if (!count) return null

  return (
    <div className="arrange-toolbar" role="group" aria-label="Arrange and combine">
      {(canBringToFront || canSendToBack) && <div className="arrange-tools" role="group" aria-label="Stacking">
        {canBringToFront && <TooltipButton variant="ghost" size="icon" aria-label="Bring to front" disabled={busy}
          onClick={() => onStack('front')}><BringToFront /></TooltipButton>}
        {canSendToBack && <TooltipButton variant="ghost" size="icon" aria-label="Send to back" disabled={busy}
          onClick={() => onStack('back')}><SendToBack /></TooltipButton>}
      </div>}
      <div className="arrange-tools" role="group" aria-label="Alignment">
        <Select value={target} onValueChange={setAlignTo} disabled={busy || count === 1}>
          <SelectTrigger aria-label="Align to" size="sm"><SelectValue /></SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="selection">Selection</SelectItem>
            <SelectItem value="artboard">Artboard</SelectItem>
          </SelectContent>
        </Select>
        {alignments.map(({ label, icon: Icon, axis, alignment }) => (
          <TooltipButton key={label} size="icon" variant="ghost" aria-label={label} disabled={busy}
            onClick={() => onAlign(axis, alignment, target === 'artboard')}><Icon /></TooltipButton>
        ))}
      </div>
      {count >= 3 && <div className="arrange-tools" role="group" aria-label="Distribute">
        {distributions.map(({ label, icon: Icon, axis, mode }) => (
          <TooltipButton key={label} size="icon" variant="ghost" aria-label={label} title={`Distribute ${label.toLowerCase()}`}
            disabled={busy} onClick={() => onDistribute(axis, mode)}><Icon /></TooltipButton>
        ))}
      </div>}
      {shapeCount >= 2 && <div className="arrange-tools" role="group" aria-label="Pathfinder">
        {operations.filter(operation => operation !== 'Divide' || shapeCount === 2).map(operation => (
          <TooltipButton key={operation} size="icon" variant="ghost" aria-label={operation} disabled={busy}
            onClick={() => onBoolean(operation)}><PathfinderIcon operation={operation} /></TooltipButton>
        ))}
      </div>}
    </div>
  )
}
