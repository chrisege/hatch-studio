/**
 * @file Defines the document format, validates and migrates saved projects, and owns immutable
 *       layer changes and SVG export.
 */

import {
  artboard, clamp, defaultProject, isHatch, isHatchSettings, isProjectName, isShape, parseProject, round, svgDocument, svgHatch,
  type Hatch, type HatchChannel, type HatchSettings, type Point, type Project, type Shape,
} from '@/hatch/hatch'
import { isHexColor, isPathPaint, samePathPaint, shapePaintModes, type PathPaint } from '@/hatch/paint'
import { displayArtboardDimension, isArtboardUnit, type ArtboardUnit } from './artboard-units'

export const defaultArtboardColor = '#ffffff'
/**
 * Stores artboard width and height in CSS pixels. The optional unit controls display and export
 * sizing.
 */
export type Frame = { width: number; height: number; unit?: ArtboardUnit; color?: string }
type ItemBase = { id: string; name: string; hidden: boolean }
/** Stores a boundary in shape-local coordinates and a translation shared by both paint channels. */
export type ShapeItem = ItemBase & { kind: 'shape'; position: Point; hatch: Hatch; strokeHatch?: HatchSettings; paint?: PathPaint }
/** Stores a sibling stack in back-to-front order. Positions are held by descendant shapes. */
export type Group = ItemBase & { kind: 'group'; children: Item[] }
export type Item = ShapeItem | Group
export type NamedMotif = { id: string; name: string; shape: Shape }
/**
 * Represents the editable version-2 project, including the frame, back-to-front layers, and
 * shared motifs.
 */
export type StudioDocument = { version: 2; name?: string; frame: Frame; items: Item[]; customMotifs?: NamedMotif[] }

function fromLegacy(project: Project): StudioDocument {
  const { version: _version, name, ...hatch } = project
  return {
    version: 2, name, frame: artboard,
    items: [{ id: 'sample', kind: 'shape', name: 'Shape 1', position: { x: 0, y: 0 }, hatch, hidden: false }],
  }
}

export const sampleDocument = fromLegacy(defaultProject)
const sampleHatch = (sampleDocument.items[0] as ShapeItem).hatch
export const emptyDocument: StudioDocument = { version: 2, frame: artboard, items: [] }

export const maxArtboardSize = 4096
export const aspectRatios = ['1:1', '4:3', '3:2', '16:9', '9:16'] as const

/**
 * Bounds a pixel dimension and rounds whole-pixel edits while preserving physical-unit
 * precision.
 */
export function artboardDimension(value: number, unit: ArtboardUnit = 'px') {
  return clamp(unit === 'px' ? Math.round(value) : value, 1, maxArtboardSize)
}

