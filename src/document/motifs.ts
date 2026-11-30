import { getMotif, type Hatch, type Shape } from '@/hatch/hatch'
import { sameMotifShape, siblingsContaining, type Item, type NamedMotif, type ShapeItem, type StudioDocument } from './document'

export function applyMotif(hatch: Hatch, entry: NamedMotif): Hatch {
  return { ...hatch, motif: 'Custom', custom: entry.shape, customId: entry.id }
}

export function motifCopyName(name: string, collection: NamedMotif[]) {
  const names = new Set(collection.map(entry => entry.name))
  const suffix = ' copy'
  let copy = name.slice(0, 65 - suffix.length) + suffix
  let index = 1
  while (names.has(copy)) {
    const numbered = `${suffix} ${++index}`
    copy = name.slice(0, 65 - numbered.length) + numbered
  }
  return copy
}

export function motifUsage(items: Item[], id: string): number {
  return items.reduce((count, item) => count + (item.kind === 'group' ? motifUsage(item.children, id)
    : Number(item.hatch.motif === 'Custom' && item.hatch.customId === id)), 0)
}

export function editMotif(document: StudioDocument, layerId: string, before: Hatch, shape: Shape, nextId: string): StudioDocument {
  const layer = siblingsContaining(document.items, layerId)?.find(item => item.id === layerId)
  if (layer?.kind !== 'shape' || layer.hatch.motif !== before.motif || layer.hatch.customId !== before.customId
    || getMotif(layer.hatch) !== getMotif(before) || sameMotifShape(getMotif(before), shape)) return document

  const collection = document.customMotifs ?? []
  const shared = before.motif === 'Custom' ? collection.find(entry => entry.id === before.customId) : undefined
  const entry = shared ? { ...shared, shape } : { id: nextId, name: motifCopyName(before.motif, collection), shape }

  return {
    ...document, items: updateReferences(document.items, layerId, entry, shared?.id),
    customMotifs: shared ? collection.map(motif => motif === shared ? entry : motif) : [...collection, entry],
  }
}

export function previewMotif(items: Item[], layer: ShapeItem, shape: Shape) {
  const sharedId = layer.hatch.motif === 'Custom' ? layer.hatch.customId : undefined
  return updateReferences(items, layer.id, { id: sharedId ?? layer.id, name: layer.name, shape }, sharedId)
}

function updateReferences(items: Item[], layerId: string, entry: NamedMotif, sharedId?: string): Item[] {
  const next = items.map(item => {
    if (item.kind === 'group') {
      const children = updateReferences(item.children, layerId, entry, sharedId)
      return children === item.children ? item : { ...item, children }
    }
    if (sharedId && item.hatch.customId === sharedId) return { ...item, hatch: { ...item.hatch, custom: entry.shape } }
    return item.id === layerId ? { ...item, hatch: applyMotif(item.hatch, entry) } : item
  })
  return next.some((item, index) => item !== items[index]) ? next : items
}
