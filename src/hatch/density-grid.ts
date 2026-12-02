/**
 * @file Generates direction-aligned repeat cells for regular density gradients and rotated uniform
 *       grids.
 */

import type { Bounds } from './hatch'

/**
 * Yields artboard-space cells near a padded boundary. Fixed spacing preserves cell IDs when a
 * uniform grid rotates. Variable spacing walks outward from the center to keep grid anchors
 * stable as the padding changes.
 *
 * @param bounds - The boundary bounds in drawing units.
 * @param padding - The margin around the boundary in drawing units.
 * @param direction - The grid rotation in degrees.
 * @param staggered - Whether alternate columns are staggered.
 * @param spacingAt - Fixed spacing or a function of the column index and normalized position.
 * @yields An eligible grid cell with directional indices and drawing-space coordinates.
 */
export function* densityGrid(bounds: Bounds, padding: number, direction: number, staggered: boolean,
  spacingAt: number | ((col: number, position: number) => number)) {
  const angle = direction * Math.PI / 180
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  const halfWidth = bounds.width / 2
  const halfHeight = bounds.height / 2
  const centerX = bounds.x + halfWidth
  const centerY = bounds.y + halfHeight
  const extent = Math.abs(dx) * halfWidth + Math.abs(dy) * halfHeight
  const limit = extent + (Math.abs(dx) + Math.abs(dy)) * padding

  function rowSpan(x: number, y: number) {
    let min = -Infinity
    let max = Infinity
    // Clip each column before emitting its rows, including for long, thin shapes at diagonals.
    for (const [center, slope, edge] of [[x, -dy, halfWidth + padding], [y, dx, halfHeight + padding]]) {
      if (Math.abs(slope) < 1e-12) {
        if (Math.abs(center) > edge) return null
        continue
      }
      const first = (-edge - center) / slope
      const last = (edge - center) / slope
      min = Math.max(min, Math.min(first, last))
      max = Math.min(max, Math.max(first, last))
    }
    return { min, max }
  }

  function* column(col: number, along: number, spacing: number, rowOrigin = 0) {
    const x = along * dx
    const y = along * dy
    const span = rowSpan(x, y)
    if (!span) return
    const rowSpacing = staggered ? spacing * 0.86 : spacing
    const stagger = staggered ? Math.abs(col % 2) * 0.5 : 0
    const first = Math.ceil((span.min - rowOrigin) / rowSpacing - stagger)
    const last = Math.floor((span.max - rowOrigin) / rowSpacing - stagger)
    for (let row = first; row <= last; row++) {
      const across = rowOrigin + (row + stagger) * rowSpacing
      yield { col, row, x: centerX + x - across * dy, y: centerY + y + across * dx, spacing, rowSpacing }
    }
  }

  if (typeof spacingAt === 'number') {
    // Rotate the original grid around the shape center without changing its cell IDs or phase.
    const first = Math.ceil((centerX - limit) / spacingAt)
    const last = Math.floor((centerX + limit) / spacingAt)
    for (let col = first; col <= last; col++) yield* column(col, col * spacingAt - centerX, spacingAt, -centerY)
    return
  }

  for (const sign of [1, -1]) {
    let distance = 0
    for (let index = 0; distance <= limit; index++) {
      const col = index * sign
      const along = distance * sign
      const spacing = spacingAt(col, Math.max(-1, Math.min(1, along / (extent || 1))))
      if (sign > 0 || index !== 0) yield* column(col, along, spacing)
      distance += spacing
    }
  }
}
