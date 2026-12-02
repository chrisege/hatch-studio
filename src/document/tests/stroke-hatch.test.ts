/**
 * @file Checks independent stroke hatch storage and compatibility with inherited legacy settings.
 */

import { expect, test } from 'bun:test'
import { defaultProject, motifs } from '@/hatch/hatch'
import { copyArtwork, pasteArtwork, readArtwork } from '../clipboard'
import { createShape, emptyDocument, hatchFor, parseDocument, withHatch, withoutBoundary, type ShapeItem } from '../document'
import { applyMotif, editMotif, motifUsage } from '../motifs'

const layer: ShapeItem = { ...createShape('layer', 'Layer', defaultProject.boundary),
  paint: { stroke: { mode: 'hatch', width: 12, color: '#112233' } } }

test('inherits legacy stroke settings and keeps them when the fill is first edited', () => {
  expect(hatchFor(layer, 'stroke')).toBe(layer.hatch)
  const changed = withHatch(layer, 'fill', { ...layer.hatch, density: 1 })
  expect(changed.hatch.density).toBe(1)
  expect(hatchFor(changed, 'stroke').density).toBe(layer.hatch.density)
  expect(changed.strokeHatch).not.toHaveProperty('boundary')
  expect(() => parseDocument(JSON.stringify({ ...emptyDocument, items: [{ ...changed, strokeHatch: { density: 1 } }] }))).toThrow()
})

test('recovers and remaps a stroke-only custom motif and updates references in both channels', () => {
  const entry = { id: 'mark', name: 'Mark', shape: motifs.Dash }
  const source = { ...emptyDocument, items: [{ ...layer, strokeHatch: withoutBoundary(applyMotif(layer.hatch, entry)) }] }
  const recovered = parseDocument(JSON.stringify(source))
  const [custom] = recovered.customMotifs!
  const copied = readArtwork(copyArtwork(recovered, recovered.items))!
  expect(copied.customMotifs).toEqual([custom])
  const target = { ...emptyDocument, customMotifs: [{ ...custom, shape: motifs.Dot }] }
  let next = 0
  const pasted = pasteArtwork(target, copied, target.items, () => `id-${++next}`).document
  const pastedLayer = pasted.items[0] as ShapeItem
  expect(pastedLayer.strokeHatch?.customId).toBe('id-1')
  expect(pastedLayer.hatch.motif).toBe('Ripple')
  const same = withHatch(pastedLayer, 'fill', applyMotif(pastedLayer.hatch, pasted.customMotifs![1]))
  const edited = editMotif({ ...pasted, items: [same] }, same.id, hatchFor(same, 'stroke'), motifs.Cross, 'unused', 'stroke')
  const updated = edited.items[0] as ShapeItem
  expect(updated.hatch.custom).toEqual(motifs.Cross)
  expect(updated.strokeHatch?.custom).toEqual(motifs.Cross)
  expect(motifUsage(edited.items, 'id-1')).toBe(1)
})
