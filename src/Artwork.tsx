import { memo, useId, useMemo, useRef, useState, type PointerEvent } from 'react'
import { generateHatch, getMotif, motifStrokeWidth, motifTransform, type Hatch, type Point } from './hatch'
import type { Frame, Item } from './document'

const HatchGraphic = memo(function HatchGraphic({ hatch }: { hatch: Hatch }) {
  const id = useId()
  const motif = getMotif(hatch)
  const copies = useMemo(() => hatch.enabled === false ? [] : generateHatch(hatch), [hatch])
  const fill = hatch.keepFill && <path d={hatch.boundary.path} fill={hatch.paper} fillRule="evenodd" />
  if (hatch.enabled === false) return fill
  return (
    <>
      <defs>
        <clipPath id={`${id}-clip`}><path d={hatch.boundary.path} clipRule="evenodd" /></clipPath>
        <path id={`${id}-motif`} d={motif.path} transform={motifTransform(motif)} fill={motif.filled ? hatch.ink : 'none'}
          stroke={hatch.ink} strokeWidth={copies[0]?.strokeWidth === undefined ? motifStrokeWidth(motif, hatch.thickness) : undefined}
          strokeLinecap="round" strokeLinejoin="round" fillRule="evenodd" />
      </defs>
      {fill}
      <g clipPath={`url(#${id}-clip)`}>
        {copies.map(copy => <use key={copy.id} href={`#${id}-motif`} transform={copy.transform} strokeWidth={copy.strokeWidth} />)}
      </g>
    </>
  )
})

type Gesture = { pointer: number; start: Point; ids: string[] }

export default function Artwork({ frame, items, selection, interactive, movable, onSelect, onMove, onEdit }: {
  frame: Frame
  items: Item[]
  selection: string[]
  interactive: boolean
  movable: boolean
  onSelect: (id: string | null, extend: boolean) => void
  onMove: (ids: string[], dx: number, dy: number) => void
  onEdit: (id: string) => void
}) {
  const gesture = useRef<Gesture | null>(null)
  const [offset, setOffset] = useState<Point | null>(null)

  function point(event: PointerEvent<SVGSVGElement>) {
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(event.currentTarget.getScreenCTM()?.inverse())
  }

  function start(event: PointerEvent<SVGSVGElement>) {
    if (!interactive || event.button !== 0 || gesture.current) return
    const hit = (event.target as Element).closest('[data-hit]')
    const id = hit?.getAttribute('data-hit') ?? null
    const extend = event.shiftKey || event.metaKey || event.ctrlKey
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    if (!id || extend || !selection.includes(id)) onSelect(id, extend)
    if (id && !extend && movable) {
      gesture.current = { pointer: event.pointerId, start: point(event), ids: selection.includes(id) ? selection : [id] }
      hit?.setPointerCapture(event.pointerId)
    }
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const active = gesture.current
    if (active?.pointer !== event.pointerId) return
    const current = point(event)
    setOffset({ x: current.x - active.start.x, y: current.y - active.start.y })
  }

  function finish(event: PointerEvent<SVGSVGElement>, cancel = false) {
    const active = gesture.current
    if (active?.pointer !== event.pointerId) return
    gesture.current = null
    setOffset(null)
    if (!cancel) {
      const current = point(event)
      const dx = current.x - active.start.x
      const dy = current.y - active.start.y
      if (Math.hypot(dx, dy) >= 0.5) onMove(active.ids, dx, dy)
    }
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
            <g pointerEvents="none"><HatchGraphic hatch={item.hatch} /></g>
            {interactive && <path className="shape-hit" d={item.hatch.boundary.path} fill="transparent" fillRule="evenodd"
              data-hit={selected ?? chain[0]} data-shape-id={item.id} />}
            {selected && interactive && <path className="shape-selection" d={item.hatch.boundary.path}
              vectorEffect="non-scaling-stroke" fill="none" pointerEvents="none" />}
          </g>
        </g>
      )
    })
  }

  return (
    <svg className="artwork" viewBox={`0 0 ${frame.width} ${frame.height}`} role="img" aria-label="Live hatch artwork"
      tabIndex={-1} onDoubleClick={event => {
        const id = (event.target as Element).closest('[data-shape-id]')?.getAttribute('data-shape-id')
        if (interactive && id) onEdit(id)
      }} onPointerDown={start} onPointerMove={move} onPointerUp={event => finish(event)}
      onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)}>
      {renderItems(items)}
    </svg>
  )
}
