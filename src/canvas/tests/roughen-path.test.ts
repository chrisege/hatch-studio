/**
 * @file Checks subtle default roughness, deterministic offsets, fixed open endpoints, and zero amount.
 */

import { expect, test } from 'bun:test'
import { loadTestGeometry } from '@/geometry/tests/load-test-geometry'
import { readNodes } from '../edit-shape'
import { initialRoughness, roughenPath } from '../roughen-path'
import type { Shape } from '@/hatch/hatch'

const outline: Shape = { path: 'M0 0 H100 V100 H0 Z M30 30 H70 V70 H30 Z',
  bounds: { x: 0, y: 0, width: 100, height: 100 }, filled: true }

test('roughens compound paths repeatably and preserves closure and fill', async () => {
  const kit = await loadTestGeometry()
  const nodes = readNodes(outline, kit)
  const corner = roughenPath(outline, nodes, { ...initialRoughness, smooth: false }, kit)
  const smooth = roughenPath(outline, nodes, initialRoughness, kit)
  expect(corner.path).not.toBe(outline.path)
  expect(corner.path).not.toContain(' C ')
  expect(smooth.path).toContain(' C ')
  expect(smooth.filled).toBe(true)
  expect(readNodes(smooth, kit).map(contour => contour.closed)).toEqual([true, true])
  expect(roughenPath(outline, nodes, initialRoughness, kit)).toEqual(smooth)
  expect(roughenPath(outline, nodes, { ...initialRoughness, seed: 12 }, kit)).not.toEqual(smooth)
  expect(roughenPath(outline, nodes, { ...initialRoughness, detail: 32 }, kit)).not.toEqual(smooth)
})

test('starts with a slight but visible wobble on a straight path', async () => {
  const kit = await loadTestGeometry()
  const line: Shape = { path: 'M 0 20 L 100 20', bounds: { x: 0, y: 20, width: 100, height: 0 }, filled: false }
  const nodes = readNodes(line, kit)
  const preview = roughenPath(line, nodes, initialRoughness, kit)

  expect(preview.bounds.height).toBeGreaterThan(0)
  expect(preview.bounds.y).toBeGreaterThanOrEqual(19.7)
  expect(preview.bounds.y + preview.bounds.height).toBeLessThanOrEqual(20.3)
})

test('keeps open endpoints fixed and treats zero roughness as a no-op', async () => {
  const kit = await loadTestGeometry()
  const line = { ...outline, path: 'M 5 20 Q 40 90 100 40', filled: false }
  const nodes = readNodes(line, kit)
  const smooth = roughenPath(line, nodes, initialRoughness, kit)
  expect(smooth.path).toStartWith('M 5 20 ')
  expect(smooth.path).toEndWith(' 100 40')
  expect(smooth.filled).toBe(false)
  expect(roughenPath(line, nodes, { ...initialRoughness, amount: 0 }, kit)).toBe(line)
})
