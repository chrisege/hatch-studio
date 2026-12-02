/**
 * @file Checks hue offsets, monochromatic lightness, and deduplication across color harmony modes.
 */

import { expect, test } from 'bun:test'
import { parseColor } from 'react-aria-components/ColorWheel'
import { colorHex, harmonyPalette, type HarmonyMode } from '../color-harmony'

test.each([
  ['single', [350]],
  ['complementary', [350, 170]],
  ['split', [350, 140, 200]],
  ['analogous', [350, 320, 20]],
  ['triadic', [350, 110, 230]],
  ['tetradic', [350, 50, 170, 230]],
  ['square', [350, 80, 170, 260]],
] satisfies [HarmonyMode, number[]][])('rotates the %s palette around the color wheel', (mode, expected) => {
  const palette = harmonyPalette(parseColor('hsl(350, 80%, 45%)'), mode)
  expect(palette.map(color => color.getChannelValue('hue'))).toEqual(expected)
  for (const color of palette) {
    expect(color.getChannelValue('saturation')).toBe(80)
    expect(color.getChannelValue('lightness')).toBe(45)
  }
})

test('keeps the original hex and varies lightness in a monochromatic palette', () => {
  const palette = harmonyPalette(parseColor('#ABCDEF'), 'monochromatic')
  const [base, darker, lighter] = palette
  expect(colorHex(base)).toBe('#abcdef')
  expect(darker.getChannelValue('lightness')).toBeLessThan(base.getChannelValue('lightness'))
  expect(lighter.getChannelValue('lightness')).toBeGreaterThan(base.getChannelValue('lightness'))
  for (const color of [darker, lighter]) {
    expect(color.getChannelValue('hue')).toBe(base.getChannelValue('hue'))
    expect(color.getChannelValue('saturation')).toBe(base.getChannelValue('saturation'))
  }
})

test('omits duplicate swatches at zero saturation and at the lightness limits', () => {
  expect(harmonyPalette(parseColor('#bbbbbb'), 'triadic').map(colorHex)).toEqual(['#bbbbbb'])
  for (const hex of ['#000000', '#ffffff']) {
    const palette = harmonyPalette(parseColor(hex), 'monochromatic').map(colorHex)
    expect(palette[0]).toBe(hex)
    expect(palette).toHaveLength(2)
    expect(new Set(palette).size).toBe(2)
  }
})
