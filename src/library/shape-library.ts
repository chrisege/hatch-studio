/**
 * @file Defines the starter silhouettes, validates saved shapes, and fits library geometry to its
 *       destination.
 */

import type { PathKit } from 'pathkit-wasm'
import { isShape, motifBoard, round, type Bounds, type Shape } from '@/hatch/hatch'
import type { Frame } from '@/document/document'

export type LibraryShape = { id: string; name: string; shape: Shape }
export const libraryStorageKey = 'hatch-studio.shape-library.v1'

function starter(id: string, name: string, path: string, bounds: Bounds): LibraryShape {
  return { id, name, shape: { path, bounds, filled: true } }
}

export const starterShapes = [
  starter('triangle', 'Triangle', 'M120 26 L222 204 H18 Z', { x: 18, y: 26, width: 204, height: 178 }),
  starter('hexagon', 'Hexagon', 'M120 20 L207 70 V170 L120 220 L33 170 V70 Z', { x: 33, y: 20, width: 174, height: 200 }),
  starter('star', 'Star', 'M120 18 L144 86 L218 88 L159 132 L180 204 L120 161 L60 204 L81 132 L22 88 L96 86 Z',
    { x: 22, y: 18, width: 196, height: 186 }),
  starter('ring', 'Ring', 'M120 22 A98 98 0 1 1 120 218 A98 98 0 1 1 120 22 Z M120 72 A48 48 0 1 1 120 168 A48 48 0 1 1 120 72 Z',
    { x: 22, y: 22, width: 196, height: 196 }),
  starter('crescent', 'Crescent', 'M168 34 A96 96 0 1 0 168 206 A90 90 0 0 1 168 34 Z',
    { x: 29.34, y: 24, width: 138.66, height: 192 }),
  starter('wave', 'Wave', 'M21 106 C72 46 128 147 219 80 L219 146 C126 222 71 115 21 178 Z',
    { x: 21, y: 80, width: 198, height: 98 }),
  starter('leaf', 'Leaf', 'M27 192 C29 85 89 32 213 37 C201 150 143 212 27 192 Z',
    { x: 27, y: 36.68, width: 186, height: 159.04 }),
  starter('petal', 'Petal', 'M120 19 C157 44 208 95 208 147 C208 195 173 219 120 219 C67 219 32 195 32 147 C32 95 83 44 120 19 Z',
    { x: 32, y: 19, width: 176, height: 200 }),
  starter('pebble', 'Pebble', 'M204 64 C240 123 189 205 121 206 C68 207 18 174 19 124 C20 82 49 43 100 35 C146 27 180 26 204 64 Z',
    { x: 18.99, y: 30.52, width: 196.9, height: 175.51 }),
]

/** Filters invalid entries and reserved starter IDs. Malformed JSON throws to the caller. */
export function readLibrary(source: string | null): LibraryShape[] {
  if (!source) return []
  const data: unknown = JSON.parse(source)
  if (!Array.isArray(data)) return []
  const ids = new Set(starterShapes.map(shape => shape.id))
  return data.filter((entry): entry is LibraryShape => {
    if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || !entry.id || ids.has(entry.id)
      || typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 65) return false
    if (!isShape(entry.shape, motifBoard.width, motifBoard.height)) return false
    const { x, y, width, height } = entry.shape.bounds
    if (x < 0 || y < 0 || x + width > motifBoard.width || y + height > motifBoard.height) return false
    ids.add(entry.id)
    return true
  })
}

/**
 * Fits arbitrary library geometry to the destination frame while preserving aspect ratio and
 * paint.
 */
export function fitShape(shape: Shape, frame: Frame, kit: PathKit): Shape {
  const path = kit.FromSVGString(shape.path)
  if (!path) throw new Error('This path could not be added to the library.')
  try {
    const { fLeft, fTop, fRight, fBottom } = path.computeTightBounds()
    const width = fRight - fLeft
    const height = fBottom - fTop
    const scale = Math.min(frame.width * 0.84 / Math.max(width, 0.1), frame.height * 0.84 / Math.max(height, 0.1))
    if (!Number.isFinite(scale) || (!width && !height)) throw new Error('Draw a shape with at least two distinct points.')
    const x = (frame.width - width * scale) / 2
    const y = (frame.height - height * scale) / 2
    path.transform(scale, 0, x - fLeft * scale, 0, scale, y - fTop * scale, 0, 0, 1)
    return { ...shape, path: path.toSVGString(), bounds: {
      x: round(x), y: round(y), width: Math.max(0.1, round(width * scale)), height: Math.max(0.1, round(height * scale)),
    } }
  } finally {
    path.delete()
  }
}

/** Returns a translation that centers the shape bounds in the destination frame. */
export function libraryPosition({ bounds }: Shape, frame: Frame) {
  return {
    x: round((frame.width - bounds.width) / 2 - bounds.x) || 0,
    y: round((frame.height - bounds.height) / 2 - bounds.y) || 0,
  }
}
