/**
 * @file Defines the hatch format, seeded repeat generation, paint resolution, and shared SVG
 *       rendering contracts.
 */

import { densityGrid } from './density-grid'
import { isHexColor, isPathPaint, motifPaintModes, type MotifPaintMode, type PathPaint } from './paint'

export const artboard = { width: 900, height: 620 }
export const motifBoard = { width: 240, height: 240 }

export type Point = { x: number; y: number }
export type Bounds = Point & { width: number; height: number }
/** Stores an SVG path with geometry bounds, fill intent, and optional motif paint. */
export type Shape = { path: string; bounds: Bounds; filled: boolean; paint?: PathPaint<MotifPaintMode> }
export const repeatLayouts = ['Staggered', 'Grid'] as const
export const densityPlacements = ['Regular', 'Scattered'] as const
export type RepeatLayout = typeof repeatLayouts[number]
export type DensityPlacement = typeof densityPlacements[number]
export type Mode = 'Constant' | 'Linear' | 'Reflect' | 'Symmetric' | 'Random'
export type VariationAmount = { mode: Mode; amount: number; randomSeed?: number }
export const maxRandomSeed = 255
export type Variation = VariationAmount & { base: number }
export const variationLimits = {
  distribution: { min: 0, max: 100, maxAmount: 100 },
  scale: { min: 10, max: 1000, maxAmount: 200 },
  rotation: { min: -180, max: 180, maxAmount: 180 },
  stroke: { min: 0.25, max: 6, maxAmount: 6 },
}
export type Preset = 'Ripple' | 'Dash' | 'Cross' | 'Dot' | 'Custom'
export type Hatch = {
  enabled?: boolean
  motif: Preset
  custom: Shape | null
  customId?: string
  boundary: Shape
  density: number
  repeatLayout?: RepeatLayout
  gridDirection?: number
  densityPlacement?: DensityPlacement
  dispersion: number
  densityVariation?: VariationAmount
  dispersionVariation?: VariationAmount
  distributionDirection?: number
  scale: Variation
  rotation: Variation
  direction: number
  thickness: number
  strokeVariation?: VariationAmount
  ink: string
  paper: string
  keepFill: boolean
  seed: number
}

/**
 * Stores placement and appearance independently of the shape boundary shared by its paint
 * channels.
 */
export type HatchSettings = Omit<Hatch, 'boundary'>
export type HatchChannel = 'fill' | 'stroke'

export type Project = Hatch & { version: 1; name?: string }

const motifBounds = { x: 32, y: 32, width: 176, height: 176 }
export const motifs: Record<Exclude<Preset, 'Custom'>, Shape> = {
  Ripple: {
    path: 'M 39 98 Q 82 44 126 91 T 201 77 M 39 128 Q 82 74 126 121 T 201 107 M 39 158 Q 82 104 126 151 T 201 137 M 39 188 Q 82 134 126 181 T 201 167',
    bounds: motifBounds,
    filled: false,
  },
  Dash: { path: 'M 61 164 L 179 76', bounds: motifBounds, filled: false },
  Cross: { path: 'M 120 45 L 120 195 M 45 120 L 195 120', bounds: motifBounds, filled: false },
  Dot: { path: 'M 120 68 A 52 52 0 1 1 120 172 A 52 52 0 1 1 120 68 Z', bounds: motifBounds, filled: true },
}

const boundary: Shape = {
  path: 'M 128 336 C 109 236 180 179 296 190 C 380 198 414 187 465 136 C 530 69 615 63 685 109 C 765 161 794 247 770 329 C 752 391 706 423 651 416 C 586 408 580 342 535 348 C 488 354 480 409 424 463 C 365 518 274 545 206 507 C 145 473 130 419 128 336 Z M 230 342 C 233 385 270 411 314 386 C 350 366 375 312 346 293 C 310 269 226 294 230 342 Z M 600 210 C 568 212 546 239 565 261 C 583 282 624 280 644 253 C 657 232 634 209 600 210 Z',
  bounds: { x: 109, y: 63, width: 685, height: 482 },
  filled: true,
}

