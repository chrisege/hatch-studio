/**
 * @file Composes the artboard, motif canvas, tools, and zoom controls and routes transient geometry
 *       into the correct view.
 */

import { useEffect, useRef, type CSSProperties, type RefObject } from 'react'
import type { PathKit } from 'pathkit-wasm'
import { ArrowLeft, Maximize, Minus, Plus, Redo2, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import TooltipButton from '@/components/TooltipButton'
import { cn } from '@/lib/utils'
import Artwork from '@/canvas/Artwork'
import Drawing, { type Tool } from '@/canvas/Drawing'
import ShapeEditor from '@/canvas/ShapeEditor'
import { updateItem } from '@/document/document'
import { previewMotif } from '@/document/motifs'
import { clamp, motifBoard, type Shape } from '@/hatch/hatch'
import type { useColorLibrary } from '@/library/color-library'
import ShapeLibrary from '@/library/ShapeLibrary'
import ArrangeToolbar from './ArrangeToolbar'
import type useArrangement from './useArrangement'
import MotifArtboardPreview from './MotifArtboardPreview'
import MotifCanvas from './MotifCanvas'
import ToolbarPaint from './ToolbarPaint'
import type useEditorDocument from './useEditorDocument'
import type useMotifEditor from './useMotifEditor'
import { tools, type EditorView } from './tools'
import githubMark from './github-mark.svg'

export default function Workspace({
  editor, arrangement, colorLibrary, motif, activeView, roughenedShape, tool, zoom, setZoom, switchView, chooseTool, editShape, draw, drawingKeys, getGeometry, setNotice,
}: {
  editor: ReturnType<typeof useEditorDocument>
  arrangement: ReturnType<typeof useArrangement>
  colorLibrary: ReturnType<typeof useColorLibrary>
  motif: ReturnType<typeof useMotifEditor>
  activeView: EditorView
  roughenedShape?: Shape
  tool: Tool
  zoom: number
  setZoom: (zoom: number) => void
  switchView: (view: EditorView) => void
  chooseTool: (tool: Tool) => void
  editShape: (id: string) => void
  draw: (shape: Shape) => void
  drawingKeys: RefObject<((key: string) => boolean) | null>
  getGeometry: () => Promise<PathKit>
  setNotice: (message: string) => void
}) {
  const { document, selection, selectedShape, editableShape, select, move, commitShape, commitMotif, addShape, registerMotif, canUndo, canRedo, undo, redo } = editor
  const editingMotif = activeView === 'Motif'
  const frame = editingMotif ? motifBoard : document.frame
  const interactive = tool === 'select' || tool === 'edit'
  const help = tool === 'pen' ? 'Click for corners, drag for curves. Enter to finish.'
    : tool === 'rectangle' || tool === 'ellipse' ? 'Drag to draw. Hold Shift to constrain.'
    : tool === 'edit' ? 'Double-click an edge to add a point. Select a point and press Delete to remove it.'
    : 'Double-click to edit points. Drag handles to resize or rotate.'
  let previewItems = document.items
  const motifDraft = roughenedShape ?? motif.draft
  if (selectedShape && editingMotif && motifDraft) {
    previewItems = previewMotif(document.items, selectedShape, motifDraft, editor.channel)
  } else if (selectedShape && roughenedShape) {
    previewItems = updateItem(document.items, selectedShape.id, item => item.kind === 'shape'
      ? { ...item, hatch: { ...item.hatch, boundary: roughenedShape } } : item)
  }
  const motifHeading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { motifHeading.current?.focus({ preventScroll: true }) }, [editingMotif])
  const zoomLabel = editingMotif ? 'Fit motif canvas' : 'Fit artboard'

  return (
    <section className={cn('workspace', editingMotif && 'motif-workspace')} aria-label="Workspace">
      <div className="workspace-header">
        {editingMotif ? <Button size="sm" variant="ghost" onClick={() => switchView('Preview')}>
          <ArrowLeft /> Back to artboard
        </Button> : <h2 className="workspace-name">Artboard</h2>}
        {!editingMotif && editor.chosen.length > 1 && <ArrangeToolbar {...arrangement} />}
        <div className="history-actions">
          <ShapeLibrary selected={selectedShape && editor.selectedHatch && { ...selectedShape, hatch: editor.selectedHatch }} frame={document.frame} getGeometry={getGeometry}
            onPlace={(entry, position) => {
              addShape(entry.shape, { name: entry.name, position })
              switchView('Preview')
            }}
            onUse={entry => {
              registerMotif(entry.shape, entry.name)
              if (editingMotif) switchView('Motif')
            }} />
          <TooltipButton variant="ghost" size="icon" title="Undo (⌘/Ctrl+Z)" aria-label="Undo" disabled={!canUndo} onClick={undo}><Undo2 /></TooltipButton>
          <TooltipButton variant="ghost" size="icon" title="Redo (⌘/Ctrl+Shift+Z)" aria-label="Redo" disabled={!canRedo} onClick={redo}><Redo2 /></TooltipButton>
        </div>
      </div>

      <div className={cn('work-area', editingMotif && 'motif-work-area')} key={activeView}>
        <section className="motif-pane" aria-label={editingMotif ? 'Motif canvas' : undefined}>
          {editingMotif && <h2 ref={motifHeading} tabIndex={-1}>Motif canvas</h2>}
          <div className="work-area">
            <div className="tool-rail" aria-label="Drawing tools">
              {tools.map(({ id, name, shortcut, icon: Icon }) => (
                <TooltipButton key={id} size="icon" variant="ghost" className="tool-button" aria-label={name}
                  aria-pressed={tool === id} disabled={id === 'edit' && !(editingMotif ? motif.selected : editableShape)}
                  title={`${name} (${shortcut})`} onClick={() => chooseTool(id)}>
                  <Icon />
                </TooltipButton>
              ))}
              {selectedShape && <ToolbarPaint key={selectedShape.id} editor={editor} library={colorLibrary} layer={selectedShape}
                motif={editingMotif ? motif : undefined} />}
            </div>
            <div className="viewport">
              <div className="stage">
                <div className={cn('artboard', editingMotif && 'motif-board')} style={{
                  '--zoom': zoom / 100, '--ratio': frame.width / frame.height, aspectRatio: `${frame.width} / ${frame.height}`,
                } as CSSProperties}>
                  {editingMotif ? selectedShape && interactive && <MotifCanvas layer={selectedShape} motif={motif} preview={roughenedShape} tool={tool}
                    getGeometry={getGeometry} onCommit={commitMotif} onEdit={editShape} onError={setNotice} /> : <>
                    <Artwork frame={frame} items={previewItems} interaction={interactive ? {
                      selection, movable: tool === 'select', onSelect: select, onMove: move, onEdit: editShape,
                    } : undefined} />
                    {editableShape && interactive && !roughenedShape && <ShapeEditor key={`${editableShape.id}-${tool}`}
                      shape={editableShape.hatch.boundary} position={editableShape.position} frame={frame} editing={tool === 'edit'}
                      getGeometry={getGeometry} onCommit={next => commitShape(editableShape, next)} onError={setNotice} />}
                  </>}
                  {!interactive && <Drawing key={editingMotif ? `${tool}-${selectedShape?.id}` : tool} tool={tool} frame={frame}
                    role={editingMotif ? 'Motif' : 'Artboard'} shape={editingMotif ? roughenedShape ?? motif.shape : undefined}
                    onDraw={draw} keyboard={drawingKeys} />}
                </div>
              </div>
            </div>
          </div>
        </section>
        {editingMotif && <MotifArtboardPreview frame={document.frame} items={previewItems} />}
      </div>

      <div className="workspace-footer">
        <div className="workspace-credit">
          <span>© 2026 Chris Ege</span>
          <a href="https://github.com/chrisege/hatch-studio" target="_blank" rel="noreferrer"
            aria-label="Hatch Studio on GitHub (opens in a new tab)" title="View repository on GitHub">
            <img src={githubMark} width={16} height={16} alt="" />
          </a>
        </div>
        <span className="canvas-help">{!editingMotif && <span className="live-dot" />}{help}</span>
        <div className="zoom-actions">
          <TooltipButton variant="ghost" size="icon" aria-label="Zoom out" disabled={zoom <= 50} onClick={() => setZoom(clamp(zoom - 25, 50, 200))}><Minus /></TooltipButton>
          <span>{zoom}%</span>
          <TooltipButton variant="ghost" size="icon" aria-label="Zoom in" disabled={zoom >= 200} onClick={() => setZoom(clamp(zoom + 25, 50, 200))}><Plus /></TooltipButton>
          <TooltipButton variant="ghost" size="icon" aria-label={zoomLabel} title={zoomLabel} onClick={() => setZoom(100)}><Maximize /></TooltipButton>
        </div>
      </div>
    </section>
  )
}
