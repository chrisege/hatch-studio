/**
 * @file Checks paint validation and how paint modes turn into SVG fill and stroke output.
 */

import { expect, test } from 'bun:test'
import { defaultProject, generateHatch, isShape, motifColors, motifs, shapePaint } from '../hatch'
import { isPathPaint, motifPaintModes, samePathPaint, shapePaintModes, type PathPaint } from '../paint'

test('validates standalone paint and refuses nested hatch paint on motifs', () => {
  const fill = { mode: 'hatch', color: '#aabbcc' } as const
  expect(isPathPaint({ fill }, shapePaintModes)).toBe(true)
  expect(isPathPaint({ fill }, motifPaintModes)).toBe(false)
  expect(isShape({ ...motifs.Dot, paint: { fill } }, 900, 620)).toBe(false)
  expect(isPathPaint(null, shapePaintModes)).toBe(false)
  expect(isPathPaint({ stroke: { mode: 'solid', color: '#abcdef', width: Infinity } }, shapePaintModes)).toBe(false)
  expect(isPathPaint({ fill: { mode: 'solid', color: 'url(#mask)' } }, shapePaintModes)).toBe(false)
  expect(isPathPaint({ stroke: { mode: 'solid', color: '#abcdef', width: 8, cap: 'square' } }, motifPaintModes)).toBe(true)
  expect(isPathPaint({ stroke: { mode: 'solid', color: '#abcdef', width: 8, cap: 'invalid' } }, shapePaintModes)).toBe(false)
})

test('keeps legacy appearance and distinguishes motifs with different paint', () => {
  expect(shapePaint(defaultProject)).toMatchObject({ fill: defaultProject.paper, hatchFill: true, hatchStroke: false })
  expect(shapePaint({ ...defaultProject, keepFill: false, enabled: false }).fill).toBeUndefined()
  const paint: PathPaint = { stroke: { mode: 'solid', color: '#abcdef', width: 16 } }
  expect(samePathPaint(paint, { ...paint })).toBe(true)
  expect(samePathPaint(paint, { stroke: { ...paint.stroke!, cap: 'square' } })).toBe(false)
  expect(samePathPaint(paint, { stroke: { ...paint.stroke!, cap: 'round' } })).toBe(true)
  expect(samePathPaint(paint, { stroke: { ...paint.stroke!, width: 17 } })).toBe(false)
  expect(motifColors(motifs.Dash, '#abcdef')).toEqual({ fill: 'none', stroke: '#abcdef' })
})

test('bounds the repeat grid when a wide custom stroke is combined with hatch variation', () => {
  const custom = { ...motifs.Dash, bounds: { x: 0, y: 0, width: 1, height: 1 },
    paint: { stroke: { mode: 'solid', color: '#abcdef', width: 128 } } } as const
  const copies = generateHatch({ ...defaultProject, density: 100, motif: 'Custom', custom,
    scale: { base: 1000, amount: 200, mode: 'Random' }, thickness: 0.25,
    strokeVariation: { amount: 6, mode: 'Random' } }, 128)
  expect(copies.length).toBeGreaterThan(0)
  expect(copies.length).toBeLessThan(12_000)
  expect(new Set(copies.map(copy => copy.strokeWidth)).size).toBeGreaterThan(1)
})
