/**
 * @file Serializes selected artwork with its referenced motifs and remaps identities when it is
 *       pasted.
 */

import type { HatchSettings } from '@/hatch/hatch'
import { duplicateItem, parseDocument, replaceStack, sameMotifShape, type Item, type StudioDocument } from './document'

const clipboardType = 'hatch-studio-items'
export const artworkMimeType = 'application/x-hatch-studio-items+json'

/**
 * Encodes selected layer trees and only the custom motifs referenced by their fill or stroke
 * hatches.
 *
 * @param source - The document that owns the selected layers and custom motifs.
 * @param items - The layer trees to copy.
 * @returns The JSON clipboard payload.
 */
export function copyArtwork(source: StudioDocument, items: Item[]) {
  const usedMotifs = new Set<string>()
  function collect(stack: Item[]) {
    for (const item of stack) {
      if (item.kind === 'group') collect(item.children)
      else {
        if (item.hatch.customId) usedMotifs.add(item.hatch.customId)
        if (item.strokeHatch?.customId) usedMotifs.add(item.strokeHatch.customId)
      }
    }
  }
  collect(items)
  return JSON.stringify({
    type: clipboardType,
    document: {
      version: source.version, frame: source.frame, items,
      customMotifs: source.customMotifs?.filter(motif => usedMotifs.has(motif.id)),
    },
  })
}

/**
 * Validates the clipboard envelope and returns null for unrelated text, invalid projects, or
 * empty selections.
 *
 * @param text - The text payload read from the clipboard.
 * @returns A validated document containing copied layers, or null if the payload cannot be pasted.
 */
export function readArtwork(text: string): StudioDocument | null {
  if (!text) return null
  try {
    const envelope = JSON.parse(text) as { type?: unknown; document?: unknown } | null
    if (envelope?.type !== clipboardType) return null
    const document = parseDocument(JSON.stringify(envelope.document))
    return document.items.length ? document : null
  } catch {
    return null
  }
}

/**
 * Duplicates layers with fresh IDs, reuses compatible motifs, and remaps references that collide
 * in the destination.
 *
 * @param target - The destination document.
 * @param source - The document fragment read from the clipboard.
 * @param stack - The destination sibling array from the target layer tree.
 * @param nextId - Supplies a fresh ID for each copied layer or colliding motif.
 * @returns The updated document and the IDs of the pasted top-level layers.
 */
export function pasteArtwork(target: StudioDocument, source: StudioDocument, stack: Item[], nextId: () => string) {
  const collection = [...(target.customMotifs ?? [])]
  const motifIds = new Map<string, string>()
  for (const motif of source.customMotifs ?? []) {
    const existing = collection.find(entry => (entry.id === motif.id || entry.name === motif.name)
      && sameMotifShape(entry.shape, motif.shape))
    if (existing) {
      motifIds.set(motif.id, existing.id)
      continue
    }
    const id = collection.some(entry => entry.id === motif.id) ? nextId() : motif.id
    collection.push({ ...motif, id })
    motifIds.set(motif.id, id)
  }

  function remapHatch<T extends HatchSettings>(hatch: T): T {
    const customId = hatch.customId && motifIds.get(hatch.customId)
    return customId ? { ...hatch, customId } : hatch
  }

  function remap(item: Item): Item {
    if (item.kind === 'group') return { ...item, children: item.children.map(remap) }
    return { ...item, hatch: remapHatch(item.hatch), ...(item.strokeHatch && { strokeHatch: remapHatch(item.strokeHatch) }) }
  }

  const copies = source.items.map(item => remap(duplicateItem(item, nextId)))
  return {
    document: {
      ...target, items: replaceStack(target.items, stack, items => [...items, ...copies]),
      ...(collection.length > 0 && { customMotifs: collection }),
    },
    selection: copies.map(item => item.id),
  }
}
