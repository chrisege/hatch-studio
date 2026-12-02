/**
 * @file Checks shared motif references, preset edits, naming, and live preview behavior.
 */

import { expect, test } from 'bun:test'
import { motifs } from '@/hatch/hatch'
import { createShape, emptyDocument, parseDocument, type Group, type NamedMotif, type StudioDocument } from '../document'
import { applyMotif, editMotif, motifCopyName, motifUsage, previewMotif } from '../motifs'

const entry: NamedMotif = { id: 'motif-1', name: 'Mark', shape: motifs.Cross }
const starter = createShape('layer-1', 'First layer', motifs.Dot)
const follower = createShape('layer-2', 'Second layer', motifs.Dot)
const active = { ...starter, hatch: applyMotif(starter.hatch, entry) }
const dormant = { ...follower, hatch: { ...applyMotif(follower.hatch, entry), motif: 'Dot' as const } }
const group: Group = { kind: 'group', id: 'group', name: 'Group', children: [active, dormant], hidden: false }
const unrelated = { ...starter, id: 'layer-3' }
const document: StudioDocument = { ...emptyDocument, items: [group, unrelated], customMotifs: [entry] }

test('propagates shared motif edits through groups and preserves layers on presets', () => {
  const result = editMotif(document, active.id, active.hatch, motifs.Dash, 'new-motif')
  expect(result.customMotifs).toEqual([{ ...entry, shape: motifs.Dash }])
  expect(motifUsage(result.items, entry.id)).toBe(1)
  expect(result.items[0]).toMatchObject({ children: [
    { hatch: { motif: 'Custom', customId: entry.id, custom: motifs.Dash } },
    { hatch: { motif: 'Dot', customId: entry.id, custom: motifs.Dash } },
  ] })
  expect(result.items[1]).toBe(unrelated)
  expect(parseDocument(JSON.stringify(result))).toEqual(result)
  expect(previewMotif(document.items, active, motifs.Dash)).toEqual(result.items)
  expect(document.customMotifs).toEqual([entry])
})

test('forks edited presets and ignores unchanged, missing, or stale targets', () => {
  const modified = editMotif(document, unrelated.id, unrelated.hatch, motifs.Dot, 'new-motif')
  expect(modified.customMotifs).toEqual([entry, { id: 'new-motif', name: 'Ripple copy', shape: motifs.Dot }])
  expect(modified.items[0]).toBe(group)
  expect(editMotif(document, 'missing', unrelated.hatch, motifs.Dot, 'new-motif')).toBe(document)
  expect(editMotif(document, unrelated.id, unrelated.hatch, motifs.Ripple, 'new-motif')).toBe(document)
  expect(editMotif(modified, unrelated.id, unrelated.hatch, motifs.Dash, 'another')).toBe(modified)
  expect(editMotif(document, active.id, { ...active.hatch, custom: motifs.Dash }, motifs.Dot, 'another')).toBe(document)
  expect(previewMotif(document.items, unrelated, motifs.Dot)[0]).toBe(group)
})

test('gives copies unique names within the project name limit', () => {
  const name = 'M'.repeat(65)
  const first = motifCopyName(name, [])
  const second = motifCopyName(name, [{ ...entry, name: first }])
  expect(first).toBe('M'.repeat(60) + ' copy')
  expect(second).toBe('M'.repeat(58) + ' copy 2')
})
