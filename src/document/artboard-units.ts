export const artboardUnits = { px: 'Pixels', in: 'Inches', mm: 'Millimeters' } as const
export type ArtboardUnit = keyof typeof artboardUnits

const pixelsPerUnit: Record<ArtboardUnit, number> = { px: 1, in: 96, mm: 96 / 25.4 }

export function isArtboardUnit(value: unknown): value is ArtboardUnit {
  return typeof value === 'string' && Object.hasOwn(artboardUnits, value)
}

export function toArtboardPixels(value: number, unit: ArtboardUnit) {
  return value * pixelsPerUnit[unit]
}

export function displayArtboardDimension(pixels: number, unit: ArtboardUnit) {
  return Number((pixels / pixelsPerUnit[unit]).toFixed(6))
}
