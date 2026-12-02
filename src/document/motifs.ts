/**
 * @file Maintains custom motif identities, updates shared references, and builds temporary artwork
 *       previews.
 */

import { getMotif, type Hatch, type HatchChannel, type HatchSettings, type Shape } from '@/hatch/hatch'
import { hatchFor, withHatch, sameMotifShape, siblingsContaining, type Item, type NamedMotif, type ShapeItem, type StudioDocument } from './document'

/** Stores both the shared motif identity and embedded geometry on the hatch. */
export function applyMotif<T extends HatchSettings>(hatch: T, entry: NamedMotif): T {
  return { ...hatch, motif: 'Custom', custom: entry.shape, customId: entry.id }
}

/** Generates an unused copy name within the project name-length limit. */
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

/** Counts layers using a custom motif, including grouped shapes and both hatch channels. */
export function motifUsage(items: Item[], id: string): number {
  const uses = (hatch?: HatchSettings) => hatch?.motif === 'Custom' && hatch.customId === id
  return items.reduce((count, item) => count + (item.kind === 'group' ? motifUsage(item.children, id)
    : Number(uses(item.hatch) || uses(item.strokeHatch))), 0)
}

/**
 * Updates a shared motif or creates a custom copy of a preset, ignoring edits whose source is
 * stale.
 */
export function editMotif(document: StudioDocument, layerId: string, before: Hatch, shape: Shape, nextId: string,
  channel: HatchChannel = 'fill'): StudioDocument {
  const layer = siblingsContaining(document.items, layerId)?.find(item => item.id === layerId)
  if (layer?.kind !== 'shape') return document
  const hatch = hatchFor(layer, channel)
  if (hatch.motif !== before.motif || hatch.customId !== before.customId
    || getMotif(hatch) !== getMotif(before) || sameMotifShape(getMotif(before), shape)) return document

  const collection = document.customMotifs ?? []
  const shared = before.motif === 'Custom' ? collection.find(entry => entry.id === before.customId) : undefined
  const entry = shared ? { ...shared, shape } : { id: nextId, name: motifCopyName(before.motif, collection), shape }

  return {
    ...document, items: updateReferences(document.items, layerId, channel, entry, shared?.id),
    customMotifs: shared ? collection.map(motif => motif === shared ? entry : motif) : [...collection, entry],
  }
}

/** Builds temporary layer geometry with the same shared references affected by a committed edit. */
export function previewMotif(items: Item[], layer: ShapeItem, shape: Shape, channel: HatchChannel = 'fill') {
  const hatch = hatchFor(layer, channel)
  const sharedId = hatch.motif === 'Custom' ? hatch.customId : undefined
  return updateReferences(items, layer.id, channel, { id: sharedId ?? layer.id, name: layer.name, shape }, sharedId)
}

function updateReferences(items: Item[], layerId: string, channel: HatchChannel, entry: NamedMotif, sharedId?: string): Item[] {
  function update<T extends HatchSettings>(hatch: T): T {
    return sharedId && hatch.customId === sharedId ? { ...hatch, custom: entry.shape } : hatch
  }

  const next = items.map(item => {
    if (item.kind === 'group') {
      const children = updateReferences(item.children, layerId, channel, entry, sharedId)
      return children === item.children ? item : { ...item, children }
    }
    if (!sharedId && item.id === layerId) return withHatch(item, channel, applyMotif(hatchFor(item, channel), entry))
    const hatch = update(item.hatch)
    const strokeHatch = item.strokeHatch && update(item.strokeHatch)
    return hatch !== item.hatch || strokeHatch !== item.strokeHatch ? { ...item, hatch, ...(strokeHatch && { strokeHatch }) } : item
  })
  return next.some((item, index) => item !== items[index]) ? next : items
}
