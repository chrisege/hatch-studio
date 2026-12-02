/**
 * @file Converts pen, rectangle, and ellipse gestures into editable paths in artboard or motif
 *       coordinates.
 */

import { useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { clamp, round, type Bounds, type Point, type Shape } from '@/hatch/hatch'

export type Tool = 'select' | 'pen' | 'rectangle' | 'ellipse' | 'edit'
type Anchor = Point & { handle?: Point }
type Frame = Omit<Bounds, 'x' | 'y'>
type Drag = { start: Point; end: Point; constrained: boolean }

function xy(point: Point) {
  return `${round(point.x)} ${round(point.y)}`
}

function mirror(anchor: Anchor) {
  return anchor.handle
    ? { x: 2 * anchor.x - anchor.handle.x, y: 2 * anchor.y - anchor.handle.y }
    : anchor
}

function segment(previous: Anchor, current: Anchor) {
  return previous.handle || current.handle
    ? ` C ${xy(previous.handle ?? previous)} ${xy(mirror(current))} ${xy(current)}`
    : ` L ${xy(current)}`
}

function penShape(anchors: Anchor[], closed: boolean): Shape {
  const points = anchors.flatMap(anchor => anchor.handle ? [anchor, anchor.handle, mirror(anchor)] : [anchor])
  const x = Math.min(...points.map(point => point.x))
  const y = Math.min(...points.map(point => point.y))
  const width = Math.max(0.1, Math.max(...points.map(point => point.x)) - x)
  const height = Math.max(0.1, Math.max(...points.map(point => point.y)) - y)
  let path = `M ${xy(anchors[0])}`
  for (let index = 1; index < anchors.length; index++) {
    path += segment(anchors[index - 1], anchors[index])
  }
  if (closed) path += segment(anchors[anchors.length - 1], anchors[0]) + ' Z'
  return { path, bounds: { x, y, width, height }, filled: closed }
}

/**
 * Fits a square drag into the frame, including when the drag starts against an edge.
 */
function constrainDrag(start: Point, end: Point, frame: Frame): Point {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const left = dx < 0 || (dx === 0 && start.x === frame.width)
  const up = dy < 0 || (dy === 0 && start.y === frame.height)
  const size = Math.min(
    Math.max(Math.abs(dx), Math.abs(dy)),
    left ? start.x : frame.width - start.x,
    up ? start.y : frame.height - start.y,
  )
  return { x: start.x + (left ? -size : size), y: start.y + (up ? -size : size) }
}

function dragShape(drag: Drag, tool: Tool, frame: Frame): Shape {
  const { start } = drag
  const end = drag.constrained ? constrainDrag(start, drag.end, frame) : drag.end
  const x = round(Math.min(start.x, end.x))
  const y = round(Math.min(start.y, end.y))
  const width = round(Math.abs(start.x - end.x))
  const height = round(Math.abs(start.y - end.y))
  const cx = round(x + width / 2)
  const rx = round(width / 2)
  const ry = round(height / 2)
  const bottom = round(y + height)
  const right = round(x + width)
  const path = tool === 'ellipse'
    ? `M ${cx} ${y} A ${rx} ${ry} 0 1 1 ${cx} ${bottom} A ${rx} ${ry} 0 1 1 ${cx} ${y} Z`
    : `M ${x} ${y} H ${right} V ${bottom} H ${x} Z`
  return { path, bounds: { x, y, width, height }, filled: true }
}

export default function Drawing({ tool, frame, role, shape, onDraw, keyboard }: {
  tool: Tool
  frame: Frame
  role: 'Motif' | 'Artboard'
  shape?: Shape
  onDraw: (shape: Shape) => void
  keyboard: RefObject<((key: string) => boolean) | null>
}) {
  const ref = useRef<SVGSVGElement>(null)
  const active = useRef<number | null>(null)
  const [anchors, setAnchors] = useState<Anchor[]>([])
  const [cursor, setCursor] = useState<Point | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const pen = tool === 'pen'

  function endPath(forceClose = false) {
    const closed = forceClose || role !== 'Motif'
    if (anchors.length < (closed ? 3 : 2)) return false
    onDraw(penShape(anchors, closed))
    setAnchors([])
    setCursor(null)
    return true
  }

  keyboard.current = key => {
    if (key === 'Enter' && pen) return endPath()
    if (key === 'Escape' && (anchors.length || drag)) {
      setAnchors([])
      setCursor(null)
      setDrag(null)
      active.current = null
      return true
    }
    if ((key === 'Backspace' || key === 'Delete') && anchors.length) {
      setAnchors(anchors.slice(0, -1))
      return true
    }
    return false
  }

  function point(event: PointerEvent<SVGSVGElement>) {
    const svg = ref.current!
    const matrix = svg.getScreenCTM()?.inverse()
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix)
    return { x: clamp(p.x, 0, frame.width), y: clamp(p.y, 0, frame.height) }
  }

  function down(event: PointerEvent<SVGSVGElement>) {
    if (tool === 'select' || event.button !== 0 || active.current !== null) return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    const position = point(event)
    const first = anchors[0]
    if (pen && anchors.length >= 3 && Math.hypot(position.x - first.x, position.y - first.y) < (role === 'Motif' ? 8 : 14)) {
      endPath(true)
      return
    }
    if (pen && anchors.length >= 2 && event.detail > 1) {
      endPath()
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    active.current = event.pointerId
    if (pen) {
      setAnchors([...anchors, position])
      setCursor(null)
    } else {
      setDrag({ start: position, end: position, constrained: event.shiftKey })
    }
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const position = point(event)
    if (active.current === event.pointerId) {
      if (pen) {
        setAnchors(previous => {
          const last = previous[previous.length - 1]
          if (!last) return previous
          const handle = Math.hypot(position.x - last.x, position.y - last.y) > 2 ? position : undefined
          return [...previous.slice(0, -1), { ...last, handle }]
        })
      } else {
        setDrag(previous => previous && { ...previous, end: position, constrained: event.shiftKey })
      }
    } else if (pen && anchors.length && active.current === null) {
      setCursor(position)
    }
  }

  function shift(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key === 'Shift') {
      const constrained = event.shiftKey
      setDrag(previous => previous && { ...previous, constrained })
    }
  }

  function up(event: PointerEvent<SVGSVGElement>, cancelled = false) {
    if (active.current !== event.pointerId) return
    active.current = null
    if (cancelled && pen) setAnchors(previous => previous.slice(0, -1))
    if (drag && !cancelled) {
      const replacement = dragShape({ ...drag, end: point(event), constrained: event.shiftKey }, tool, frame)
      if (replacement.bounds.width > 2 && replacement.bounds.height > 2) onDraw(replacement)
    }
    setDrag(null)
  }

  const draft = anchors.length ? penShape(anchors, false) : drag ? dragShape(drag, tool, frame) : null
  const handleSize = role === 'Motif' ? 2 : 4
  return (
    <svg
      ref={ref}
      className={`drawing ${tool === 'select' ? '' : 'drawing-active'}`}
      viewBox={`0 0 ${frame.width} ${frame.height}`}
      aria-label={`${role} drawing area`}
      tabIndex={-1}
      onKeyDown={shift}
      onKeyUp={shift}
      onPointerDown={down}
      onPointerMove={move}
      onPointerLeave={() => setCursor(null)}
      onPointerUp={up}
      onPointerCancel={event => up(event, true)}
    >
      {shape && <path d={shape.path} fill={shape.filled ? '#ded6fb' : 'none'} fillRule="evenodd" stroke={draft ? '#a99ec8' : '#5133bb'} strokeWidth={role === 'Motif' ? 2.25 : 2} strokeLinejoin="round" strokeLinecap="round" opacity={draft ? 0.55 : 1} />}
      {draft && <path d={draft.path} fill={draft.filled ? '#ded6fb' : 'none'} stroke="#593acb" strokeWidth={handleSize / 1.5} />}
      {cursor && anchors.length > 0 && <path d={`M ${xy(anchors[anchors.length - 1])}${segment(anchors[anchors.length - 1], cursor)}`} fill="none" stroke="#856fe1" strokeWidth={handleSize / 2} strokeDasharray={handleSize * 2} />}
      {anchors.map((anchor, index) => (
        <g key={index} fill="white" stroke="#593acb" strokeWidth={handleSize / 2}>
          {anchor.handle && <line x1={mirror(anchor).x} y1={mirror(anchor).y} x2={anchor.handle.x} y2={anchor.handle.y} />}
          {anchor.handle && <circle cx={anchor.handle.x} cy={anchor.handle.y} r={handleSize * 0.7} />}
          <circle cx={anchor.x} cy={anchor.y} r={handleSize * (index === 0 ? 1.5 : 1)} />
        </g>
      ))}
    </svg>
  )
}
