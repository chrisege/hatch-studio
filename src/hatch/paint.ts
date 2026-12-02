/**
 * @file Defines and validates fill and stroke settings, including the reduced set of paint modes
 *       allowed on motifs.
 */

export const motifPaintModes = ['transparent', 'solid'] as const
export const shapePaintModes = [...motifPaintModes, 'hatch'] as const
export type MotifPaintMode = typeof motifPaintModes[number]
export type PaintMode = typeof shapePaintModes[number]
export type FillPaint<M extends PaintMode = PaintMode> = { mode: M; color: string }
export const strokeCaps = ['round', 'square'] as const
export type StrokeCap = typeof strokeCaps[number]
export type StrokePaint<M extends PaintMode = PaintMode> = FillPaint<M> & { width: number; cap?: StrokeCap }
export type PathPaint<M extends PaintMode = PaintMode> = {
  fill?: FillPaint<M>
  stroke?: StrokePaint<M>
}

export const pathStrokeLimits = { min: 0.25, max: 128 }

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Accepts the six-digit hex color representation used in saved projects. */
export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
}

/**
 * Validates optional fill and stroke against the caller’s permitted modes and the stroke
 * geometry limits.
 */
export function isPathPaint(value: unknown, modes: readonly PaintMode[]) {
  if (value === undefined) return true
  if (!object(value)) return false
  function isChannel(channel: unknown): channel is Record<string, unknown> {
    return object(channel) && modes.includes(channel.mode as PaintMode)
      && isHexColor(channel.color)
  }
  return (value.fill === undefined || isChannel(value.fill)) && (value.stroke === undefined
    || (isChannel(value.stroke) && typeof value.stroke.width === 'number'
      && value.stroke.width >= pathStrokeLimits.min && value.stroke.width <= pathStrokeLimits.max
      && (value.stroke.cap === undefined || strokeCaps.includes(value.stroke.cap as StrokeCap))))
}

/** Compares stored paint settings while treating an omitted cap as round. */
export function samePathPaint(a?: PathPaint, b?: PathPaint) {
  return a?.fill?.mode === b?.fill?.mode && a?.fill?.color === b?.fill?.color
    && a?.stroke?.mode === b?.stroke?.mode && a?.stroke?.color === b?.stroke?.color
    && a?.stroke?.width === b?.stroke?.width && (a?.stroke?.cap ?? 'round') === (b?.stroke?.cap ?? 'round')
}