export const defaultProject: Project = {
  version: 1, motif: 'Ripple', custom: null, boundary, density: 83, dispersion: 10,
  scale: { mode: 'Linear', base: 106, amount: 42 },
  rotation: { mode: 'Linear', base: -22, amount: 145 },
  direction: 24, thickness: 1.25, ink: '#432ab0', paper: '#e2dafa', keepFill: true, seed: 1042,
}

export const modes: Mode[] = ['Constant', 'Linear', 'Reflect', 'Symmetric', 'Random']

/**
 * Resolves a preset or embedded custom motif and uses a built-in fallback when custom geometry
 * is missing.
 */
export function getMotif(project: HatchSettings): Shape {
  return project.motif === 'Custom' ? project.custom ?? motifs.Ripple : motifs[project.motif]
}

export const round = (value: number) => Number(value.toFixed(2))
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/**
 * Produces repeatable signed noise from the seed, cell coordinates, and independent parameter
 * channel.
 */
function noise(seed: number, col: number, row: number, channel: number) {
  let hash = seed ^ Math.imul(col, 0x1f123bb5) ^ Math.imul(row, 0x5f356495) ^ Math.imul(channel, 0x6c8e9cf5)
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b)
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b)
  return ((hash ^ (hash >>> 16)) >>> 0) / 0x100000000 * 2 - 1
}

function variationSeed(seed: number, variation: VariationAmount) {
  return seed ^ Math.imul(variation.randomSeed ?? 0, 0x9e3779b9)
}

/**
 * Evaluates a variation profile around its base value using the normalized position or seeded
 * sample.
 */
function valueAt(variation: Variation, position: number, random: number) {
  const weight = {
    Constant: 0,
    Linear: position,
    Reflect: Math.abs(position) * 2 - 1,
    Symmetric: Math.cos(position * Math.PI * 2),
    Random: random,
  }[variation.mode]
  return variation.base + variation.amount * weight
}

/** Converts repeat stroke weight into the motif’s coordinate space before the motif transform. */
export function motifStrokeWidth(motif: Shape, thickness: number) {
  return thickness * Math.max(motif.bounds.width, motif.bounds.height) / 36
}

/** Resolves explicit motif paint or inherits the hatch ink for the legacy motif style. */
export function motifColors(motif: Shape, ink: string) {
  const { fill, stroke } = motif.paint ?? {}
  return {
    fill: fill ? (fill.mode === 'solid' ? fill.color : 'none') : motif.filled ? ink : 'none',
    stroke: stroke ? (stroke.mode === 'solid' ? stroke.color : 'none') : ink,
  }
}

/** Resolves both paint channels and calculates the padding width needed by a hatched stroke. */
export function shapePaint(hatch: Hatch, paint?: PathPaint, strokeHatch?: HatchSettings) {
  const { fill, stroke } = paint ?? {}
  const useHatch = hatch.enabled !== false
  const width = stroke?.width ?? 2
  const cap = stroke?.cap ?? 'round'
  const hatchFill = !fill || fill.mode === 'hatch'
  return {
    fill: fill?.mode === 'solid' ? fill.color : hatchFill && hatch.keepFill ? hatch.paper : undefined,
    stroke: stroke?.mode === 'solid' ? stroke.color : undefined,
    width, cap,
    outlineWidth: cap === 'square' ? width * Math.SQRT2 : width,
    hatchFill: hatchFill && useHatch,
    hatchStroke: stroke?.mode === 'hatch' && (strokeHatch ?? hatch).enabled !== false,
  }
}

/** Expands a shape’s bounds to enclose the configured outline and its antialiased fringe. */
export function outlineBounds(bounds: Bounds, width: number): Bounds {
  const half = width / 2 + 1
  return { x: bounds.x - half, y: bounds.y - half, width: bounds.width + half * 2, height: bounds.height + half * 2 }
}

