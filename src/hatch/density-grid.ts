import type { Bounds } from './hatch'

// Walk outward from the shape center so changes to padding leave existing grid anchors alone.
export function* densityGrid(bounds: Bounds, padding: number, direction: number, staggered: boolean,
  spacingAt: (col: number, position: number) => number) {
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

  for (const sign of [1, -1]) {
    let distance = 0
    for (let index = 0; distance <= limit; index++) {
      const col = index * sign
      const along = distance * sign
      const spacing = spacingAt(col, Math.max(-1, Math.min(1, along / (extent || 1))))
      distance += spacing
      if (sign < 0 && index === 0) continue
      const x = along * dx
      const y = along * dy
      const span = rowSpan(x, y)
      if (!span) continue
      const rowSpacing = staggered ? spacing * 0.86 : spacing
      const stagger = staggered ? Math.abs(col % 2) * 0.5 : 0
      const first = Math.ceil(span.min / rowSpacing - stagger)
      const last = Math.floor(span.max / rowSpacing - stagger)
      for (let row = first; row <= last; row++) {
        const across = (row + stagger) * rowSpacing
        yield { col, row, x: centerX + x - across * dy, y: centerY + y + across * dx, spacing, rowSpacing }
      }
    }
  }
}
