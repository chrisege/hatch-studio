/**
 * @file Renders artwork and motifs as SVG and manages transient drag previews before committing a
 *       move.
 */

import { useRef, useState, type PointerEvent } from 'react'
import { motifColors, motifStrokeWidth, type Hatch, type Point, type Shape } from '@/hatch/hatch'
import { HatchGraphic } from './HatchGraphic'
import { dragBounds, snapTolerance, snapTranslation, type AlignmentGuide } from '@/geometry/snap-alignment'
import { defaultArtboardColor, type Frame, type Item } from '@/document/document'


type Gesture = {
  pointer: number
  start: Point
  ids: string[]
  bounds: ReturnType<typeof dragBounds>
  tolerance: Point
}
type DragPreview = { offset: Point; guides: AlignmentGuide[] }

type MotifArtwork = { id: string; shape: Shape; hatch: Hatch }

type CanvasInteraction = {
  selection: string[]
  movable: boolean
  onSelect: (id: string | null, extend: boolean) => void
  onMove: (ids: string[], dx: number, dy: number) => void
  onEdit: (id: string) => void
}

export default function Artwork({ frame, items, motif, interaction }: {
  frame: Frame
  interaction?: CanvasInteraction
} & ({ items: Item[]; motif?: never } | { items?: never; motif: MotifArtwork })) {
  const selection = interaction?.selection ?? []
  const gesture = useRef<Gesture | null>(null)
  const [drag, setDrag] = useState<DragPreview | null>(null)
  const offset = drag?.offset

  function point(event: PointerEvent<SVGSVGElement>) {
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(event.currentTarget.getScreenCTM()?.inverse())
  }

  function start(event: PointerEvent<SVGSVGElement>) {
    if (!interaction || event.button !== 0 || gesture.current) return
    const hit = (event.target as Element).closest('[data-hit]')
    const id = hit?.getAttribute('data-hit') ?? null
    const extend = event.shiftKey || event.metaKey || event.ctrlKey
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    if (!id || extend || !selection.includes(id)) interaction.onSelect(id, extend)
    if (id && !extend && interaction.movable) {
      const ids = selection.includes(id) ? selection : [id]
      const matrix = event.currentTarget.getScreenCTM()
      gesture.current = {
        pointer: event.pointerId, start: point(event), ids,
        bounds: items ? dragBounds(items, ids) : null,
        tolerance: {
          x: snapTolerance / (matrix ? Math.hypot(matrix.a, matrix.b) || 1 : 1),
          y: snapTolerance / (matrix ? Math.hypot(matrix.c, matrix.d) || 1 : 1),
        },
      }
      hit?.setPointerCapture(event.pointerId)
    }
  }

  /**
   * Computes the displayed and committed offset from the same pointer position. The snap radius
   * is converted from screen pixels using the transform captured at drag start.
   */
  function dragPreview(event: PointerEvent<SVGSVGElement>, active: Gesture): DragPreview | null {
    const current = point(event)
    const raw = { x: current.x - active.start.x, y: current.y - active.start.y }
    if (Math.hypot(raw.x, raw.y) < 0.5) return null
    return active.bounds && !event.altKey ? snapTranslation(active.bounds, raw, active.tolerance) : { offset: raw, guides: [] }
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const active = gesture.current
    if (active?.pointer === event.pointerId) setDrag(dragPreview(event, active))
  }

  function finish(event: PointerEvent<SVGSVGElement>, cancel = false) {
    const active = gesture.current
    if (active?.pointer !== event.pointerId) return
    gesture.current = null
    setDrag(null)
    const result = cancel ? null : dragPreview(event, active)
    if (result && (result.offset.x || result.offset.y)) interaction?.onMove(active.ids, result.offset.x, result.offset.y)
  }

  function renderItems(stack: Item[], parents: string[] = []) {
    return stack.map(item => {
      if (item.hidden) return null
      const chain = [...parents, item.id]
      const selected = chain.find(id => selection.includes(id))
      const shifted = offset && gesture.current?.ids.includes(item.id)
      const shift = shifted ? `translate(${offset.x} ${offset.y})` : undefined
      if (item.kind === 'group') {
        return <g key={item.id} transform={shift}>{renderItems(item.children, chain)}</g>
      }
      return (
        <g key={item.id} transform={shift}>
          <g transform={`translate(${item.position.x} ${item.position.y})`}>
            <g pointerEvents="none"><HatchGraphic hatch={item.hatch} paint={item.paint} strokeHatch={item.strokeHatch} /></g>
            {interaction && <path className="shape-hit" d={item.hatch.boundary.path} fill="transparent" fillRule="evenodd"
              data-hit={selected ?? chain[0]} data-shape-id={item.id} />}
            {selected && interaction && <path className="shape-selection" d={item.hatch.boundary.path}
              vectorEffect="non-scaling-stroke" fill="none" pointerEvents="none" />}
          </g>
        </g>
      )
    })
  }

  const motifOffset = motif && offset && gesture.current?.ids.includes(motif.id) ? offset : null

  const motifStyle = motif && motifColors(motif.shape, motif.hatch.ink)

  return (
    <svg className="artwork" viewBox={`0 0 ${frame.width} ${frame.height}`} role="img" aria-label={motif ? "Motif artwork" : "Live hatch artwork"}
      data-dragging={!motif && drag ? '' : undefined} tabIndex={interaction ? -1 : undefined} onDoubleClick={event => {
        const id = (event.target as Element).closest('[data-shape-id]')?.getAttribute('data-shape-id')
        if (id) interaction?.onEdit(id)
      }} onPointerDown={start} onPointerMove={move} onPointerUp={event => finish(event)}
      onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)}>
      {motif ? <g transform={motifOffset ? `translate(${motifOffset.x} ${motifOffset.y})` : undefined}>
        <path d={motif.shape.path} fill={motifStyle?.fill} stroke={motifStyle?.stroke}
          strokeWidth={motif.shape.paint?.stroke?.width ?? motifStrokeWidth(motif.shape, motif.hatch.thickness)} strokeLinecap={motif.shape.paint?.stroke?.cap ?? 'round'} strokeLinejoin="round" fillRule="evenodd" pointerEvents="none" />
        {interaction && <path className="shape-hit" d={motif.shape.path} fill="transparent" fillRule="evenodd"
          stroke="transparent" strokeWidth={12} pointerEvents={motifStyle?.fill !== 'none' ? 'painted' : 'stroke'}
          data-hit={motif.id} data-shape-id={motif.id} />}
      </g> : <>
        <rect width={frame.width} height={frame.height} fill={frame.color ?? defaultArtboardColor} pointerEvents="none" />
        {renderItems(items)}
        {drag?.guides.map(({ axis, coordinate, start, end }) => <line key={axis} className="alignment-guide"
          x1={axis === 'x' ? coordinate : start} x2={axis === 'x' ? coordinate : end}
          y1={axis === 'y' ? coordinate : start} y2={axis === 'y' ? coordinate : end}
          vectorEffect="non-scaling-stroke" pointerEvents="none" aria-hidden />)}
      </>}
    </svg>
  )
}