/** Changes dimensions within the artboard size limit and retains the frame’s other settings. */
export function withAspectRatio(frame: Frame, ratio: typeof aspectRatios[number]): Frame {
  const [across, down] = ratio.split(':').map(Number)
  const limit = maxArtboardSize * across / down
  const unit = frame.unit ?? 'px'
  const width = Math.min(frame.width, unit === 'px' ? Math.floor(limit) : limit)
  return { ...frame, width, height: artboardDimension(width * down / across, unit) }
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function validDimension(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= maxArtboardSize
}

function validPoint(value: unknown): value is Point {
  return object(value) && typeof value.x === 'number' && Number.isFinite(value.x)
    && typeof value.y === 'number' && Number.isFinite(value.y)
}

/** Finds the first unused numbered motif name in the collection. */
export function nextMotifName(motifs: NamedMotif[]) {
  const used = new Set(motifs.map(motif => motif.name))
  let index = 1
  while (used.has(`Motif ${index}`)) index++
  return `Motif ${index}`
}

/** Compares path data, bounds, the fill flag, and paint for motif reuse. */
export function sameMotifShape(a: Shape, b: Shape) {
  return a.path === b.path && a.filled === b.filled && samePathPaint(a.paint, b.paint)
    && a.bounds.x === b.bounds.x && a.bounds.y === b.bounds.y
    && a.bounds.width === b.bounds.width && a.bounds.height === b.bounds.height
}

/**
 * Resolves one hatch channel against the shared boundary, falling back to fill settings for old
 * stroke hatches.
 */
export function hatchFor(item: ShapeItem, channel: HatchChannel): Hatch {
  return channel === 'stroke' && item.strokeHatch
    ? { ...item.strokeHatch, boundary: item.hatch.boundary } : item.hatch
}

/** Removes the shared boundary before a hatch is stored as stroke-only settings. */
export function withoutBoundary({ boundary: _boundary, ...settings }: Hatch): HatchSettings {
  return settings
}

/**
 * Updates one channel and snapshots inherited stroke settings before a fill edit can change
 * them.
 */
export function withHatch(item: ShapeItem, channel: HatchChannel, hatch: Hatch): ShapeItem {
  if (channel === 'stroke') return { ...item, strokeHatch: withoutBoundary(hatch) }
  if (!item.strokeHatch && item.paint?.stroke?.mode === 'hatch') {
    return { ...item, hatch, strokeHatch: withoutBoundary(item.hatch) }
  }
  return { ...item, hatch }
}

/** Repairs missing custom motif references from geometry embedded in shape hatches. */
function recoverMotifs(document: StudioDocument): StudioDocument {
  const customMotifs = [...(document.customMotifs ?? [])]
  const knownIds = new Set(customMotifs.map(motif => motif.id))
  let sequence = 0

  function recoverHatch<T extends HatchSettings>(hatch: T): T {
    const { custom, customId } = hatch
    if (!custom || (customId && knownIds.has(customId))) return hatch
    let motif = customMotifs.find(entry => sameMotifShape(entry.shape, custom))
    if (!motif) {
      let id: string
      do { id = `recovered-${++sequence}` } while (knownIds.has(id))
      motif = { id, name: nextMotifName(customMotifs), shape: custom }
      customMotifs.push(motif)
      knownIds.add(id)
    }
    return { ...hatch, customId: motif.id }
  }

  function recover(items: Item[]): Item[] {
    const next = items.map(item => {
      if (item.kind === 'group') {
        const children = recover(item.children)
        return children === item.children ? item : { ...item, children }
      }
      const hatch = recoverHatch(item.hatch)
      const strokeHatch = item.strokeHatch && recoverHatch(item.strokeHatch)
      if (hatch === item.hatch && strokeHatch === item.strokeHatch) return item
      return { ...item, hatch, ...(strokeHatch && { strokeHatch }) }
    })
    return next.some((item, index) => item !== items[index]) ? next : items
  }

  const items = recover(document.items)
  return items === document.items ? document : { ...document, items, customMotifs }
}

/**
 * Validates untrusted project data, migrates version-1 files, and recovers embedded custom
 * motifs before editing.
 *
 * @param source - JSON text from a Hatch Studio project file.
 * @returns The validated version-2 document with any recovered motifs.
 * @throws {SyntaxError} If the input is malformed JSON.
 * @throws {Error} If the project schema or version is unsupported.
 */
export function parseDocument(source: string): StudioDocument {
  const data: unknown = JSON.parse(source)
  if (object(data) && data.version === 1) return recoverMotifs(fromLegacy(parseProject(source)))
  const ids = new Set<string>()

  function validItem(value: unknown): value is Item {
    if (!object(value) || typeof value.id !== 'string' || !value.id || ids.has(value.id)
      || typeof value.name !== 'string' || !value.name.trim() || typeof value.hidden !== 'boolean') return false
    ids.add(value.id)
    return value.kind === 'group' ? Array.isArray(value.children) && value.children.every(validItem)
      : value.kind === 'shape' && validPoint(value.position) && isHatch(value.hatch)
        && (value.strokeHatch === undefined || isHatchSettings(value.strokeHatch)) && isPathPaint(value.paint, shapePaintModes)
  }

  function validMotifs(value: unknown) {
    if (value === undefined) return true
    if (!Array.isArray(value)) return false
    const ids = new Set<string>()
    return value.every(entry => {
      if (!object(entry) || typeof entry.id !== 'string' || !entry.id || ids.has(entry.id)
        || typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 65
        || !isShape(entry.shape, artboard.width, artboard.height)) return false
      ids.add(entry.id)
      return true
    })
  }

  if (!object(data) || data.version !== 2 || !isProjectName(data.name) || !validMotifs(data.customMotifs)
    || !object(data.frame) || !validDimension(data.frame.width) || !validDimension(data.frame.height)
    || (data.frame.unit !== undefined && !isArtboardUnit(data.frame.unit))
    || (data.frame.color !== undefined && !isHexColor(data.frame.color))
    || !Array.isArray(data.items) || !data.items.every(validItem)) {
    throw new Error('Choose a valid Hatch Studio project file.')
  }
  return recoverMotifs(data as StudioDocument)
}

/**
 * Returns the actual sibling array containing a layer so stack edits can preserve unrelated
 * branches.
 */
export function siblingsContaining(items: Item[], id: string): Item[] | undefined {
  if (items.some(item => item.id === id)) return items
  for (const item of items) {
    if (item.kind === 'group') {
      const siblings = siblingsContaining(item.children, id)
      if (siblings) return siblings
    }
  }
}

/** Checks visibility through the full ancestry of the requested item. */
export function itemIsVisible(items: Item[], id: string): boolean {
  return items.some(item => !item.hidden && (item.id === id || (item.kind === 'group' && itemIsVisible(item.children, id))))
}

/** Immutably changes a layer by ID and retains untouched stack references. */
export function updateItem(items: Item[], id: string, change: (item: Item) => Item): Item[] {
  const siblings = siblingsContaining(items, id)
  return siblings ? replaceStack(items, siblings, stack => stack.map(item => item.id === id ? change(item) : item)) : items
}

/** Replaces a sibling stack by reference, rebuilding only ancestor groups affected by the edit. */
export function replaceStack(items: Item[], stack: Item[], change: (stack: Item[]) => Item[]): Item[] {
  if (items === stack) return change(stack)
  const next = items.map(item => {
    if (item.kind === 'shape') return item
    const children = replaceStack(item.children, stack, change)
    return children === item.children ? item : { ...item, children }
  })
  return next.some((item, index) => item !== items[index]) ? next : items
}

/** Creates a layer at the origin with the sample hatch settings and the supplied boundary. */
export function createShape(id: string, name: string, boundary: Shape): ShapeItem {
  return { id, name, kind: 'shape', hidden: false, position: { x: 0, y: 0 }, hatch: { ...sampleHatch, boundary } }
}

/** Restores sample parameters while keeping the current shape boundary, motif, and enabled flag. */
export function resetHatch(hatch: Hatch): Hatch {
  const settings = { ...sampleHatch, boundary: hatch.boundary, motif: hatch.motif, custom: hatch.custom, ...(hatch.customId && { customId: hatch.customId }) }
  return hatch.enabled === undefined ? settings : { ...settings, enabled: hatch.enabled }
}

/** Moves a shape or every descendant shape in a group using the same artboard-space delta. */
export function translateItem(item: Item, dx: number, dy: number): Item {
  if (item.kind === 'group') {
    return { ...item, children: item.children.map(child => translateItem(child, dx, dy)) }
  }
  return { ...item, position: { x: round(item.position.x + dx), y: round(item.position.y + dy) } }
}

/** Copies the layer tree with fresh IDs and offsets the result from the original. */
export function duplicateItem(item: Item, nextId: () => string): Item {
  function copy(source: Item): Item {
    const id = nextId()
    return source.kind === 'group' ? { ...source, id, children: source.children.map(copy) } : { ...source, id }
  }
  return translateItem({ ...copy(item), name: `${item.name} copy` }, 20, 20)
}

/** Places selected siblings in a new group at the frontmost selected position. */
export function groupItems(stack: Item[], selected: Set<string>, id: string): Item[] {
  const children = stack.filter(item => selected.has(item.id))
  if (children.length < 2) return stack
  const top = children[children.length - 1]
  const group: Group = { id, name: 'Group', kind: 'group', hidden: false, children }
  return stack.flatMap(item => item === top ? [group] : selected.has(item.id) ? [] : [item])
}

/** Replaces a group with its children and preserves inherited hidden state. */
export function ungroupItem(stack: Item[], id: string): Item[] {
  return stack.flatMap(item => item.id === id && item.kind === 'group'
    ? item.children.map(child => item.hidden ? { ...child, hidden: true } : child)
    : [item])
}

/** Moves selected siblings one step without reversing their relative order. */
export function reorderItems(stack: Item[], selected: Set<string>, direction: -1 | 1): Item[] {
  const next = [...stack]
  let changed = false
  for (let index = direction === 1 ? next.length - 2 : 1; index >= 0 && index < next.length; index -= direction) {
    if (selected.has(next[index].id) && !selected.has(next[index + direction].id)) {
      const item = next[index]
      next[index] = next[index + direction]
      next[index + direction] = item
      changed = true
    }
  }
  return changed ? next : stack
}

/**
 * Renders visible layers in stacking order and includes the frame background and selected
 * physical dimensions.
 */
export function exportDocument(document: StudioDocument) {
  let index = 0
  function renderItems(items: Item[]): string {
    return items.filter(item => !item.hidden).map(item => {
      if (item.kind === 'group') return `<g>\n${renderItems(item.children)}\n</g>`
      const key = index++
      return `<g transform="translate(${item.position.x} ${item.position.y})">
  ${svgHatch(item.hatch, `motif-${key}`, `boundary-${key}`, item.paint, item.strokeHatch)}
</g>`
    }).join('\n')
  }

  const { frame } = document
  const unit = frame.unit ?? 'px'
  const size = unit === 'px' ? undefined : {
    width: `${displayArtboardDimension(frame.width, unit)}${unit}`,
    height: `${displayArtboardDimension(frame.height, unit)}${unit}`,
  }
  const background = `<rect width="${frame.width}" height="${frame.height}" fill="${frame.color ?? defaultArtboardColor}"/>`
  return svgDocument(frame, `${background}\n${renderItems(document.items)}`, size)
}
