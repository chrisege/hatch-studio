/**
 * @file Handles point editing, resizing, and rotation with temporary previews and committed SVG
 *       paths.
 */

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { PathKit } from 'pathkit-wasm'
import type { Frame } from '@/document/document'
import type { Point, Shape } from '@/hatch/hatch'
import {
  cornerPosition, insertNode, moveNode, readNodes, removeNode, resizeMatrix, rotationMatrix, shapeFromNodes, writeNodes,
  type Corner, type EditablePath, type Matrix, type NodeTarget, type SegmentTarget,
} from './edit-shape'
import PointInsertionTargets from './PointInsertionTargets'

type Handle = { kind: 'node'; target: NodeTarget } | { kind: 'resize'; corner: Corner } | { kind: 'rotate' }
type Gesture = { pointer: number; start: Point; handle: Handle; source: Shape }
type PointEdit = { focus: NodeTarget; preserveBounds?: boolean }
type Preview = { nodes: EditablePath; matrix?: never } | { matrix: Matrix; nodes?: never }

const corners = ['nw', 'ne', 'se', 'sw'] as const
const cornerNames = { nw: 'top left', ne: 'top right', se: 'bottom right', sw: 'bottom left' }
const arrows: Record<string, Point> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } }

export default function ShapeEditor({ shape, position, frame, editing, getGeometry, onCommit, onError, onPreview }: {
  shape: Shape
  position: Point
  frame: Frame
  editing: boolean
  getGeometry: () => Promise<PathKit>
  onCommit: (next: Shape) => void
  onError: (message: string) => void
  onPreview?: (draft: { source: Shape; shape: Shape } | null) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const pending = useRef(false)
  const mounted = useRef(false)
  const nextPointFocus = useRef<NodeTarget | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const [loaded, setLoaded] = useState<{ shape: Shape; nodes: EditablePath; kit: PathKit } | null>(null)
  const [activeNode, setActiveNode] = useState<NodeTarget | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const bounds = shape.bounds
  const loadForPreview = Boolean(onPreview)
  const data = loaded?.shape === shape ? loaded : null
  const handleSize = Math.min(frame.width, frame.height) / 130
  const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
  const rotationHandle = { x: center.x, y: bounds.y - handleSize * 5 }

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    if (!editing && !loadForPreview) return
    let cancelled = false
    void getGeometry().then(kit => {
      if (!cancelled) setLoaded({ shape, nodes: readNodes(shape, kit), kit })
    }).catch(() => {
      if (!cancelled && editing) onError('This shape could not be opened for point editing.')
    })
    return () => { cancelled = true }
  }, [editing, loadForPreview, shape, getGeometry, onError])

  useEffect(() => () => onPreview?.(null), [onPreview])

  useEffect(() => {
    const target = nextPointFocus.current
    if (!target || !data) return
    nextPointFocus.current = null
    svg.current?.querySelector<SVGElement>(`[data-anchor="${target.contour}-${target.anchor}"]`)?.focus({ preventScroll: true })
  }, [data])

  function local(event: Pick<PointerEvent, 'clientX' | 'clientY'>): Point {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.current!.getScreenCTM()?.inverse())
    return { x: p.x - position.x, y: p.y - position.y }
  }

  function start(event: PointerEvent<SVGElement>, handle: Handle) {
    if (event.button !== 0 || gesture.current || pending.current) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.focus({ preventScroll: true })
    if (handle.kind === 'node') setActiveNode(handle.target)
    gesture.current = { pointer: event.pointerId, start: local(event), handle, source: shape }
    svg.current!.setPointerCapture(event.pointerId)
  }

  function draft(handle: Handle, start: Point, end: Point, shift: boolean): Preview {
    const delta = { x: end.x - start.x, y: end.y - start.y }
    if (handle.kind === 'node') return { nodes: moveNode(data!.nodes, handle.target, delta) }
    if (handle.kind === 'resize') return { matrix: resizeMatrix(bounds, handle.corner, delta, shift) }
    return { matrix: rotationMatrix(bounds, start, end, shift) }
  }

  function shapeFor(next: Preview, kit: PathKit) {
    return shapeFromNodes(shape, next.nodes ?? data?.nodes ?? readNodes(shape, kit), kit, next.matrix)
  }

  /**
   * Commits the editable path after asynchronous geometry work, discarding results if the editor
   * unmounts.
   */
  async function apply(next: Preview, pointEdit?: PointEdit) {
    if (pending.current) return
    if (next.matrix?.every((value, index) => Math.abs(value - (index === 0 || index === 3 ? 1 : 0)) < 0.000001)) {
      setPreview(null)
      onPreview?.(null)
      return
    }
    pending.current = true
    try {
      const kit = data?.kit ?? await getGeometry()
      if (!mounted.current) return
      const rebuilt = shapeFor(next, kit)
      const updated = pointEdit?.preserveBounds ? { ...rebuilt, bounds: shape.bounds } : rebuilt
      const loadedNodes = editing ? readNodes(updated, kit) : null
      onCommit(updated)
      if (loadedNodes) setLoaded({ shape: updated, nodes: loadedNodes, kit })
      if (pointEdit) {
        nextPointFocus.current = pointEdit.focus
        setActiveNode(pointEdit.focus)
      }
    } catch (error) {
      if (mounted.current) onError(error instanceof Error ? error.message : 'This shape edit could not be applied.')
    } finally {
      pending.current = false
      if (mounted.current) {
        setPreview(null)
        onPreview?.(null)
      }
    }
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const active = gesture.current
    if (active?.pointer !== event.pointerId || active.source !== shape) return
    const next = draft(active.handle, active.start, local(event), event.shiftKey)
    setPreview(next)
    if (onPreview && data) {
      try { onPreview({ source: shape, shape: shapeFor(next, data.kit) }) } catch { onPreview(null) }
    }
  }

  function finish(event: PointerEvent<SVGSVGElement>, cancel = false) {
    const active = gesture.current
    if (active?.pointer !== event.pointerId) return
    gesture.current = null
    const end = local(event)
    if (cancel || active.source !== shape || Math.hypot(end.x - active.start.x, end.y - active.start.y) < 0.1) {
      setPreview(null)
      onPreview?.(null)
      return
    }
    void apply(draft(active.handle, active.start, end, event.shiftKey))
  }

  function insertPoint(target: SegmentTarget, near?: Point) {
    if (!data || gesture.current) return
    const nodes = insertNode(data.nodes, target, near)
    if (nodes === data.nodes) return
    void apply({ nodes }, { focus: { contour: target.contour, anchor: target.segment + 1, part: 'point' }, preserveBounds: true })
  }

  function deletePoint(event: KeyboardEvent<SVGSVGElement>) {
    if ((event.key !== 'Delete' && event.key !== 'Backspace') || !data || !activeNode || gesture.current) return
    event.preventDefault()
    event.stopPropagation()
    const nodes = removeNode(data.nodes, activeNode)
    if (nodes === data.nodes) return
    const anchor = Math.min(activeNode.anchor, nodes[activeNode.contour].anchors.length - 1)
    void apply({ nodes }, { focus: { ...activeNode, anchor, part: 'point' } })
  }

  function nudge(event: KeyboardEvent<SVGElement>, handle: Handle) {
    const direction = arrows[event.key]
    if (!direction) return
    event.preventDefault()
    event.stopPropagation()
    const step = event.shiftKey ? 10 : 1
    if (handle.kind === 'rotate') {
      const sign = direction.x || direction.y
      const angle = sign * (event.shiftKey ? 15 : 1) * Math.PI / 180
      void apply({ matrix: rotationMatrix(bounds, { x: center.x + 1, y: center.y },
        { x: center.x + Math.cos(angle), y: center.y + Math.sin(angle) }, false) })
      return
    }
    void apply(draft(handle, { x: 0, y: 0 }, { x: step * direction.x, y: step * direction.y }, false))
  }

  function handleEvents(handle: Handle) {
    return { role: 'button', tabIndex: 0, onPointerDown: (event: PointerEvent<SVGElement>) => start(event, handle),
      onKeyDown: (event: KeyboardEvent<SVGElement>) => nudge(event, handle) } as const
  }

  return (
    <svg ref={svg} className="shape-editor" viewBox={`0 0 ${frame.width} ${frame.height}`}
      aria-label={editing ? 'Shape points' : 'Shape transform handles'}
      onPointerMove={move} onPointerUp={event => finish(event)}
      onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)}
      onKeyDown={event => {
        if (event.key === 'Escape' && gesture.current) {
          event.preventDefault()
          event.stopPropagation()
          gesture.current = null
          setPreview(null)
          onPreview?.(null)
        } else if (editing) deletePoint(event)
      }}>
      <g transform={`translate(${position.x} ${position.y})`}>
        {editing && data && !preview && <PointInsertionTargets nodes={data.nodes} local={local} onInsert={insertPoint} />}
        {editing ? (preview?.nodes ?? data?.nodes)?.map(({ anchors }, contour) =>
          anchors.map((node, anchor) => {
            const selected = activeNode?.contour === contour && activeNode?.anchor === anchor
            return (
              <g key={`${contour}-${anchor}`}>
                {selected && (['incoming', 'outgoing'] as const).map(part => {
                  const control = node[part]
                  return control && <g key={part}>
                    <line className="geometry-guide" x1={node.point.x} y1={node.point.y} x2={control.x} y2={control.y} />
                    <circle className="geometry-handle bezier-handle" cx={control.x} cy={control.y} r={handleSize * 0.75}
                      aria-label={`${part === 'incoming' ? 'Incoming' : 'Outgoing'} curve handle`}
                      {...handleEvents({ kind: 'node', target: { contour, anchor, part } })} />
                  </g>
                })}
                <rect data-anchor={`${contour}-${anchor}`} className={`geometry-handle anchor-handle${selected ? ' geometry-selected' : ''}`}
                  x={node.point.x - handleSize} y={node.point.y - handleSize} width={handleSize * 2} height={handleSize * 2}
                  aria-label={`Contour ${contour + 1} point ${anchor + 1}`}
                  onFocus={() => setActiveNode({ contour, anchor, part: 'point' })}
                  {...handleEvents({ kind: 'node', target: { contour, anchor, part: 'point' } })} />
              </g>
            )
          })) : <>
          <rect className="geometry-guide" x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height} />
          <line className="geometry-guide" x1={rotationHandle.x} y1={rotationHandle.y} x2={rotationHandle.x} y2={bounds.y} />
          {corners.map(corner => {
            const p = cornerPosition(bounds, corner)
            return <rect key={corner} className={`geometry-handle resize-${corner}`}
              x={p.x - handleSize} y={p.y - handleSize} width={handleSize * 2} height={handleSize * 2}
              aria-label={`Resize from ${cornerNames[corner]}`} {...handleEvents({ kind: 'resize', corner })} />
          })}
          <circle className="geometry-handle rotate-handle" cx={rotationHandle.x} cy={rotationHandle.y} r={handleSize * 1.15}
            aria-label="Rotate shape" {...handleEvents({ kind: 'rotate' })} />
        </>}
        {preview && <path className="geometry-preview"
          d={preview.nodes ? writeNodes(preview.nodes) : shape.path}
          transform={preview.matrix && `matrix(${preview.matrix.join(' ')})`} fillRule="evenodd" />}
      </g>
    </svg>
  )
}
