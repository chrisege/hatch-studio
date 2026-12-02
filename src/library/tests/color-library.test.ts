/**
 * @file Checks hex normalization and recovery from malformed or duplicate saved colors.
 */

import { expect, test } from 'bun:test'
import { normalizeHex, readColors } from '../color-library'

test('normalizes six-digit hex entries and rejects malformed color values', () => {
  expect(normalizeHex(' A0B1cD ')).toBe('#a0b1cd')
  expect(normalizeHex('#000000')).toBe('#000000')
  for (const invalid of ['#fff', '#12345678', 'rgb(0,0,0)', '##123456', '        ']) {
    expect(normalizeHex(invalid)).toBeNull()
  }
})

test('ignores malformed and duplicate entries while retaining named swatches in order', () => {
  expect(readColors(null)).toEqual([])
  expect(readColors('{broken')).toEqual([])
  expect(readColors('{"name":"Blue"}')).toEqual([])
  expect(readColors(JSON.stringify([
    null, 4, { name: '   ', hex: '#ffffff' }, { name: 'x'.repeat(41), hex: '#ffffff' },
    { name: 'Invalid', hex: 'blue' }, { name: ' First ', hex: '#AA1234' }, { name: 'Duplicate', hex: 'aa1234' },
    { name: 'Second', hex: '#00aabb' },
  ]))).toEqual([{ name: 'First', hex: '#aa1234' }, { name: 'Second', hex: '#00aabb' }])
})
