/**
 * @file Displays the isolated motif and connects pointer gestures and editing handles to motif
 *       updates.
 */

import type { PathKit } from 'pathkit-wasm'
import Artwork from '@/canvas/Artwork'
import ShapeEditor from '@/canvas/ShapeEditor'
import type { Tool } from '@/canvas/Drawing'
import type { ShapeItem } from '@/document/document'
import { motifBoard, type Shape } from '@/hatch/hatch'
import type useMotifEditor from './useMotifEditor'

const position = { x: 0, y: 0 }

export default function MotifCanvas({ layer, motif, preview, tool, getGeometry, onEdit, onCommit, onError }: {
  layer: ShapeItem
  motif: ReturnType<typeof useMotifEditor>
  tool: Tool
  preview?: Shape
  getGeometry: () => Promise<PathKit>
  onEdit: (id: string) => void
  onCommit: (layer: ShapeItem, shape: Shape) => void
  onError: (message: string) => void
}) {
  const { shape, hatch, selected, select, move } = motif
  if (!shape || !hatch) return null

  return (
    <>
      <Artwork frame={motifBoard} motif={{ id: layer.id, shape: preview ?? shape, hatch }}
        interaction={{
          selection: selected ? [layer.id] : [], movable: tool === 'select',
          onSelect: id => select(id !== null), onMove: (_ids, dx, dy) => void move(dx, dy), onEdit,
        }} />
      {selected && !preview && <ShapeEditor key={`${layer.id}-${tool}`} shape={shape} position={position} frame={motifBoard}
        editing={tool === 'edit'} getGeometry={getGeometry} onPreview={motif.setDraft}
        onCommit={next => onCommit(layer, next)} onError={onError} />}
    </>
  )
}
