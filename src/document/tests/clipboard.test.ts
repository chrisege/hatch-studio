/**
 * @file Checks clipboard envelopes, referenced motif collection, and paste identity remapping.
 */

import { expect, test } from 'bun:test'
import { copyArtwork, pasteArtwork, readArtwork } from '../clipboard'
import { createShape, emptyDocument, type Group, type NamedMotif, type ShapeItem } from '../document'
import { motifs } from '@/hatch/hatch'

const motif: NamedMotif = { id: 'mark', name: 'Dots', shape: motifs.Dot }
const layer = createShape('source', 'Drawing', motifs.Dot)
const withMotif: ShapeItem = { ...layer, hatch: { ...layer.hatch, motif: 'Custom', custom: motif.shape, customId: motif.id } }
const group: Group = { id: 'group', kind: 'group', name: 'Pair', hidden: false, children: [withMotif, layer] }
const actualGroup = { ...group, children: [withMotif, { ...layer, id: 'behind' }] }
const source = { ...emptyDocument, items: [actualGroup], customMotifs: [motif, { ...motif, id: 'unused' }] }

const identifiers = () => {
  let sequence = 0
  return () => `new-${++sequence}`
}

test('copies a group with only the custom motifs its children use', () => {
  const data = readArtwork(copyArtwork(source, [actualGroup]))
  expect(data?.items).toEqual([actualGroup])
  expect(data?.customMotifs).toEqual([motif])
  for (const invalid of ['', 'ordinary text', 'null', '{}', '{"type":"hatch-studio-items"}', copyArtwork(source, [])]) {
    expect(readArtwork(invalid)).toBeNull()
  }
})

test('pastes groups in the target stack, remaps a colliding motif, and reuses it on repeated paste', () => {
  const destinationGroup: Group = { ...group, id: 'dest', children: [{ ...layer, id: 'orig' }] }
  const before = {
    ...emptyDocument, items: [destinationGroup],
    customMotifs: [{ id: 'mark', name: 'Different motif', shape: motifs.Dash }],
  }
  const clipboard = readArtwork(copyArtwork(source, [actualGroup]))!
  const nextId = identifiers()
  const first = pasteArtwork(before, clipboard, destinationGroup.children, nextId)
  const nested = first.document.items[0] as Group
  const pasted = nested.children[1] as Group
  expect(pasted).toMatchObject({
    name: 'Pair copy', id: 'new-2', children: [
      { id: 'new-3', position: { x: 20, y: 20 }, hatch: { customId: 'new-1', custom: motif.shape } },
      { id: 'new-4', position: { x: 20, y: 20 } },
    ],
  })
  expect(first.selection).toEqual(['new-2'])
  expect(first.document.customMotifs).toMatchObject([{ id: 'mark' }, { ...motif, id: 'new-1' }])
  const second = pasteArtwork(first.document, clipboard, first.document.items, nextId)
  expect(second.document.customMotifs).toEqual(first.document.customMotifs)
  const [usingMotif, ordinary] = (second.document.items[1] as Group).children as ShapeItem[]
  expect(usingMotif.hatch.customId).toBe('new-1')
  expect(ordinary.hatch.customId).toBeUndefined()
})
