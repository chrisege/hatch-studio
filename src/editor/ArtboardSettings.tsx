/**
 * @file Edits artboard dimensions, units, orientation, aspect ratio, and background through
 *       document updates.
 */

import { Frame as FrameIcon, RectangleHorizontal, RectangleVertical } from 'lucide-react'
import Panel from '@/hatch/Panel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { artboardUnits, displayArtboardDimension, isArtboardUnit, toArtboardPixels } from '@/document/artboard-units'
import ColorPicker from '@/library/ColorPicker'
import type { useColorLibrary } from '@/library/color-library'
import { artboardDimension, aspectRatios, defaultArtboardColor, maxArtboardSize, withAspectRatio, type Frame } from '@/document/document'

export default function ArtboardSettings({ frame, library, onChange }: {
  frame: Frame
  library: ReturnType<typeof useColorLibrary>
  onChange: (frame: Frame) => void
}) {
  const unit = frame.unit ?? 'px'
  const width = displayArtboardDimension(frame.width, unit)
  const height = displayArtboardDimension(frame.height, unit)
  const min = displayArtboardDimension(1, unit)
  const max = displayArtboardDimension(maxArtboardSize, unit)
  const square = frame.width === frame.height
  const landscape = frame.width > frame.height

  return (
    <Panel title="Artboard" icon={FrameIcon} className="artboard-settings" defaultOpen={false} detail={`${width} × ${height} ${unit}`}>
      <div className="artboard-units field-line">
        <span>Units</span>
        <Select value={unit} onValueChange={next => {
          if (isArtboardUnit(next) && next !== unit) onChange({ ...frame, unit: next })
        }}>
          <SelectTrigger size="sm" aria-label="Artboard units"><SelectValue /></SelectTrigger>
          <SelectContent position="popper">
            {Object.entries(artboardUnits).map(([value, name]) => <SelectItem key={value} value={value}>{name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="artboard-orientation field-line">
        <span>Orientation</span>
        <div className="artboard-orientation-options" role="group" aria-label="Artboard orientation"
          title={square ? 'Square artboards have no orientation' : undefined}>
          <Button type="button" size="xs" variant="outline" aria-pressed={landscape} disabled={square}
            onClick={() => { if (!landscape) onChange({ ...frame, width: frame.height, height: frame.width }) }}>
            <RectangleHorizontal /> Landscape
          </Button>
          <Button type="button" size="xs" variant="outline" aria-pressed={!landscape && !square} disabled={square}
            onClick={() => { if (landscape) onChange({ ...frame, width: frame.height, height: frame.width }) }}>
            <RectangleVertical /> Portrait
          </Button>
        </div>
      </div>
      <form className="artboard-size-form" key={`${frame.width}x${frame.height}:${unit}`} onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const nextWidth = Number(data.get('width'))
        const nextHeight = Number(data.get('height'))
        onChange({
          ...frame,
          width: nextWidth === width ? frame.width : artboardDimension(toArtboardPixels(nextWidth, unit), unit),
          height: nextHeight === height ? frame.height : artboardDimension(toArtboardPixels(nextHeight, unit), unit),
        })
      }}>
        <label>Width <Input type="number" name="width" min={min} max={max} step="any" required defaultValue={width} /></label>
        <label>Height <Input type="number" name="height" min={min} max={max} step="any" required defaultValue={height} /></label>
        <Button size="sm" variant="outline" type="submit">Apply</Button>
      </form>
      <div className="aspect-options" role="group" aria-label="Artboard aspect ratio">
        {aspectRatios.map(ratio => (
          <Button key={ratio} variant="outline" size="sm" onClick={() => onChange(withAspectRatio(frame, ratio))}>{ratio}</Button>
        ))}
      </div>
      <div className="artboard-color">
        <ColorPicker label="Background" value={frame.color ?? defaultArtboardColor} library={library}
          onChange={color => onChange({ ...frame, color })} />
      </div>
    </Panel>
  )
}
