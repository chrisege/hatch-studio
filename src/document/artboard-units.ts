/**
 * @file Converts physical artboard measurements to CSS pixels and formats dimensions for the
 *       inspector and SVG export.
 */

export const artboardUnits = { px: 'Pixels', in: 'Inches', mm: 'Millimeters' } as const
export type ArtboardUnit = keyof typeof artboardUnits

const pixelsPerUnit: Record<ArtboardUnit, number> = { px: 1, in: 96, mm: 96 / 25.4 }

export function isArtboardUnit(value: unknown): value is ArtboardUnit {
  return typeof value === 'string' && Object.hasOwn(artboardUnits, value)
}

/**
 * Converts a user-entered dimension to the document’s CSS-pixel coordinate space at 96 pixels
 * per inch.
 *
 * @param value - A dimension in the selected unit.
 * @param unit - The input unit.
 * @returns The equivalent dimension in CSS pixels.
 */
export function toArtboardPixels(value: number, unit: ArtboardUnit) {
  return value * pixelsPerUnit[unit]
}

/**
 * Rounds the converted value for display and SVG dimensions without changing the stored pixel
 * dimensions.
 *
 * @param pixels - The stored dimension in CSS pixels.
 * @param unit - The output unit.
 * @returns The converted dimension rounded to six decimal places.
 */
export function displayArtboardDimension(pixels: number, unit: ArtboardUnit) {
  return Number((pixels / pixelsPerUnit[unit]).toFixed(6))
}
