/**
 * @file Checks deterministic placement, settings validation, and SVG output for hatch profiles.
 */

import { describe, expect, test } from 'bun:test'
import {
  defaultProject, exportArtwork, generateHatch, getMotif, modes, motifs, motifTransform, parseProject,
  type Mode, type Project, type Shape,
} from '../hatch'

const boundary: Shape = {
  path: 'M 0 0 H 206 V 176 H 0 Z M 20 20 H 40 V 40 H 20 Z',
  bounds: { x: 0, y: 0, width: 206, height: 176 },
  filled: true,
}
const custom: Shape = {
  path: 'M 12 8 L 48 8 L 30 26 Z',
  bounds: { x: 12, y: 8, width: 36, height: 18 },
  filled: true,
}
const grid: Project = {
  ...defaultProject, boundary, density: 0, dispersion: 0, direction: 0,
  scale: { mode: 'Constant', base: 100, amount: 0 },
  rotation: { mode: 'Constant', base: 20, amount: 30 },
}

function transforms(project: Project) {
  return generateHatch(project).map(({ id, transform }) => {
    const match = /^translate\((\S+) (\S+)\) rotate\((\S+)\) scale\((\S+)\)$/.exec(transform)
    if (!match) throw new Error(`Invalid transform: ${transform}`)
    const [x, y, rotation, scale] = match.slice(1).map(Number)
    return { id, x, y, rotation, scale }
  })
}

