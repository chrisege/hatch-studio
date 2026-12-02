/**
 * @file Applies selection-aware geometry operations to a sibling stack through the document
 *       history.
 */

import { useState } from 'react'
import type { PathKit } from 'pathkit-wasm'
import { alignItems, booleanItems, distributeItems, type Alignment, type Axis, type BooleanOperation } from '@/geometry/arrange'
import { itemIsVisible, type Item, type ShapeItem } from '@/document/document'
import type useEditorDocument from './useEditorDocument'

const newId = () => crypto.randomUUID()

function hasVisibleShape(item: Item): boolean {
  return !item.hidden && (item.kind === 'shape' || item.children.some(hasVisibleShape))
}

export default function useArrangement(
  { chosen, changeStack, document, selectedIds, stack }: ReturnType<typeof useEditorDocument>,
  getGeometry: () => Promise<PathKit>,
  setNotice: (notice: string) => void,
) {
  const [busy, setBusy] = useState(false)
  const visibleChosen = chosen.filter(item => itemIsVisible(document.items, item.id) && hasVisibleShape(item))
  const shapesForBoolean = visibleChosen.filter((item): item is ShapeItem => item.kind === 'shape')
  const booleanCandidates = shapesForBoolean.length === chosen.length ? shapesForBoolean : []

  /**
   * Skips geometry requests while busy and reports failures without replacing the selection.
   */
  async function arrange(command: (kit: PathKit) => void) {
    if (busy) return
    setBusy(true)
    try {
      command(await getGeometry())
    } catch {
      setNotice('Unable to complete the vector operation.')
    } finally {
      setBusy(false)
    }
  }

  function applyLayout(items: Item[]) {
    const changes = new Map(items.map(item => [item.id, item]))
    changeStack(siblings => {
      const next = siblings.map(item => changes.get(item.id) ?? item)
      return next.some((item, index) => item !== siblings[index]) ? next : siblings
    })
  }

  function combine(operation: BooleanOperation) {
    void arrange(kit => {
      const result = booleanItems(booleanCandidates, operation, kit, newId)
      if (!result) {
        setNotice('The operation produced no area. The original shapes are still selected.')
        return
      }
      const top = booleanCandidates[booleanCandidates.length - 1]
      changeStack(items => items.flatMap(item => item === top ? [result] : selectedIds.has(item.id) ? [] : [item]), [result.id])
    })
  }

  return {
    count: visibleChosen.length,
    canBringToFront: Boolean(chosen.length && stack?.slice(-chosen.length).some(item => !selectedIds.has(item.id))),
    canSendToBack: Boolean(stack?.slice(0, chosen.length).some(item => !selectedIds.has(item.id))),
    shapeCount: booleanCandidates.length,
    busy,
    onAlign: (axis: Axis, alignment: Alignment, toArtboard: boolean) => void arrange(kit =>
      applyLayout(alignItems(visibleChosen, axis, alignment, toArtboard ? document.frame : null, kit))),
    onDistribute: (axis: Axis, mode: 'centers' | 'gaps') => void arrange(kit => applyLayout(distributeItems(visibleChosen, axis, mode, kit))),
    onBoolean: combine,
    onStack: (direction: 'front' | 'back') => changeStack(items => {
      const rest = items.filter(item => !selectedIds.has(item.id))
      const next = direction === 'front' ? [...rest, ...chosen] : [...chosen, ...rest]
      return next.some((item, index) => item !== items[index]) ? next : items
    }),
  }
}
