export const artboard = { width: 900, height: 620 }
export const motifBoard = { width: 240, height: 240 }

export type Point = { x: number; y: number }
export type Bounds = Point & { width: number; height: number }
export type Shape = { path: string; bounds: Bounds; filled: boolean }
export type Mode = 'Constant' | 'Linear' | 'Reflect' | 'Symmetric' | 'Random'
export type Variation = { mode: Mode; base: number; amount: number }
export type Preset = 'Ripple' | 'Dash' | 'Cross' | 'Dot' | 'Custom'
export type Project = {
  version: 1
  name?: string
  motif: Preset
  custom: Shape | null
  boundary: Shape
  density: number
  dispersion: number
  scale: Variation
  rotation: Variation
  direction: number
  thickness: number
  ink: string
  paper: string
  keepFill: boolean
  seed: number
}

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

export function getMotif(project: Project): Shape {
  return project.motif === 'Custom' ? project.custom ?? motifs.Ripple : motifs[project.motif]
}

export const round = (value: number) => Number(value.toFixed(2))
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function noise(seed: number, col: number, row: number, channel: number) {
  let hash = seed ^ Math.imul(col, 0x1f123bb5) ^ Math.imul(row, 0x5f356495) ^ Math.imul(channel, 0x6c8e9cf5)
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b)
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b)
  return ((hash ^ (hash >>> 16)) >>> 0) / 0x100000000 * 2 - 1
}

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

export function generateHatch(project: Project) {
  const { boundary: { bounds }, density, dispersion, direction, seed, rotation, scale } = project
  const spacing = 103 - density * 0.91
  const rowSpacing = spacing * 0.86
  const angle = direction * Math.PI / 180
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  const cx = bounds.x + bounds.width / 2
  const cy = bounds.y + bounds.height / 2
  const extent = (Math.abs(dx) * bounds.width + Math.abs(dy) * bounds.height) / 2 || 1
  const radius = 36 * Math.max(0.1, (scale.base + Math.abs(scale.amount)) / 100) + project.thickness
  const padding = radius + spacing * dispersion / 200
  const copies = []
  const firstRow = Math.floor((bounds.y - padding) / rowSpacing)
  const lastRow = Math.ceil((bounds.y + bounds.height + padding) / rowSpacing)
  const firstCol = Math.floor((bounds.x - padding) / spacing)
  const lastCol = Math.ceil((bounds.x + bounds.width + padding) / spacing)

  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) {
      const x = col * spacing + (Math.abs(row % 2) * 0.5 + noise(seed, col, row, 1) * dispersion / 200) * spacing
      const y = row * rowSpacing + noise(seed, col, row, 2) * rowSpacing * dispersion / 200
      const position = clamp(((x - cx) * dx + (y - cy) * dy) / extent, -1, 1)
      const degrees = valueAt(rotation, position, noise(seed, col, row, 3))
      const size = Math.max(0.1, valueAt(scale, position, noise(seed, col, row, 4)) / 100)
      copies.push({
        id: `${col},${row}`,
        transform: `translate(${round(x)} ${round(y)}) rotate(${round(degrees)}) scale(${Number(size.toFixed(4))})`,
      })
    }
  }
  return copies
}

export function motifTransform(shape: Shape) {
  const { x, y, width, height } = shape.bounds
  const factor = 36 / Math.max(width, height, 1)
  return `scale(${factor}) translate(${-x - width / 2} ${-y - height / 2})`
}

export function exportArtwork(project: Project) {
  const motif = getMotif(project)
  const uses = generateHatch(project).map(copy => `<use href="#motif" xlink:href="#motif" transform="${copy.transform}"/>`).join('\n    ')
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${artboard.width} ${artboard.height}" width="${artboard.width}" height="${artboard.height}">
  <defs>
    <clipPath id="boundary"><path d="${project.boundary.path}" clip-rule="evenodd"/></clipPath>
    <path id="motif" d="${motif.path}" transform="${motifTransform(motif)}" fill="${motif.filled ? project.ink : 'none'}" stroke="${project.ink}" stroke-width="${project.thickness * Math.max(motif.bounds.width, motif.bounds.height) / 36}" stroke-linecap="round" stroke-linejoin="round"/>
  </defs>
  ${project.keepFill ? `<path d="${project.boundary.path}" fill="${project.paper}" fill-rule="evenodd"/>` : ''}
  <g clip-path="url(#boundary)">
    ${uses}
  </g>
</svg>\n`
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function numberIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function validShape(value: unknown): value is Shape {
  if (!record(value) || !record(value.bounds)) return false
  const { x, y, width, height } = value.bounds
  return typeof value.path === 'string' && /^M[MLCQTAZHVS0-9.,\s+-]+$/i.test(value.path)
    && value.path.length <= 50000 && typeof value.filled === 'boolean'
    && numberIn(x, -900, 900) && numberIn(y, -620, 620)
    && numberIn(width, 0.1, 1800) && numberIn(height, 0.1, 1240)
}

function validVariation(value: unknown, min: number, max: number) {
  return record(value) && modes.includes(value.mode as Mode)
    && numberIn(value.base, min, max) && numberIn(value.amount, 0, max)
}

export function parseProject(source: string): Project {
  const data: unknown = JSON.parse(source)
  if (!record(data) || data.version !== 1
    || (data.name !== undefined && (typeof data.name !== 'string' || data.name.length > 65))
    || !([...Object.keys(motifs), 'Custom']).includes(data.motif as string)
    || (data.custom !== null && !validShape(data.custom)) || (data.motif === 'Custom' && !data.custom)
    || !validShape(data.boundary)
    || !numberIn(data.density, 0, 100) || !numberIn(data.dispersion, 0, 100)
    || !numberIn(data.direction, 0, 360) || !numberIn(data.thickness, 0.25, 6)
    || !validVariation(data.scale, 10, 200) || !validVariation(data.rotation, -180, 180)
    || !numberIn(data.seed, 0, 0xffffffff) || !Number.isInteger(data.seed)
    || typeof data.keepFill !== 'boolean'
    || ![data.ink, data.paper].every(value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value))) {
    throw new Error('Choose a valid Hatch Studio project file.')
  }
  return data as Project
}
