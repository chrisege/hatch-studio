/**
 * @file Checks migration, validation, layer operations, artboard metadata, and SVG export.
 */

import { describe, expect, test } from 'bun:test'
import {
  artboardDimension, createShape, duplicateItem, emptyDocument, exportDocument, groupItems, parseDocument,
  reorderItems, replaceStack, resetHatch, sampleDocument, siblingsContaining, translateItem, ungroupItem,
  updateItem, withAspectRatio, type Group, type Item, type ShapeItem, type StudioDocument,
} from '../document'
import { displayArtboardDimension, isArtboardUnit, toArtboardPixels } from '../artboard-units'
import { defaultProject, type Shape } from '@/hatch/hatch'

const boundary: Shape = {
  path: 'M 0 0 H 30 V 20 H 0 Z', bounds: { x: 0, y: 0, width: 30, height: 20 }, filled: true,
}
const shape = (id: string) => createShape(id, id, boundary)
const a = shape('a')
const b = shape('b')
const c = shape('c')

describe('document files and artboard', () => {
  test('migrates version 1 names and hatch settings and preserves version 2 groups and offsets', () => {
    const legacy = { ...defaultProject, name: 'Old piece', ink: '#123456', dispersion: 37 }
    const migrated = parseDocument(JSON.stringify(legacy))
    expect(migrated).toMatchObject({
      version: 2, name: 'Old piece', frame: { width: 900, height: 620 },
      items: [{ kind: 'shape', position: { x: 0, y: 0 }, hatch: { ink: '#123456', dispersion: 37 } }],
    })
    const group: Group = { kind: 'group', id: 'group', name: 'My group', hidden: true, children: [translateItem(a, 35.25, -20), b] }
    const doc = { ...migrated, items: [group, c], frame: { width: 333, height: 222 } }
    expect(parseDocument(JSON.stringify(doc))).toEqual(doc)
    expect(parseDocument(JSON.stringify(emptyDocument))).toEqual(emptyDocument)
    expect(parseDocument(JSON.stringify(sampleDocument))).toEqual(sampleDocument)
  })

  test('rejects unsupported versions, malformed scene trees, duplicate IDs, and bad coordinates', () => {
    for (const patch of [
      { version: 3 }, { frame: null }, { frame: { width: 0, height: 500 } },
      { frame: { width: 900, height: 4097 } }, { frame: { width: '2.2', height: 30 } },
      { frame: { width: 900, height: 620, unit: 'cm' } }, { frame: { width: 900, height: 620, unit: null } },
      { frame: { width: 900, height: 620, color: 'url(#paint)' } }, { frame: { width: 900, height: 620, color: null } },
      { name: [] }, { items: null }, { items: [a, a] },
      { items: [null] }, { items: [{ ...a, id: '' }] }, { items: [{ ...a, name: ' ' }] },
      { items: [{ ...a, hidden: 'no' }] }, { items: [{ ...a, kind: 'group' }] },
      { items: [{ ...a, kind: 'ellipse' }] }, { items: [{ ...a, position: null }] },
      { items: [{ ...a, position: { x: 2, y: '0' } }] },
      { items: [{ ...a, hatch: { ...a.hatch, ink: 'rgb(0,0,0)' } }] },
      { items: [a, { kind: 'group', id: 'g', name: 'G', hidden: false, children: [a] }] },
    ]) {
      expect(() => parseDocument(JSON.stringify({ ...emptyDocument, ...patch })))
        .toThrow('Choose a valid Hatch Studio project file.')
    }
  })

  test('fits portrait ratios within the artboard limit and rounds pixel dimensions', () => {
    expect(artboardDimension(0)).toBe(1)
    expect(artboardDimension(21.6)).toBe(22)
    expect(artboardDimension(5000)).toBe(4096)
    expect(withAspectRatio({ width: 4096, height: 200 }, '9:16')).toEqual({ width: 2304, height: 4096 })
    expect(withAspectRatio({ width: 768, height: 200 }, '3:2')).toEqual({ width: 768, height: 512 })
  })

  test('round-trips physical dimensions and retains units in the SVG size and aspect ratios', () => {
    expect(toArtboardPixels(1, 'in')).toBe(96)
    expect(displayArtboardDimension(96, 'mm')).toBe(25.4)
    expect(isArtboardUnit('px')).toBe(true)
    expect(isArtboardUnit('constructor')).toBe(false)
    const frame = { width: toArtboardPixels(210, 'mm'), height: toArtboardPixels(297, 'mm'), unit: 'mm' as const }
    const scene = { ...emptyDocument, frame }
    expect(parseDocument(JSON.stringify(scene))).toEqual(scene)
    expect(exportDocument(scene)).toContain(`viewBox="0 0 ${frame.width} ${frame.height}" width="210mm" height="297mm"`)
    expect(withAspectRatio(frame, '3:2')).toEqual({ ...frame, height: frame.width * 2 / 3 })
    expect(artboardDimension(2.25, 'in')).toBe(2.25)
  })

  test('exports the default white artboard and puts a saved background behind the artwork', () => {
    expect(exportDocument(emptyDocument)).toContain('<rect width="900" height="620" fill="#ffffff"/>')
    const scene = { ...emptyDocument, frame: { width: 900, height: 620, color: '#c8aadc' }, items: [a] }
    expect(parseDocument(JSON.stringify(scene))).toEqual(scene)
    const svg = exportDocument(scene)
    expect(svg).toContain('<rect width="900" height="620" fill="#c8aadc"/>')
    expect(svg.indexOf('<rect')).toBeLessThan(svg.indexOf('<g transform="translate('))
  })

  test('exports the current viewport, visible groups, independent colors, positions, and collision-free clipping', () => {
    const shapeA = { ...a, hatch: { ...a.hatch, ink: '#112233' } }
    const shapeB = { ...b, hatch: { ...b.hatch, ink: '#445566' }, position: { x: 10, y: -45 } }
    const hiddenGroup: Group = { kind: 'group', id: 'g1', name: 'Hidden', hidden: true, children: [c] }
    const visibleGroup: Group = { kind: 'group', id: 'g2', name: 'Visible', hidden: false, children: [shapeB] }
    const scene: StudioDocument = { version: 2, frame: { width: 705, height: 916 }, items: [shapeA, hiddenGroup, visibleGroup] }
    const svg = exportDocument(scene)
    expect(svg).toContain('viewBox="0 0 705 916"')
    expect(svg).toContain('<g transform="translate(10 -45)">')
    expect(svg.indexOf('stroke="#112233"')).toBeLessThan(svg.indexOf('stroke="#445566"'))
    expect([...svg.matchAll(/<clipPath id="([^"]+)"/g)].map(match => match[1])).toEqual(['boundary-0', 'boundary-1'])
    expect([...new Set([...svg.matchAll(/<use href="#([^"]+)"/g)].map(match => match[1]))]).toEqual(['motif-0', 'motif-1'])
  })
})

describe('layer operations', () => {
  test('groups siblings at the frontmost selected layer and ungroups in their original internal order', () => {
    const stack = [a, b, c]
    expect(groupItems(stack, new Set(['a']), 'g')).toBe(stack)
    const grouped = groupItems(stack, new Set(['a', 'c']), 'g')
    expect(grouped).toMatchObject([b, { id: 'g', children: [a, c] }])
    expect(ungroupItem(grouped, 'g')).toEqual([b, a, c])
    const hidden = updateItem(grouped, 'g', item => ({ ...item, hidden: true }))
    expect(ungroupItem(hidden, 'g')).toEqual([b, { ...a, hidden: true }, { ...c, hidden: true }])
  })

  test('reorders selected siblings as a stable unit without crossing the stack boundary', () => {
    const stack = [a, b, c]
    const selected = new Set(['a', 'b'])
    const raised = reorderItems(stack, selected, 1)
    expect(raised).toEqual([c, a, b])
    expect(reorderItems(raised, selected, 1)).toBe(raised)
    expect(reorderItems(raised, selected, -1)).toEqual(stack)
  })

  test('finds and edits nested items without changing unrelated siblings', () => {
    const nested: Group = { kind: 'group', id: 'g', name: 'Group', hidden: false, children: [a, b] }
    const stack = [nested, c]
    expect(siblingsContaining(stack, 'a')).toBe(nested.children)
    expect(siblingsContaining(stack, 'missing')).toBeUndefined()
    expect(updateItem(stack, 'missing', item => item)).toBe(stack)
    const updated = replaceStack(stack, nested.children, items => [items[1], items[0]])
    expect(updated).toMatchObject([{ children: [b, a] }, c])
    expect(updated[1]).toBe(c)
  })

  test('copies a group recursively with new IDs and moves its children without changing hatch phase', () => {
    const group: Item = { kind: 'group', id: 'g', name: 'Group', hidden: false, children: [a, b] }
    let count = 0
    const copy = duplicateItem(group, () => `new-${++count}`) as Group
    expect(copy).toMatchObject({ id: 'new-1', name: 'Group copy', children: [
      { id: 'new-2', position: { x: 20, y: 20 } }, { id: 'new-3', position: { x: 20, y: 20 } },
    ] })
    expect((copy.children[0] as ShapeItem).hatch).toBe(a.hatch)
    expect(a.position).toEqual({ x: 0, y: 0 })
    const reset = resetHatch({ ...a.hatch, motif: 'Dot', ink: '#ffffff' })
    expect(reset).toMatchObject({ boundary, motif: 'Dot', ink: defaultProject.ink })
  })
})

test('recovers legacy custom motifs across nested shapes without duplicating their artwork', () => {
  const oldHatch = { ...a.hatch, motif: 'Custom' as const, custom: boundary }
  const legacy = parseDocument(JSON.stringify({ ...defaultProject, motif: 'Custom', custom: boundary }))
  expect(legacy.customMotifs).toHaveLength(1)
  expect(legacy.items[0]).toMatchObject({ hatch: { customId: legacy.customMotifs![0].id, custom: boundary } })
  const child = { ...a, hatch: oldHatch }
  const group: Group = { id: 'g', kind: 'group', name: 'Nested', hidden: false, children: [child] }
  const project = { ...emptyDocument, items: [group, { ...b, hatch: { ...oldHatch, motif: 'Cross' } }] }
  const migrated = parseDocument(JSON.stringify(project))
  const [preset] = migrated.customMotifs!
  expect(preset.name).toBe('Motif 1')
  expect(migrated.items).toMatchObject([
    { children: [{ hatch: { customId: preset.id, motif: 'Custom' } }] },
    { hatch: { customId: preset.id, motif: 'Cross' } },
  ])
  expect(parseDocument(JSON.stringify(migrated))).toEqual(migrated)
})

test('validates the motif collection and resolves a missing reference from the embedded artwork', () => {
  const present = { id: 'recovered-1', name: 'Motif 1', shape: boundary }
  const alternate = { ...boundary, path: 'M 0 0 H 30 L 15 20 Z' }
  const item = { ...a, hatch: { ...a.hatch, custom: alternate, customId: 'missing' } }
  const doc = { ...emptyDocument, items: [item], customMotifs: [present] }
  const recovered = parseDocument(JSON.stringify(doc))
  expect(recovered.customMotifs).toEqual([present, { id: 'recovered-2', name: 'Motif 2', shape: alternate }])
  expect(recovered.items[0]).toMatchObject({ hatch: { custom: alternate, customId: 'recovered-2' } })
  for (const invalid of [null, [present, present], [{ ...present, name: ' ' }], [{ ...present, shape: null }]]) {
    expect(() => parseDocument(JSON.stringify({ ...doc, customMotifs: invalid }))).toThrow()
  }
})
