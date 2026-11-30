import { Copy, Focus, Waves } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { ShapeItem } from '@/document/document'
import { motifUsage } from '@/document/motifs'
import type { Hatch } from '@/hatch/hatch'
import MotifPicker from '@/hatch/MotifPicker'
import type useEditorDocument from './useEditorDocument'

export default function MotifInspector({ layer, editor, drawMotif, centerMotif, onPick }: {
  layer: ShapeItem
  editor: ReturnType<typeof useEditorDocument>
  drawMotif: () => void
  centerMotif: () => void
  onPick: () => void
}) {
  const { hatch } = layer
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
        <div><h1>Motif editor</h1><p>Editing motif for {layer.name}</p></div>
      </div>
      <section className="inspector-section motif-edit-controls" aria-label="Motif actions">
        <p>{entry ? `Shared by ${count} ${count === 1 ? 'layer' : 'layers'}` : 'Editing a preset creates a custom copy.'}</p>
        <div>
          <Button size="sm" variant="outline" onClick={() => { editor.duplicateMotif(); onPick() }}><Copy /> Duplicate motif</Button>
          <Button size="sm" variant="outline" onClick={centerMotif}><Focus /> Center motif</Button>
        </div>
      </section>
      <MotifPicker project={hatch} customMotifs={editor.customMotifs} patch={pick} drawMotif={drawMotif} renameMotif={editor.renameMotif} />
    </aside>
  )
}
