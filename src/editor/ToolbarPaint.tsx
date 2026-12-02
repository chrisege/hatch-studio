/**
 * @file Connects the left tool rail’s fill and stroke swatches to the selected shape or motif.
 */

import { ArrowLeftRight } from 'lucide-react'
import TooltipButton from '@/components/TooltipButton'
import { changeShapePaint, motifFill, motifStroke, shapeFill, shapeStroke, swapMotifPaint, swapShapePaint } from '@/document/appearance'
import { hatchFor, withHatch, type ShapeItem } from '@/document/document'
import type { HatchChannel } from '@/hatch/hatch'
import { motifPaintModes, shapePaintModes, type MotifPaintMode, type PaintMode, type StrokePaint } from '@/hatch/paint'
import type { useColorLibrary } from '@/library/color-library'
import ToolbarPaintSwatch from './ToolbarPaintSwatch'
import StrokeGeometryControls from './StrokeGeometryControls'
import type useEditorDocument from './useEditorDocument'
import type useMotifEditor from './useMotifEditor'

export default function ToolbarPaint({ editor, layer, motif, library }: {
  editor: ReturnType<typeof useEditorDocument>
  layer: ShapeItem
  library: ReturnType<typeof useColorLibrary>
  motif?: ReturnType<typeof useMotifEditor>
}) {
  const motifShape = motif?.shape
  const motifHatch = motif?.hatch
  const fill = motifShape && motifHatch ? motifFill(motifShape, motifHatch) : shapeFill(layer)
  const stroke = motifShape && motifHatch ? motifStroke(motifShape, motifHatch) : shapeStroke(layer)
  const modes = motifShape && motifHatch ? motifPaintModes : shapePaintModes

  function change(channel: HatchChannel, changes: Partial<StrokePaint>, fromSlider = false) {
    if (motifShape && motifHatch) {
      const motifChanges = changes as Partial<StrokePaint<MotifPaintMode>>
      const paint = channel === 'fill'
        ? { fill: { ...motifFill(motifShape, motifHatch), ...motifChanges } }
        : { stroke: { ...motifStroke(motifShape, motifHatch), ...motifChanges } }
      editor.commitMotif(layer, { ...motifShape, paint: { ...motifShape.paint, ...paint } }, fromSlider)
      return
    }

    editor.patchShape(item => {
      const current = channel === 'fill' ? shapeFill(item) : shapeStroke(item)
      if (current.mode === 'hatch' && changes.color !== undefined) {
        return withHatch(item, channel, { ...hatchFor(item, channel), ink: changes.color })
      }
      return changeShapePaint(item, channel === 'fill'
        ? { fill: { ...shapeFill(item), ...changes } } : { stroke: { ...shapeStroke(item), ...changes } })
    }, fromSlider)
  }

  function swap() {
    if (motifShape && motifHatch) editor.commitMotif(layer, swapMotifPaint(motifShape, motifHatch))
    else editor.patchShape(swapShapePaint)
  }

  return (
    <div className="toolbar-paint" role="group" aria-label="Fill and stroke paint">
      <div className="toolbar-paint-swatches">
        <ToolbarPaintSwatch channel="stroke" mode={stroke.mode} modes={modes} library={library}
          color={stroke.mode === 'hatch' ? hatchFor(layer, 'stroke').ink : stroke.color}
          onMode={mode => change('stroke', { mode })} onColor={color => change('stroke', { color })}>
          {stroke.mode !== 'transparent' && <StrokeGeometryControls label="Quick stroke" stroke={stroke} gesture={editor.rangeEvents}
            onChange={(changes, fromSlider) => change('stroke', changes, fromSlider)} />}
        </ToolbarPaintSwatch>
        <ToolbarPaintSwatch channel="fill" mode={fill.mode} modes={modes} library={library}
          color={fill.mode === 'hatch' ? hatchFor(layer, 'fill').ink : fill.color}
          onMode={mode => change('fill', { mode })} onColor={color => change('fill', { color })} />
      </div>
      <TooltipButton type="button" variant="ghost" size="icon" className="paint-swap-button"
        aria-label="Swap fill and stroke" onClick={swap}><ArrowLeftRight /></TooltipButton>
    </div>
  )
}