function activeVariation(setting: VariationAmount | undefined, base: number): Variation | null {
  return setting && setting.mode !== 'Constant' && setting.amount > 0 ? { ...setting, base } : null
}

function positionAlong(bounds: Bounds, direction: number) {
  const angle = direction * Math.PI / 180
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  const cx = bounds.x + bounds.width / 2
  const cy = bounds.y + bounds.height / 2
  const extent = (Math.abs(dx) * bounds.width + Math.abs(dy) * bounds.height) / 2 || 1
  return (x: number, y: number) => clamp(((x - cx) * dx + (y - cy) * dy) / extent, -1, 1)
}

/** Uses an explicit placement scheme when saved, or the default for the stored layout. */
export function getDensityPlacement(project: HatchSettings): DensityPlacement {
  return project.densityPlacement ?? (project.repeatLayout === 'Grid' ? 'Regular' : 'Scattered')
}

/**
 * Produces deterministic SVG transforms and optional stroke widths. Layout and transform
 * parameters sample independent noise channels.
 *
 * @param project - The hatch settings and boundary.
 * @param outlineWidth - The outline width in drawing units, used to extend repeat coverage.
 * @returns Repeat transforms with stroke-width overrides when stroke variation applies.
 */
export function generateHatch(project: Hatch, outlineWidth = 0) {
  const { boundary: { bounds }, density, dispersion, direction, seed, rotation, scale } = project
  const motif = getMotif(project)
  const motifStroke = motif.paint?.stroke
  const motifWidth = motifStroke?.mode === 'solid' ? motifStroke.width : undefined
  const variation = motifStroke?.mode === 'transparent' ? null : activeVariation(project.strokeVariation, project.thickness)
  const densityVariation = activeVariation(project.densityVariation, density)
  const dispersionVariation = activeVariation(project.dispersionVariation, dispersion)
  const densitySeed = densityVariation ? variationSeed(seed, densityVariation) : seed
  const dispersionSeed = dispersionVariation ? variationSeed(seed, dispersionVariation) : seed
  const maxScale = Math.max(0.1, (scale.base + Math.abs(scale.amount)) / 100)
  const extraMotifRadius = motifWidth === undefined ? 0
    : motifWidth * 18 / Math.max(motif.bounds.width, motif.bounds.height, 1) * maxScale
      * (1 + (variation?.amount ?? 0) / project.thickness) * (motifStroke?.cap === 'square' ? Math.SQRT2 : 1)
  const extraPadding = outlineWidth / 2 + extraMotifRadius
  const spanX = bounds.width + 2 * extraPadding
  const spanY = bounds.height + 2 * extraPadding
  const area = (spanX + 320) * (spanY + 320)
  // Preserve ordinary spacing while bounding the work for oversized paths and paint.
  const minimumSpacing = Math.max(Math.sqrt(area / 9000), Math.max(spanX, spanY) / 1400)
  const spacingFor = (value: number) => Math.max(103 - clamp(value, 0, 100) * 0.91, minimumSpacing)
  const spacing = spacingFor(density + (densityVariation?.amount ?? 0))
  const grid = project.repeatLayout === 'Grid'
  const distributionDirection = project.distributionDirection ?? 0
  const gridDirection = project.gridDirection ?? 0
  const rotatedGrid = grid && (project.densityVariation?.mode ?? 'Constant') === 'Constant' && gridDirection % 360 !== 0
  const regularDensity = getDensityPlacement(project) === 'Regular' ? densityVariation : null
  const rowSpacing = grid ? spacing : spacing * 0.86
  const transformPosition = positionAlong(bounds, direction)
  const distributionPosition = densityVariation || dispersionVariation ? positionAlong(bounds, distributionDirection) : null
  const rotationSeed = variationSeed(seed, rotation)
  const scaleSeed = variationSeed(seed, scale)
  const strokeSeed = variation ? variationSeed(seed, variation) : seed
  const strokeFactor = variation ? (motifWidth === undefined ? motifStrokeWidth(motif, 1) : motifWidth / project.thickness) : 0
  const radius = 36 * maxScale + project.thickness + (variation?.amount ?? 0)
  const maxDispersion = Math.min(100, dispersion + (dispersionVariation?.amount ?? 0))
  const maximumSpacing = regularDensity ? spacingFor(density - regularDensity.amount) : spacing
  const padding = radius + maximumSpacing * maxDispersion / 200 + extraPadding
  const copies: { id: string; strokeWidth: number | undefined; transform: string }[] = []
  function addCopy(col: number, row: number, baseX: number, baseY: number, spacing: number, rowSpacing: number, cellPosition: number, stagger = 0) {
    const localDispersion = dispersionVariation
      ? clamp(valueAt(dispersionVariation, cellPosition, noise(dispersionSeed, col, row, 7)), 0, 100) : dispersion
    const x = baseX + (stagger + noise(seed, col, row, 1) * localDispersion / 200) * spacing
    const y = baseY + noise(seed, col, row, 2) * rowSpacing * localDispersion / 200
    const position = transformPosition(x, y)
    const degrees = valueAt(rotation, position, noise(rotationSeed, col, row, 3))
    const size = Math.max(0.1, valueAt(scale, position, noise(scaleSeed, col, row, 4)) / 100)
    const strokeWidth = variation
      ? round(strokeFactor * Math.max(variationLimits.stroke.min, valueAt(variation, position, noise(strokeSeed, col, row, 5))))
      : undefined
    copies.push({
      id: `${col},${row}`,
      strokeWidth,
      transform: `translate(${round(x)} ${round(y)}) rotate(${round(degrees)}) scale(${Number(size.toFixed(4))})`,
    })
  }

  if (regularDensity || rotatedGrid) {
    const cells = densityGrid(bounds, padding, rotatedGrid ? gridDirection : distributionDirection, !grid,
      regularDensity ? (col, position) => spacingFor(valueAt(regularDensity, position, noise(densitySeed, col, 0, 6))) : spacing)
    const ordered = rotatedGrid ? [...cells].sort((a, b) => a.row - b.row || a.col - b.col) : cells
    for (const cell of ordered) {
      addCopy(cell.col, cell.row, cell.x, cell.y, cell.spacing, cell.rowSpacing, distributionPosition?.(cell.x, cell.y) ?? 0)
    }
    return copies
  }

  const firstRow = Math.floor((bounds.y - padding) / rowSpacing)
  const lastRow = Math.ceil((bounds.y + bounds.height + padding) / rowSpacing)
  const firstCol = Math.floor((bounds.x - padding) / spacing)
  const lastCol = Math.ceil((bounds.x + bounds.width + padding) / spacing)

  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) {
      const stagger = grid ? 0 : Math.abs(row % 2) * 0.5
      const cellPosition = distributionPosition?.((col + stagger) * spacing, row * rowSpacing) ?? 0
      if (densityVariation) {
        const localSpacing = spacingFor(valueAt(densityVariation, cellPosition, noise(densitySeed, col, row, 6)))
        // Thin the densest grid by area so the expected local count matches constant density.
        const keep = (spacing / localSpacing) ** 2
        if ((noise(seed, col, row, 8) + 1) / 2 >= keep) continue
      }
      addCopy(col, row, col * spacing, row * rowSpacing, spacing, rowSpacing, cellPosition, stagger)
    }
  }
  return copies
}