describe('hatch generation', () => {
  test('covers the boundary with a staggered lattice and unique copy IDs', () => {
    const copies = transforms(grid)
    expect(new Set(copies.map(copy => copy.id)).size).toBe(copies.length)
    expect(copies.find(copy => copy.id === '1,0')).toEqual({ id: '1,0', x: 103, y: 0, rotation: 20, scale: 1 })
    expect(copies.find(copy => copy.id === '1,1')).toEqual({ id: '1,1', x: 154.5, y: 88.58, rotation: 20, scale: 1 })
    expect(Math.min(...copies.map(copy => copy.x))).toBeLessThan(0)
    expect(Math.max(...copies.map(copy => copy.x))).toBeGreaterThan(boundary.bounds.width)
  })

  test('lines up unstaggered repeats on a square grid and preserves the legacy staggered layout', () => {
    const aligned: Project = { ...grid, repeatLayout: 'Grid' }
    const copies = transforms(aligned)
    expect(copies.find(copy => copy.id === '1,0')).toMatchObject({ x: 103, y: 0 })
    expect(copies.find(copy => copy.id === '1,1')).toMatchObject({ x: 103, y: 103 })
    expect(transforms({ ...aligned, seed: 880 })).toEqual(copies)
    expect(transforms(parseProject(JSON.stringify(aligned)))).toEqual(copies)
    expect(transforms({ ...grid, repeatLayout: 'Staggered' })).toEqual(transforms(grid))
  })

  test('rotates a constant grid around the shape center without rotating the motifs', () => {
    const aligned: Project = { ...grid, repeatLayout: 'Grid' }
    const turned: Project = { ...aligned, gridDirection: 90 }
    const copies = transforms(turned)
    expect(copies.find(copy => copy.id === '1,0')).toMatchObject({ x: 191, y: 88, rotation: 20 })
    expect(copies.find(copy => copy.id === '1,1')).toMatchObject({ x: 88, y: 88, rotation: 20 })
    expect(copies.find(copy => copy.id === '0,0')).toMatchObject({ x: 191, y: -15, rotation: 20 })
    expect(transforms({ ...aligned, gridDirection: 360 })).toEqual(transforms(aligned))
    expect(transforms({ ...aligned, distributionDirection: 90 })).toEqual(transforms(aligned))
    expect(transforms(parseProject(JSON.stringify(turned)))).toEqual(copies)
  })

  test('changes actual grid spacing along the density gradient without scattered gaps', () => {
    const aligned: Project = {
      ...grid, boundary: defaultProject.boundary, repeatLayout: 'Grid', density: 55,
      densityVariation: { mode: 'Linear', amount: 45 },
    }
    const copies = transforms(aligned)
    const centered = (col: number, row: number) => copies.find(copy => copy.id === `${col},${row}`)!
    const rowGap = (col: number) => centered(col, 1).y - centered(col, 0).y
    expect(rowGap(-3)).toBeGreaterThan(rowGap(0))
    expect(rowGap(3)).toBeLessThan(rowGap(0))
    expect(centered(-3, 1).x).toBe(centered(-3, 0).x)
    expect(centered(3, 1).x).toBe(centered(3, 0).x)
    expect(transforms({ ...aligned, seed: 88 })).toEqual(copies)
    expect(transforms({ ...aligned, densityPlacement: 'Regular' })).toEqual(copies)
    const quarterTurn = transforms({ ...aligned, distributionDirection: 90 })
    expect(quarterTurn.find(copy => copy.id === '3,0')?.x).toBe(centered(0, 0).x)
    expect(quarterTurn.find(copy => copy.id === '3,0')?.y).toBeGreaterThan(centered(0, 0).y)

    const scattered = { ...aligned, densityPlacement: 'Scattered' as const }
    expect(transforms(scattered)).not.toEqual(copies)
    expect(transforms({ ...scattered, seed: 88 })).not.toEqual(transforms(scattered))
    expect(transforms(parseProject(JSON.stringify(scattered)))).toEqual(transforms(scattered))
  })

  test('supports Reflect, Symmetric, and seeded Random for regular spacing', () => {
    const aligned: Project = { ...grid, boundary: defaultProject.boundary, repeatLayout: 'Grid', density: 55 }
    function spacing(mode: Mode, randomSeed = 0) {
      return transforms({ ...aligned, densityVariation: { mode, amount: 40, randomSeed } })
    }
    expect(spacing('Reflect')).not.toEqual(spacing('Linear'))
    expect(spacing('Symmetric')).not.toEqual(spacing('Reflect'))
    expect(spacing('Random', 13)).toEqual(spacing('Random', 13))
    expect(spacing('Random', 13)).not.toEqual(spacing('Random', 14))
    expect(new Set(spacing('Random').map(copy => copy.id)).size).toBe(spacing('Random').length)
  })

  test('increases instance count and decreases spacing with density', () => {
    const sparse = transforms(grid)
    const dense = transforms({ ...grid, density: 100 })
    expect(dense.length).toBeGreaterThan(sparse.length)
    expect(dense.find(copy => copy.id === '1,0')?.x).toBe(12)
  })

  test('leaves existing layouts intact in Constant mode and at zero variation', () => {
    const project = { ...grid, density: 63, dispersion: 30 }
    expect(generateHatch({
      ...project, densityVariation: { mode: 'Constant', amount: 80 },
      dispersionVariation: { mode: 'Linear', amount: 0 }, distributionDirection: 160,
    })).toEqual(generateHatch(project))
  })

  test('steers density along its own angle and keeps its layout independent of transform angle', () => {
    const project: Project = {
      ...grid, boundary: defaultProject.boundary, density: 55,
      densityVariation: { mode: 'Linear', amount: 45 }, distributionDirection: 0,
    }
    const { x, width, y, height } = project.boundary.bounds
    function bandCounts(direction: number) {
      const inside = transforms({ ...project, distributionDirection: direction }).filter(copy =>
        copy.x >= x && copy.x <= x + width && copy.y >= y && copy.y <= y + height)
      return [inside.filter(copy => copy.x < x + width / 3).length,
        inside.filter(copy => copy.x > x + width * 2 / 3).length]
    }
    const [left, right] = bandCounts(0)
    expect(right).toBeGreaterThan(left * 3)
    const [reverseLeft, reverseRight] = bandCounts(180)
    expect(reverseLeft).toBeGreaterThan(reverseRight * 3)
    expect(transforms({ ...project, direction: 90 })).toEqual(transforms(project))
  })

  test('varies dispersion across the lattice and uses independent repeatable random seeds', () => {
    const reference = transforms(grid)
    const linear: Project = { ...grid, dispersion: 50, dispersionVariation: { mode: 'Linear', amount: 50 } }
    const scattered = transforms(linear)
    expect(scattered.find(copy => copy.id === '0,0')).toEqual(reference.find(copy => copy.id === '0,0'))
    expect(scattered.find(copy => copy.id === '2,0')).not.toEqual(reference.find(copy => copy.id === '2,0'))
    expect(transforms({ ...linear, distributionDirection: 180 }).find(copy => copy.id === '2,0'))
      .toEqual(reference.find(copy => copy.id === '2,0'))

    const random: Project = {
      ...linear, density: 55, densityVariation: { mode: 'Random', amount: 40, randomSeed: 17 },
      dispersionVariation: { mode: 'Random', amount: 40, randomSeed: 240 }, distributionDirection: 300,
    }
    const copies = transforms(random)
    expect(transforms(parseProject(JSON.stringify(random)))).toEqual(copies)
    const densityChanged = transforms({ ...random, densityVariation: { ...random.densityVariation!, randomSeed: 18 } })
    const dispersionChanged = transforms({ ...random, dispersionVariation: { ...random.dispersionVariation!, randomSeed: 241 } })
    expect(densityChanged.map(copy => copy.id)).not.toEqual(copies.map(copy => copy.id))
    expect(dispersionChanged.map(copy => copy.id)).toEqual(copies.map(copy => copy.id))
    expect(dispersionChanged).not.toEqual(copies)
  })

  test('keeps seeded scatter and transforms repeatable after reopening', () => {
    const project: Project = {
      ...grid, dispersion: 70, scale: { mode: 'Random', base: 100, amount: 40 },
      rotation: { ...grid.rotation, mode: 'Random' },
    }
    const copies = transforms(project)
    expect(transforms(parseProject(JSON.stringify(project)))).toEqual(copies)
    expect(transforms({ ...project, seed: project.seed + 1 })).not.toEqual(copies)
    for (const copy of copies) {
      expect(copy.rotation).toBeGreaterThanOrEqual(-10)
      expect(copy.rotation).toBeLessThanOrEqual(50)
      expect(copy.scale).toBeGreaterThanOrEqual(0.6)
      expect(copy.scale).toBeLessThanOrEqual(1.4)
    }
    expect(transforms({ ...grid, seed: 0 })).toEqual(transforms(grid))
    const scattered = copies.find(copy => copy.id === '1,1')!
    expect(Math.abs(scattered.x - 154.5)).toBeLessThanOrEqual(103 * 0.35)
    expect(Math.abs(scattered.y - 88.58)).toBeLessThanOrEqual(88.58 * 0.35)
  })

  const directionalCases: [Mode, number[]][] = [
    ['Constant', [20, 20, 20, 20]],
    ['Linear', [-10, 20, 35, 50]],
    ['Reflect', [50, -10, 20, 50]],
    ['Symmetric', [50, 50, -10, 50]],
  ]
  test.each(directionalCases)('%s applies its own directional profile', (mode, expected) => {
    const copies = transforms({ ...grid, rotation: { ...grid.rotation, mode } })
    expect(['0,0', '1,0', '1,1', '2,0'].map(id => copies.find(copy => copy.id === id)?.rotation)).toEqual(expected)
  })

  test('changing the rotation direction preserves positions and clamps tiny scales', () => {
    const project: Project = {
      ...grid,
      rotation: { ...grid.rotation, mode: 'Linear' },
      scale: { mode: 'Linear', base: 40, amount: 200 },
    }
    const rotated = transforms({ ...project, direction: 180 })
    const forward = transforms(project)
    expect(rotated.map(({ x, y }) => [x, y])).toEqual(forward.map(({ x, y }) => [x, y]))
    expect(forward.find(copy => copy.id === '0,0')).toMatchObject({ rotation: -10, scale: 0.1 })
    expect(rotated.find(copy => copy.id === '0,0')).toMatchObject({ rotation: 50, scale: 2.4 })
  })

  test('changing rotation alone leaves scatter and scale intact', () => {
    const project = { ...defaultProject, boundary }
    const before = transforms(project)
    const after = transforms({ ...project, rotation: { mode: 'Random', base: 0, amount: 70 } })
    expect(after.map(({ id, x, y, scale }) => ({ id, x, y, scale })))
      .toEqual(before.map(({ id, x, y, scale }) => ({ id, x, y, scale })))
    expect(after.map(copy => copy.rotation)).not.toEqual(before.map(copy => copy.rotation))
  })
})

