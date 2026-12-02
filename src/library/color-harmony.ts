/**
 * @file Derives color palettes in HSL and removes duplicate swatches after conversion to hex.
 */

import type { Color } from 'react-aria-components/ColorWheel'

export const harmonyModes = {
  single: 'Single color',
  complementary: 'Complementary',
  split: 'Split complementary',
  analogous: 'Analogous',
  triadic: 'Triadic',
  tetradic: 'Tetradic',
  square: 'Square',
  monochromatic: 'Monochromatic',
} as const

export type HarmonyMode = keyof typeof harmonyModes

const hueOffsets = {
  single: [],
  complementary: [180],
  split: [150, 210],
  analogous: [-30, 30],
  triadic: [120, 240],
  tetradic: [60, 180, 240],
  square: [90, 180, 270],
}

export function colorHex(color: Color) {
  return color.toString('hex').toLowerCase()
}

/** Returns the base color first and removes related colors that resolve to the same hex value. */
export function harmonyPalette(base: Color, mode: HarmonyMode) {
  const color = base.toFormat('hsl')
  const hue = color.getChannelValue('hue')
  const lightness = color.getChannelValue('lightness')
  const related = mode === 'monochromatic'
    ? [lightness * 0.55, lightness + (100 - lightness) * 0.45].map(value => color.withChannelValue('lightness', value))
    : hueOffsets[mode].map(offset => color.withChannelValue('hue', (hue + offset + 360) % 360))

  const swatches = new Map([[colorHex(color), color]])
  for (const swatch of related) {
    const hex = colorHex(swatch)
    if (!swatches.has(hex)) swatches.set(hex, swatch)
  }
  return [...swatches.values()]
}