/** Centers motif geometry on its bounds and normalizes its longest side to the repeat cell scale. */
export function motifTransform(shape: Shape) {
  const { x, y, width, height } = shape.bounds
  const factor = 36 / Math.max(width, height, 1)
  return `scale(${factor}) translate(${-x - width / 2} ${-y - height / 2})`
}

/**
 * Builds the shared paint, transform, and instance data used by both preview and SVG
 * serialization.
 */
export function describePattern(hatch: Hatch, outlineWidth: number) {
  const motif = getMotif(hatch)
  const copies = generateHatch(hatch, outlineWidth)
  return {
    path: motif.path,
    transform: motifTransform(motif),
    ...motifColors(motif, hatch.ink),
    cap: motif.paint?.stroke?.cap ?? 'round',
    strokeWidth: copies[0]?.strokeWidth === undefined ? motif.paint?.stroke?.width ?? motifStrokeWidth(motif, hatch.thickness) : undefined,
    copies,
  }
}

/**
 * Serializes one shape’s fill and stroke using caller-provided IDs, an even-odd clip, and a
 * stroke mask.
 */
export function svgHatch(project: Hatch, motifId: string, boundaryId: string, paint?: PathPaint, strokeHatch?: HatchSettings) {
  const style = shapePaint(project, paint, strokeHatch)
  const path = project.boundary.path
  const fill = style.fill ? `<path d="${path}" fill="${style.fill}" fill-rule="evenodd"/>` : ''
  const stroke = style.stroke ? `<path d="${path}" fill="none" stroke="${style.stroke}" stroke-width="${style.width}" stroke-linejoin="round" stroke-linecap="${style.cap}"/>` : ''
  if (!style.hatchFill && !style.hatchStroke) return fill + stroke

  function renderPattern(hatch: Hatch, id: string, outlineWidth: number) {
    const { copies, path, transform, fill, stroke, strokeWidth, cap } = describePattern(hatch, outlineWidth)
    const widthAttribute = (width: number | undefined) => width === undefined ? '' : ` stroke-width="${width}"`
    return {
      definition: `<path id="${id}" d="${path}" transform="${transform}" fill="${fill}" stroke="${stroke}"${widthAttribute(strokeWidth)} stroke-linecap="${cap}" stroke-linejoin="round" fill-rule="evenodd"/>`,
      uses: copies.map(copy => `<use href="#${id}" xlink:href="#${id}" transform="${copy.transform}"${widthAttribute(copy.strokeWidth)}/>`).join('\n    '),
    }
  }

  const maskId = `${boundaryId}-stroke`
  const bounds = outlineBounds(project.boundary.bounds, style.outlineWidth)
  const fillPattern = style.hatchFill ? renderPattern(project, motifId, style.hatchStroke && !strokeHatch ? style.outlineWidth : 0) : null
  const strokePattern = style.hatchStroke ? renderPattern(strokeHatch ? { ...strokeHatch, boundary: project.boundary } : project,
    fillPattern ? `stroke-${motifId}` : motifId, style.outlineWidth) : null

  return `<defs>
    ${fillPattern ? `<clipPath id="${boundaryId}"><path d="${path}" clip-rule="evenodd"/></clipPath>` : ''}
    ${strokePattern ? `<mask id="${maskId}" maskUnits="userSpaceOnUse" x="${bounds.x}" y="${bounds.y}" width="${bounds.width}" height="${bounds.height}"><path d="${path}" fill="none" stroke="white" stroke-width="${style.width}" stroke-linecap="${style.cap}" stroke-linejoin="round"/></mask>` : ''}
    ${fillPattern?.definition ?? ''}
    ${strokePattern?.definition ?? ''}
  </defs>
  ${fill}
  ${fillPattern ? `<g clip-path="url(#${boundaryId})">\n    ${fillPattern.uses}\n  </g>` : ''}
  ${stroke}
  ${strokePattern ? `<g mask="url(#${maskId})">\n    ${strokePattern.uses}\n  </g>` : ''}`
}

