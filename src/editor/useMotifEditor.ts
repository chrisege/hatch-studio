import { useState } from 'react'
import type { PathKit } from 'pathkit-wasm'
import { translateShape } from '@/canvas/edit-shape'
import { getMotif, motifBoard, round, type Shape } from '@/hatch/hatch'
import type useEditorDocument from './useEditorDocument'

export default function useMotifEditor(editor: ReturnType<typeof useEditorDocument>, getGeometry: () => Promise<PathKit>, notify: (message: string) => void) {
  const layer = editor.selectedShape
  const [deselectedLayer, setDeselectedLayer] = useState<string | null>(null)
  const [gesture, setDraft] = useState<{ source: Shape; shape: Shape } | null>(null)
  const shape = layer && getMotif(layer.hatch)

  function select(selected: boolean) {
    setDeselectedLayer(selected ? null : layer?.id ?? null)
  }

  async function move(dx: number, dy: number) {
    if (!layer || !shape || (!dx && !dy)) return
    try {
      const moved = translateShape(shape, round(dx), round(dy), await getGeometry())
      editor.commitMotif(layer, moved)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'This motif could not be moved.')
    }
  }

  function center() {
    if (!shape) return
    const { x, y, width, height } = shape.bounds
    select(true)
    void move((motifBoard.width - width) / 2 - x, (motifBoard.height - height) / 2 - y)
  }

  const draft = gesture && gesture.source === shape ? gesture.shape : null
  return { shape, draft, setDraft, selected: Boolean(layer && layer.id !== deselectedLayer), select, move, center }
}
