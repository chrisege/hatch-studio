/**
 * @file Exposes controls for picking, duplicating, centering, and editing the active hatch motif.
 */

import type { PathKit } from 'pathkit-wasm'
import RoughenPath, { type RoughenPreview } from '@/canvas/RoughenPath'
import { getMotif, type Hatch } from '@/hatch/hatch'
import { Copy, Focus, Paintbrush, ScanLine, Waves } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { motifFill, motifStroke } from '@/document/appearance'
import { hatchFor, type ShapeItem } from '@/document/document'
import { motifUsage } from '@/document/motifs'
import MotifPicker from '@/hatch/MotifPicker'
import Panel from '@/hatch/Panel'
import { motifPaintModes, type MotifPaintMode, type PathPaint } from '@/hatch/paint'
import type { useColorLibrary } from '@/library/color-library'
import PathPaintControls from './PathPaintControls'
import type useEditorDocument from './useEditorDocument'

export default function MotifInspector({ layer, editor, colorLibrary, drawMotif, centerMotif, onPick, getGeometry, roughenTarget, onRoughenPreview }: {
  getGeometry: () => Promise<PathKit>
  layer: ShapeItem
  editor: ReturnType<typeof useEditorDocument>
  colorLibrary: ReturnType<typeof useColorLibrary>
  drawMotif: () => void
  centerMotif: () => void
  onPick: () => void
  roughenTarget: string
  onRoughenPreview: (preview: RoughenPreview | null) => void
}) {
  const hatch = hatchFor(layer, editor.channel)
  const shape = getMotif(hatch)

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
      <Panel title="Motif actions" icon={ScanLine} className="motif-edit-controls">
        <p>{entry ? `Shared by ${count} ${count === 1 ? 'layer' : 'layers'}` : 'Editing a preset creates a custom copy.'}</p>
        <div>
          <Button size="sm" variant="outline" onClick={() => { editor.duplicateMotif(); onPick() }}><Copy /> Duplicate motif</Button>
          <Button size="sm" variant="outline" onClick={centerMotif}><Focus /> Center motif</Button>
        </div>
      </Panel>
      <Panel title="Motif appearance" icon={Paintbrush} action={<RoughenPath key={roughenTarget} target={roughenTarget} shape={shape} getGeometry={getGeometry} onPreview={onRoughenPreview}
        onApply={next => editor.commitMotif(layer, next)} />}>
        <PathPaintControls label="Motif" modes={motifPaintModes}
          fill={motifFill(shape, hatch)}
          stroke={motifStroke(shape, hatch)}
          library={colorLibrary} gesture={editor.rangeEvents}
          onFill={fill => updatePaint({ fill })} onStroke={(stroke, fromSlider) => updatePaint({ stroke }, fromSlider)} />
      </Panel>
      <MotifPicker project={hatch} customMotifs={editor.customMotifs} patch={pick} drawMotif={drawMotif} renameMotif={editor.renameMotif} />
    </aside>
  )
}