/** Wraps artboard-space SVG content with a viewBox and optional physical export dimensions. */
export function svgDocument(frame: { width: number; height: number }, content: string, size?: { width: string; height: string }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${frame.width} ${frame.height}" width="${size?.width ?? frame.width}" height="${size?.height ?? frame.height}">
  ${content}
</svg>\n`
}

/** Exports a legacy single-hatch project using the default artboard. */
export function exportArtwork(project: Project) {
  return svgDocument(artboard, svgHatch(project, 'motif', 'boundary'))
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function numberIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

/**
 * Accepts path geometry only when its path, bounds, fill flag, and optional motif paint meet
 * document limits.
 */
export function isShape(value: unknown, widthLimit: number, heightLimit: number): value is Shape {
  if (!record(value) || !record(value.bounds)) return false
  const { x, y, width, height } = value.bounds
  return typeof value.path === 'string' && /^M[MLCQTAZHVSE0-9.,\s+-]+$/i.test(value.path)
    && value.path.length <= 50000 && typeof value.filled === 'boolean' && isPathPaint(value.paint, motifPaintModes)
    && numberIn(x, -widthLimit, widthLimit) && numberIn(y, -heightLimit, heightLimit)
    && numberIn(width, 0.1, widthLimit * 3) && numberIn(height, 0.1, heightLimit * 3)
}

function validAmount(value: unknown, maxAmount: number): value is Record<string, unknown> {
  return record(value) && modes.includes(value.mode as Mode) && numberIn(value.amount, 0, maxAmount)
    && (value.randomSeed === undefined
      || (numberIn(value.randomSeed, 0, maxRandomSeed) && Number.isInteger(value.randomSeed)))
}

function validVariation(value: unknown, { min, max, maxAmount }: typeof variationLimits.scale) {
  return validAmount(value, maxAmount) && numberIn(value.base, min, max)
}

/** Validates repeat controls and optional newer settings while allowing older project data. */
export function isHatchSettings(data: unknown): data is HatchSettings {
  return record(data)
    && (data.enabled === undefined || typeof data.enabled === 'boolean')
    && ([...Object.keys(motifs), 'Custom']).includes(data.motif as string)
    && (data.customId === undefined || (typeof data.customId === 'string' && data.customId.length > 0))
    && (data.custom === null || isShape(data.custom, artboard.width, artboard.height))
    && (data.motif !== 'Custom' || data.custom !== null)
    && (data.gridDirection === undefined || numberIn(data.gridDirection, 0, 360))
    && (data.repeatLayout === undefined || repeatLayouts.includes(data.repeatLayout as RepeatLayout))
    && (data.densityPlacement === undefined || densityPlacements.includes(data.densityPlacement as DensityPlacement))
    && numberIn(data.density, 0, 100) && numberIn(data.dispersion, 0, 100)
    && (data.densityVariation === undefined || validAmount(data.densityVariation, variationLimits.distribution.maxAmount))
    && (data.dispersionVariation === undefined || validAmount(data.dispersionVariation, variationLimits.distribution.maxAmount))
    && (data.distributionDirection === undefined || numberIn(data.distributionDirection, 0, 360))
    && numberIn(data.direction, 0, 360) && numberIn(data.thickness, variationLimits.stroke.min, variationLimits.stroke.max)
    && (data.strokeVariation === undefined || validAmount(data.strokeVariation, variationLimits.stroke.maxAmount))
    && validVariation(data.scale, variationLimits.scale) && validVariation(data.rotation, variationLimits.rotation)
    && numberIn(data.seed, 0, 0xffffffff) && Number.isInteger(data.seed)
    && typeof data.keepFill === 'boolean'
    && [data.ink, data.paper].every(isHexColor)
}

/** Validates the repeat settings and the boundary geometry together. */
export function isHatch(data: unknown, width = 100_000, height = 100_000): data is Hatch {
  return record(data) && isShape(data.boundary, width, height) && isHatchSettings(data)
}

/** Accepts an omitted name or a name that fits the project title limit. */
export function isProjectName(value: unknown): value is string | undefined {
  return value === undefined || (typeof value === 'string' && value.length <= 65)
}

/** Reads and validates the legacy version-1 format before document migration. */
export function parseProject(source: string): Project {
  const data: unknown = JSON.parse(source)
  if (!record(data) || data.version !== 1 || !isProjectName(data.name)
    || !isHatch(data, artboard.width, artboard.height)
    || [data.custom, data.boundary].some(shape => shape && (shape.bounds.width > 1800 || shape.bounds.height > 1240))) {
    throw new Error('Choose a valid Hatch Studio project file.')
  }
  return data as Project
}
