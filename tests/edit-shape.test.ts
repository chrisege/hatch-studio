import { beforeAll, expect, test } from 'bun:test'
import PathKitInit, { type PathKit } from 'pathkit-wasm'
import { moveNode, readNodes, resizeMatrix, rotationMatrix, shapeFromNodes, writeNodes } from '../src/edit-shape'
import type { Shape } from '../src/hatch'

let kit: PathKit
beforeAll(async () => {
  const wasmBinary = await Bun.file(new URL('../node_modules/pathkit-wasm/bin/pathkit.wasm', import.meta.url)).arrayBuffer()
  kit = await PathKitInit({ wasmBinary })
})

const shape: Shape = {
  path: 'M 20 10 L 110 10 Q 130 50 110 90 C 90 110 20 90 20 10 Z M 40 50 A 10 10 0 0 1 60 50 A 10 10 0 0 1 40 50 Z',
  bounds: { x: 20, y: 10, width: 110, height: 100 },
  filled: true,
}

test('normalizes cubic, quadratic, and arc segments without duplicating closed endpoints', () => {
  const contours = readNodes(shape, kit)
  expect(contours.map(contour => contour.anchors.length)).toEqual([3, 4])
  expect(contours.every(contour => contour.closed)).toBe(true)
  const first = contours[0].anchors[0]
  expect(first.incoming).toEqual({ x: 20, y: 90 })
  const moved = moveNode(contours, { contour: 0, anchor: 0, part: 'point' }, { x: 5, y: -2 })
  expect(moved[0].anchors[0]).toMatchObject({ point: { x: 25, y: 8 }, incoming: { x: 25, y: 88 } })
  expect(moved[1]).toBe(contours[1])
  expect(writeNodes(moved)).toContain('25 88 25 8 Z M 40 50')
  expect(shapeFromNodes(shape, moved, kit).filled).toBe(true)
})

test('resizes from either diagonal and rotates around the boundary center', () => {
  const rect: Shape = { path: 'M0 0 H100 V50 H0 Z', bounds: { x: 0, y: 0, width: 100, height: 50 }, filled: true }
  const nodes = readNodes(rect, kit)
  const out = resizeMatrix(rect.bounds, 'nw', { x: -25, y: -10 }, false)
  expect(shapeFromNodes(rect, nodes, kit, out).bounds).toEqual({ x: -25, y: -10, width: 125, height: 60 })
  const rotate = rotationMatrix(rect.bounds, { x: 50, y: 0 }, { x: 80, y: 25 }, true)
  expect(shapeFromNodes(rect, nodes, kit, rotate).bounds).toEqual({ x: 25, y: -25, width: 50, height: 100 })
  expect(() => readNodes({ ...rect, path: 'invalid' }, kit)).toThrow('could not be opened')
  expect(() => shapeFromNodes(rect, [], kit)).toThrow('could not be applied')
  expect(() => shapeFromNodes(rect, nodes, kit, [1, 0, 0, 1, 1_000_000, 0])).toThrow('supported shape bounds')
})
