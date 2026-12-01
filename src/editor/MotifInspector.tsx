import type { PathKit } from 'pathkit-wasm'
import RoughenPath from '@/canvas/RoughenPath'
import { clamp, getMotif, motifStrokeWidth, round, type Hatch } from '@/hatch/hatch'
import { Copy, Focus, Waves } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { hatchFor, type ShapeItem } from '@/document/document'
import { motifUsage } from '@/document/motifs'
import MotifPicker from '@/hatch/MotifPicker'
import Panel from '@/hatch/Panel'
import { motifPaintModes, pathStrokeLimits, type MotifPaintMode, type PathPaint } from '@/hatch/paint'
import { useColorLibrary } from '@/library/color-library'
import PathPaintControls from './PathPaintControls'
import type useEditorDocument from './useEditorDocument'

export default function MotifInspector({ layer, editor, drawMotif, centerMotif, onPick, getGeometry }: {
  getGeometry: () => Promise<PathKit>
  layer: ShapeItem
  editor: ReturnType<typeof useEditorDocument>
  drawMotif: () => void
  centerMotif: () => void
  onPick: () => void
}) {
  const hatch = hatchFor(layer, editor.channel)
  const colorLibrary = useColorLibrary()
  const shape = getMotif(hatch)
  const inheritedWidth = clamp(round(motifStrokeWidth(shape, hatch.thickness)), pathStrokeLimits.min, pathStrokeLimits.max)

  function updatePaint(paint: PathPaint<MotifPaintMode>, fromSlider = false) {
    editor.commitMotif(layer, { ...shape, paint: { ...shape.paint, ...paint } }, fromSlider)
  }
  const entry = hatch.motif === 'Custom' && editor.customMotifs.find(motif => motif.id === hatch.customId)
  const count = entry ? motifUsage(editor.document.items, entry.id) : 0

  function pick(changes: Partial<Hatch>) {
    editor.patch(changes)
    onPick()
  }

  return (
    <aside className="inspector" aria-label="Motif inspector">
      <div className="inspector-heading">
        <div className="inspector-heading-icon"><Waves size={18} /></div>
        <div><h1>Motif editor</h1><p>Editing {editor.channel === 'stroke' ? 'stroke motif' : 'motif'} for {layer.name}</p></div>
      </div>
      <section className="inspector-section motif-edit-controls" aria-label="Motif actions">
        <p>{entry ? `Shared by ${count} ${count === 1 ? 'layer' : 'layers'}` : 'Editing a preset creates a custom copy.'}</p>
        <div>
          <Button size="sm" variant="outline" onClick={() => { editor.duplicateMotif(); onPick() }}><Copy /> Duplicate motif</Button>
          <Button size="sm" variant="outline" onClick={centerMotif}><Focus /> Center motif</Button>
        </div>
      </section>
      <Panel title="Motif appearance" action={<RoughenPath shape={shape} getGeometry={getGeometry}
        onApply={next => editor.commitMotif(layer, next)} />}>
        <PathPaintControls label="Motif" modes={motifPaintModes}
          fill={shape.paint?.fill ?? { mode: shape.filled ? 'solid' : 'transparent', color: hatch.ink }}
          stroke={shape.paint?.stroke ?? { mode: 'solid', color: hatch.ink, width: inheritedWidth }}
          library={colorLibrary} gesture={editor.rangeEvents}
          onFill={fill => updatePaint({ fill })} onStroke={(stroke, fromSlider) => updatePaint({ stroke }, fromSlider)} />
      </Panel>
      <MotifPicker project={hatch} customMotifs={editor.customMotifs} patch={pick} drawMotif={drawMotif} renameMotif={editor.renameMotif} />
    </aside>
  )
}