describe('motifs and SVG export', () => {
  test('resolves each preset and centers custom artwork in the repeat cell', () => {
    for (const name of Object.keys(motifs) as (keyof typeof motifs)[]) {
      expect(getMotif({ ...grid, motif: name })).toBe(motifs[name])
    }
    expect(getMotif({ ...grid, motif: 'Custom', custom })).toBe(custom)
    expect(getMotif({ ...grid, motif: 'Custom' })).toBe(motifs.Ripple)
    expect(motifTransform(custom)).toBe('scale(1) translate(-30 -17)')
  })

  test('exports a self-contained, even-odd-clipped SVG using the preview transforms', () => {
    const project: Project = { ...grid, motif: 'Custom', custom, thickness: 2 }
    const svg = exportArtwork(project)
    expect(svg).toStartWith('<svg xmlns="http://www.w3.org/2000/svg"')
    expect(svg).toContain('viewBox="0 0 900 620" width="900" height="620"')
    expect(svg).toContain(`<clipPath id="boundary"><path d="${boundary.path}" clip-rule="evenodd"/></clipPath>`)
    expect(svg).toContain(`<path d="${boundary.path}" fill="${project.paper}" fill-rule="evenodd"/>`)
    expect(svg).toContain('<g clip-path="url(#boundary)">')
    expect(svg).toContain(`<path id="motif" d="${custom.path}" transform="scale(1) translate(-30 -17)" fill="${project.ink}" stroke="${project.ink}" stroke-width="2"`)
    expect([...svg.matchAll(/<use href="#motif" xlink:href="#motif" transform="([^"]+)"\/>/g)].map(match => match[1]))
      .toEqual(generateHatch(project).map(copy => copy.transform))
  })

  test('omits the boundary fill independently from an unfilled motif', () => {
    const svg = exportArtwork({ ...grid, keepFill: false })
    expect(svg).not.toContain(grid.paper)
    expect(svg).toContain('fill="none"')
    expect(svg).toContain('clip-path="url(#boundary)"')
  })
})

describe('editable project files', () => {
  test('reopens older unnamed files and preserves optional names, custom artwork, and extremal settings', () => {
    expect(parseProject(JSON.stringify(defaultProject))).toEqual(defaultProject)
    const file: Project = {
      ...grid, motif: 'Custom', custom, name: 'Étude / 01', density: 100, dispersion: 100,
      direction: 360, thickness: 0.25, seed: 0xffffffff, keepFill: false, ink: '#AABBCC',
    }
    for (const mode of modes) {
      const project = { ...file, rotation: { ...file.rotation, mode } }
      expect(parseProject(JSON.stringify(project))).toEqual(project)
    }
    expect(parseProject(JSON.stringify({ ...file, motif: 'Dot' })).custom).toEqual(custom)
  })

  test('rejects corrupted JSON and non-project roots', () => {
    expect(() => parseProject('{ broken')).toThrow(SyntaxError)
    for (const root of [null, false, [], {}, 'hatch']) {
      expect(() => parseProject(JSON.stringify(root))).toThrow('Choose a valid Hatch Studio project file.')
    }
  })

  const invalid: [string, object][] = [
    ['unknown version', { version: 2 }],
    ['numeric name', { name: 5 }],
    ['long name', { name: 'x'.repeat(66) }],
    ['unknown motif', { motif: 'Star' }],
    ['missing custom motif', { motif: 'Custom', custom: null }],
    ['malformed custom shape', { custom: [] }],
    ['missing custom property', { custom: undefined }],
    ['missing boundary bounds', { boundary: { ...boundary, bounds: null } }],
    ['markup in a path', { boundary: { ...boundary, path: 'M 0 0" onload="x()' } }],
    ['oversized path', { boundary: { ...boundary, path: 'M ' + '0 '.repeat(25000) } }],
    ['invalid fill flag on shape', { boundary: { ...boundary, filled: 'yes' } }],
    ['invalid drawing bounds', { boundary: { ...boundary, bounds: { ...boundary.bounds, x: -901 } } }],
    ['zero-width bounds', { boundary: { ...boundary, bounds: { ...boundary.bounds, width: 0 } } }],
    ['oversized bounds', { boundary: { ...boundary, bounds: { ...boundary.bounds, height: 1241 } } }],
    ['excess density', { density: 101 }],
    ['negative dispersion', { dispersion: -1 }],
    ['unknown repeat layout', { repeatLayout: 'Offset' }],
    ['unknown density placement', { densityPlacement: 'Uniform' }],
    ['excess density variation', { densityVariation: { mode: 'Linear', amount: 101 } }],
    ['invalid dispersion seed', { dispersionVariation: { mode: 'Random', amount: 10, randomSeed: 256 } }],
    ['excess grid angle', { gridDirection: 361 }],
    ['excess distribution angle', { distributionDirection: 361 }],
    ['out-of-range direction', { direction: 361 }],
    ['nonfinite thickness', { thickness: Infinity }],
    ['low thickness', { thickness: 0 }],
    ['unknown scale mode', { scale: { ...grid.scale, mode: 'Other' } }],
    ['low scale', { scale: { ...grid.scale, base: 0 } }],
    ['bad rotation amount', { rotation: { ...grid.rotation, amount: -1 } }],
    ['fractional seed', { seed: 1.5 }],
    ['out-of-range seed', { seed: 0x100000000 }],
    ['nonboolean boundary fill', { keepFill: 1 }],
    ['shorthand ink', { ink: '#123' }],
    ['external fill', { paper: 'url(https://example.com)' }],
  ]
  test.each(invalid)('rejects %s', (_name, patch) => {
    expect(() => parseProject(JSON.stringify({ ...grid, ...patch }))).toThrow('Choose a valid Hatch Studio project file.')
  })
})

test('generates and exports tenfold motif instances without widening the variation amount range', () => {
  const project: Project = { ...grid, scale: { mode: 'Constant', base: 1000, amount: 200 } }
  expect(parseProject(JSON.stringify(project))).toEqual(project)
  expect(generateHatch(project)[0].transform).toEndWith('scale(10)')
  expect(exportArtwork(project)).toContain('scale(10)')
  for (const invalid of [{ base: 1001 }, { amount: 201 }]) {
    expect(() => parseProject(JSON.stringify({ ...project, scale: { ...project.scale, ...invalid } })))
      .toThrow('Choose a valid Hatch Studio project file.')
  }
})

test('varies the stroke of each repeat independently and exports the same widths', () => {
  const linear: Project = {
    ...grid, thickness: 2, strokeVariation: { mode: 'Linear', amount: 3 },
  }
  const copies = generateHatch(linear)
  expect(parseProject(JSON.stringify(linear))).toEqual(linear)
  const byId = new Map(copies.map(copy => [copy.id, copy]))
  expect(byId.get('0,0')?.strokeWidth).toBeCloseTo(0.25 * 176 / 36, 2)
  expect(byId.get('1,0')?.strokeWidth).toBeCloseTo(2 * 176 / 36, 2)
  expect(byId.get('2,0')?.strokeWidth).toBeCloseTo(5 * 176 / 36, 2)
  for (const copy of generateHatch(grid)) expect(byId.get(copy.id)?.transform).toBe(copy.transform)
  const random: Project = { ...linear, strokeVariation: { mode: 'Random', amount: 3 } }
  expect(generateHatch(random)).toEqual(generateHatch(parseProject(JSON.stringify(random))))
  expect(generateHatch(random)).not.toEqual(copies)
  const svg = exportArtwork(linear)
  expect(svg.match(/<path id="motif"[^>]+>/)?.[0]).not.toContain('stroke-width')
  expect([...svg.matchAll(/<use [^>]+stroke-width="([^"]+)"/g)].map(match => Number(match[1])))
    .toEqual(copies.map(copy => Number(copy.strokeWidth)))
  expect(generateHatch({ ...linear, strokeVariation: { mode: 'Constant', amount: 3 } })[0].strokeWidth).toBeUndefined()
  for (const invalid of [{ mode: 'Invalid', amount: 1 }, { mode: 'Linear', amount: 6.25 }]) {
    expect(() => parseProject(JSON.stringify({ ...linear, strokeVariation: invalid }))).toThrow()
  }
})

test('rerolls just the requested random channel and preserves the original arrangement at seed zero', () => {
  const original: Project = {
    ...grid, dispersion: 15, thickness: 3,
    scale: { mode: 'Random', base: 100, amount: 30 },
    rotation: { mode: 'Random', base: 0, amount: 60 },
    strokeVariation: { mode: 'Random', amount: 2 },
  }
  const copies = generateHatch(original)
  expect(generateHatch({ ...original, scale: { ...original.scale, randomSeed: 0 } })).toEqual(copies)

  const channels = ['scale', 'rotation', 'strokeVariation'] as const
  for (const key of channels) {
    const next = { ...original, [key]: { ...original[key], randomSeed: 255 } }
    const reopened = parseProject(JSON.stringify(next))
    const rerolled = generateHatch(reopened)
    expect(exportArtwork(reopened)).toBe(exportArtwork(next))
    expect(rerolled).not.toEqual(copies)
    const compare = (instance: typeof copies[number]) => [
      instance.id,
      instance.transform.replace(/rotate\([^)]+\)/, key === 'rotation' ? '' : '$&')
        .replace(/scale\([^)]+\)/, key === 'scale' ? '' : '$&'),
      key === 'strokeVariation' ? undefined : instance.strokeWidth,
    ]
    expect(rerolled.map(compare)).toEqual(copies.map(compare))
  }
  const linear: Project = { ...original, scale: { ...original.scale, mode: 'Linear' } }
  expect(generateHatch({ ...linear, scale: { ...linear.scale, randomSeed: 1 } })).toEqual(generateHatch(linear))
  for (const invalid of [-1, 1.5, 256, '127']) {
    expect(() => parseProject(JSON.stringify({ ...original, rotation: { ...original.rotation, randomSeed: invalid } })))
      .toThrow()
  }
})
