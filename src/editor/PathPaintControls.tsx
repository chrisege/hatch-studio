/**
 * @file Presents independent fill and stroke controls for the paint modes supported by the caller.
 */

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { RangeGesture } from '@/hatch/Range'
import StrokeGeometryControls from './StrokeGeometryControls'
import type { PaintMode, FillPaint, StrokePaint } from '@/hatch/paint'
import ColorPicker from '@/library/ColorPicker'
import type { useColorLibrary } from '@/library/color-library'

const titles = { transparent: 'Transparent', solid: 'Solid', hatch: 'Hatch' }

export default function PathPaintControls<M extends PaintMode>({ label, modes, fill, stroke, library, gesture, onFill, onStroke }: {
  label: 'Shape' | 'Motif'
  modes: readonly M[]
  fill: FillPaint<M>
  stroke: StrokePaint<M>
  library: ReturnType<typeof useColorLibrary>
  gesture: RangeGesture
  onFill: (fill: FillPaint<M>) => void
  onStroke: (stroke: StrokePaint<M>, fromSlider?: boolean) => void
}) {
  function modeSelect(channel: 'fill' | 'stroke', mode: M, changeMode: (mode: M) => void) {
    return (
      <div className="field-line paint-mode">
        <span>{channel === 'fill' ? 'Fill' : 'Stroke'}</span>
        <Select value={mode} onValueChange={next => changeMode(next as M)}>
          <SelectTrigger aria-label={`${label} ${channel} mode`} size="sm"><SelectValue /></SelectTrigger>
          <SelectContent position="popper">
            {modes.map(option => <SelectItem key={option} value={option}>{titles[option]}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    )
  }

  return (
    <div className="path-paint-controls">
      {modeSelect('fill', fill.mode, mode => onFill({ ...fill, mode }))}
      {fill.mode === 'solid' && <ColorPicker label={`${label} fill`} value={fill.color} library={library}
        onChange={color => onFill({ ...fill, color })} />}
      {modeSelect('stroke', stroke.mode, mode => onStroke({ ...stroke, mode }))}
      {stroke.mode === 'solid' && <ColorPicker label={`${label} stroke`} value={stroke.color} library={library}
        onChange={color => onStroke({ ...stroke, color })} />}
      {stroke.mode !== 'transparent' && <StrokeGeometryControls label={`${label} stroke`} stroke={stroke} gesture={gesture}
        onChange={(changes, fromSlider) => onStroke({ ...stroke, ...changes }, fromSlider)} />}
    </div>
  )
}
