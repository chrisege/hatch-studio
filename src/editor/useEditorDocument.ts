/**
 * @file Owns document snapshots, sibling-layer selection, and the mutation paths that feed undo and
 *       redo.
 */

import { useEffect, useRef, useState } from 'react'
import {
  createShape, hatchFor, resetHatch, withHatch, duplicateItem, groupItems, itemIsVisible, nextMotifName, reorderItems, replaceStack,
  sameMotifShape, siblingsContaining, translateItem, ungroupItem, updateItem,
  type Frame, type Item, type ShapeItem, type StudioDocument,
} from '@/document/document'
import { applyMotif, editMotif, motifCopyName } from '@/document/motifs'
import { artboard, getMotif, isShape, type Hatch, type HatchChannel, type Point, type Shape } from '@/hatch/hatch'

const newId = () => crypto.randomUUID()
type Snapshot = { document: StudioDocument; selection: string[] }
type History = { past: Snapshot[]; current: Snapshot; future: Snapshot[] }

function snapshot(document: StudioDocument): Snapshot {
  return { document, selection: document.items.length ? [document.items[document.items.length - 1].id] : [] }
}

export default function useEditorDocument(initialDocument: StudioDocument, requestedChannel: HatchChannel) {
  const [history, setHistory] = useState<History>(() => ({ past: [], current: snapshot(initialDocument), future: [] }))
  const sliderGesture = useRef({ active: false, recorded: false })
  const { document, selection } = history.current
  const stack = selection.length ? siblingsContaining(document.items, selection[0]) : undefined
  const selectedIds = new Set(selection)
  const chosen = stack?.filter(item => selectedIds.has(item.id)) ?? []
  const selectedItem = chosen.length === 1 ? chosen[0] : undefined
  const selectedShape = selectedItem?.kind === 'shape' ? selectedItem : undefined
  const hasFillHatch = !!selectedShape && (!selectedShape.paint?.fill || selectedShape.paint.fill.mode === 'hatch')
  const hasStrokeHatch = selectedShape?.paint?.stroke?.mode === 'hatch'
  const channel: HatchChannel = hasStrokeHatch && (requestedChannel === 'stroke' || !hasFillHatch) ? 'stroke' : 'fill'
  const selectedHatch = selectedShape && hatchFor(selectedShape, channel)
  const customMotifs = document.customMotifs ?? []
  const editableShape = selectedShape && itemIsVisible(document.items, selectedShape.id) ? selectedShape : undefined

  useEffect(() => {
    const end = () => { sliderGesture.current.active = false }
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    return () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
  }, [])

  /**
   * Records immutable changes for undo and redo. Pointer updates within one slider gesture share
   * a history entry.
   */
  function update(makeNext: (current: StudioDocument) => StudioDocument, fromSlider = false, nextSelection?: string[]) {
    const gesture = sliderGesture.current
    const grouped = fromSlider && gesture.active && gesture.recorded
    if (fromSlider && gesture.active) gesture.recorded = true
    setHistory(previous => {
      const next = makeNext(previous.current.document)
      if (next === previous.current.document) return previous
      return {
        past: grouped ? previous.past : [...previous.past.slice(-49), previous.current],
        current: { document: next, selection: nextSelection ?? previous.current.selection }, future: [],
      }
    })
  }

  function patchShape(change: (item: ShapeItem) => ShapeItem, fromSlider = false) {
    if (!selectedShape) return
    update(current => ({
      ...current,
      items: updateItem(current.items, selectedShape.id, item => item.kind === 'shape' ? change(item) : item),
    }), fromSlider)
  }

  function patch(changes: Partial<Hatch>, fromSlider = false) {
    patchShape(item => withHatch(item, channel, { ...hatchFor(item, channel), ...changes }), fromSlider)
  }

  /** Applies a sibling-stack edit only if the document that supplied the stack is still current. */
  function changeStack(change: (items: Item[]) => Item[], nextSelection?: string[]) {
    if (!stack) return
    update(current => {
      if (current !== document) return current
      const items = replaceStack(current.items, stack, change)
      return items === current.items ? current : { ...current, items }
    }, false, nextSelection)
  }

  function select(id: string | null, extend: boolean) {
    const next = !id ? [] : !extend || (stack && !stack.some(item => item.id === id)) ? [id]
      : selectedIds.has(id) ? selection.filter(key => key !== id) : [...selection, id]
    setHistory(previous => ({ ...previous, current: { ...previous.current, selection: next } }))
  }

  function move(ids: string[], dx: number, dy: number) {
    update(current => ({
      ...current,
      items: ids.reduce((items, id) => updateItem(items, id, item => translateItem(item, dx, dy)), current.items),
    }))
  }

  function duplicate() {
    const copies = new Map(chosen.map(item => [item.id, duplicateItem(item, newId)]))
    changeStack(items => items.flatMap(item => {
      const copy = copies.get(item.id)
      return copy ? [item, copy] : [item]
    }), [...copies.values()].map(item => item.id))
  }

  function remove() {
    changeStack(items => items.filter(item => !selectedIds.has(item.id)), [])
  }

  function group() {
    if (chosen.length < 2) return
    const id = newId()
    changeStack(items => groupItems(items, selectedIds, id), [id])
  }

  function ungroup() {
    if (selectedItem?.kind !== 'group') return
    changeStack(items => ungroupItem(items, selectedItem.id), selectedItem.children.map(item => item.id))
  }

  function undo() {
    setHistory(previous => previous.past.length ? {
      past: previous.past.slice(0, -1),
      current: previous.past[previous.past.length - 1],
      future: [previous.current, ...previous.future],
    } : previous)
  }

  function redo() {
    setHistory(previous => previous.future.length ? {
      past: [...previous.past, previous.current],
      current: previous.future[0],
      future: previous.future.slice(1),
    } : previous)
  }

  /** Commits geometry only if the original boundary and position still match the edit target. */
  function commitShape(before: ShapeItem, boundary: Shape) {
    update(current => {
      const items = updateItem(current.items, before.id, item => {
        if (item.kind !== 'shape' || item.hatch.boundary !== before.hatch.boundary || item.position !== before.position) return item
        return { ...item, hatch: { ...item.hatch, boundary } }
      })
      return items === current.items ? current : { ...current, items }
    })
  }

  function registerMotif(shape: Shape, name?: string, reuse = true) {
    if (!selectedShape) return
    const selectedId = selectedShape.id
    const id = newId()
    update(current => {
      const collection = current.customMotifs ?? []
      const reused = reuse && name && collection.find(entry => sameMotifShape(entry.shape, shape))
      const entry = reused || { id, name: name || nextMotifName(collection), shape }
      const items = updateItem(current.items, selectedId, item => item.kind === 'shape'
        ? withHatch(item, channel, applyMotif(hatchFor(item, channel), entry)) : item)
      return items === current.items ? current : {
        ...current, items, customMotifs: reused ? collection : [...collection, entry],
      }
    })
  }

  /** Checks motif bounds before updating the target hatch and any other layers sharing the motif. */
  function commitMotif(layer: ShapeItem, shape: Shape, fromSlider = false) {
    if (!isShape(shape, artboard.width, artboard.height)) throw new Error('This edit exceeds the supported motif bounds.')
    const id = newId()
    update(current => editMotif(current, layer.id, hatchFor(layer, channel), shape, id, channel), fromSlider)
  }

  function duplicateMotif() {
    if (!selectedShape) return
    const hatch = hatchFor(selectedShape, channel)
    const name = customMotifs.find(entry => hatch.motif === 'Custom' && entry.id === hatch.customId)?.name ?? hatch.motif
    registerMotif(getMotif(hatch), motifCopyName(name, customMotifs), false)
  }

  function addShape(shape: Shape, placement?: { name: string; position: Point }) {
    const id = newId()
    update(current => {
      const names = new Set<string>()
      function collect(items: Item[]) {
        for (const item of items) {
          names.add(item.name)
          if (item.kind === 'group') collect(item.children)
        }
      }
      let index = 1
      if (!placement) {
        collect(current.items)
        while (names.has(`Shape ${index}`)) index++
      }
      const item = createShape(id, placement?.name ?? `Shape ${index}`, shape)
      return { ...current, items: [...current.items, placement ? { ...item, position: placement.position } : item] }
    }, false, [id])
  }

  function updateArtboard(frame: Frame) {
    update(current => {
      const before = current.frame
      return frame.width === before.width && frame.height === before.height && frame.unit === before.unit && frame.color === before.color
        ? current : { ...current, frame }
    })
  }

  function changeItem(id: string, change: (item: Item) => Item) {
    update(current => ({ ...current, items: updateItem(current.items, id, change) }))
  }

  const canRaise = Boolean(stack && reorderItems(stack, selectedIds, 1) !== stack)
  const canLower = Boolean(stack && reorderItems(stack, selectedIds, -1) !== stack)
  const rangeEvents = {
    onStart: () => { sliderGesture.current = { active: true, recorded: false } },
    onEnd: () => { sliderGesture.current.active = false },
  }

  return {
    document, selection, stack, chosen, channel, selectedHatch, hasHatch: hasFillHatch || hasStrokeHatch, selectedIds, selectedItem, selectedShape, customMotifs, editableShape,
    canUndo: history.past.length > 0, canRedo: history.future.length > 0, canRaise, canLower, rangeEvents,
    update, replace: (document: StudioDocument) => setHistory({ past: [], current: snapshot(document), future: [] }),
    renameMotif: (id: string, name: string) => update(current => ({
      ...current, customMotifs: current.customMotifs?.map(entry => entry.id === id ? { ...entry, name } : entry),
    })),
    resetHatchSettings: () => patchShape(item => withHatch(item, channel, resetHatch(hatchFor(item, channel)))),
    patchShape, patch, changeStack, select, move, duplicate, remove, group, ungroup, undo, redo,
    commitShape, registerMotif, commitMotif, duplicateMotif, addShape, updateArtboard, changeItem,
    reorder: (direction: -1 | 1) => changeStack(items => reorderItems(items, selectedIds, direction)),
  }
}
