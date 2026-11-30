import type { CSSProperties, RefObject } from 'react'
import type { PathKit } from 'pathkit-wasm'
import { Maximize, Minus, Plus, Redo2, Undo2 } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import TooltipButton from '@/components/TooltipButton'
import { cn } from '@/lib/utils'
import Artwork from '@/canvas/Artwork'
import Drawing, { type Tool } from '@/canvas/Drawing'
import ShapeEditor from '@/canvas/ShapeEditor'
import { clamp, getMotif, motifBoard, type Shape } from '@/hatch/hatch'
import ShapeLibrary from '@/library/ShapeLibrary'
import type useEditorDocument from './useEditorDocument'
import { tools, type EditorView } from './tools'

export default function Workspace({
  editor, activeView, tool, zoom, setZoom, switchView, chooseTool, editShape, draw, drawingKeys, getGeometry, setNotice,
}: {
  editor: ReturnType<typeof useEditorDocument>
  activeView: EditorView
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
  const { document, selection, selectedShape, editableShape, select, move, commitShape, addShape, registerMotif, canUndo, canRedo, undo, redo } = editor
  const motif = selectedShape ? getMotif(selectedShape.hatch) : undefined
  const frame = activeView === 'Motif' ? motifBoard : document.frame
  const help = tool === 'pen' ? 'Click for corners, drag for curves. Enter to finish.'
    : tool === 'rectangle' || tool === 'ellipse' ? 'Drag to draw. Hold Shift to constrain.'
    : tool === 'edit' ? 'Drag a point or curve handle. Esc returns to Pointer.'
    : activeView === 'Preview' ? 'Double-click to edit points. Drag handles to resize or rotate.'
    : activeView === 'Motif' ? 'Choose a drawing tool to create a new motif.'
    : 'Choose a drawing tool to replace the boundary.'

  return (
    <Tabs className="workspace" aria-label="Workspace" value={activeView} onValueChange={next => switchView(next as EditorView)}>
      <div className="workspace-header">
        <TabsList aria-label="Artboard view">
          {(['Preview', 'Motif', 'Boundary'] as const).map(tab => <TabsTrigger key={tab} value={tab} disabled={tab !== 'Preview' && !selectedShape}>{tab === 'Preview' ? 'Artboard' : tab}</TabsTrigger>)}
        </TabsList>
        <div className="history-actions">
          <ShapeLibrary selected={selectedShape} frame={document.frame} getGeometry={getGeometry}
            onPlace={(entry, position) => {
              addShape(entry.shape, { name: entry.name, position })
              switchView('Preview')
            }}
            onUse={entry => registerMotif(entry.shape, entry.name)} />
          <TooltipButton variant="ghost" size="icon" title="Undo (⌘/Ctrl+Z)" aria-label="Undo" disabled={!canUndo} onClick={undo}><Undo2 /></TooltipButton>
          <TooltipButton variant="ghost" size="icon" title="Redo (⌘/Ctrl+Shift+Z)" aria-label="Redo" disabled={!canRedo} onClick={redo}><Redo2 /></TooltipButton>
        </div>
      </div>

      <TabsContent className="work-area" value={activeView} key={activeView}>
        <div className="tool-rail" aria-label="Drawing tools">
          {tools.map(({ id, name, shortcut, icon: Icon }) => (
            <TooltipButton key={id} size="icon" variant="ghost" className="tool-button" aria-label={name}
              aria-pressed={tool === id} disabled={id === 'edit' && !editableShape} title={`${name} (${shortcut})`} onClick={() => chooseTool(id)}>
              <Icon />
            </TooltipButton>
          ))}
        </div>
        <div className="viewport">
          <div className="stage">
            <div className={cn('artboard', activeView === 'Motif' && 'motif-board')} style={{
              '--zoom': zoom / 100, '--ratio': frame.width / frame.height, aspectRatio: `${frame.width} / ${frame.height}`,
            } as CSSProperties}>
              {activeView === 'Preview' ? <>
                <Artwork frame={frame} items={document.items} selection={selection} interactive={tool === 'select' || tool === 'edit'}
                  movable={tool === 'select'} onSelect={select} onMove={move} onEdit={editShape} />
                {editableShape && (tool === 'select' || tool === 'edit') &&
                  <ShapeEditor key={`${editableShape.id}-${tool}`} item={editableShape} frame={frame} editing={tool === 'edit'}
                    getGeometry={getGeometry} onCommit={commitShape} onError={setNotice} />}
                {tool !== 'select' && tool !== 'edit' && <Drawing key={tool} tool={tool} frame={frame} role="Artboard"
                  onDraw={draw} keyboard={drawingKeys} />}
              </> : <Drawing key={`${activeView}-${tool}-${selectedShape?.id}`} tool={tool} frame={frame} role={activeView}
                shape={activeView === 'Motif' ? motif : selectedShape?.hatch.boundary}
                position={activeView === 'Boundary' ? selectedShape?.position : undefined}
                onDraw={draw} keyboard={drawingKeys} />}
            </div>
          </div>
        </div>
      </TabsContent>

      <div className="workspace-footer">
        <span className="canvas-help">{activeView === 'Preview' && <span className="live-dot" />}{help}</span>
        <div className="zoom-actions">
          <TooltipButton variant="ghost" size="icon" aria-label="Zoom out" disabled={zoom <= 50} onClick={() => setZoom(clamp(zoom - 25, 50, 200))}><Minus /></TooltipButton>
          <span>{zoom}%</span>
          <TooltipButton variant="ghost" size="icon" aria-label="Zoom in" disabled={zoom >= 200} onClick={() => setZoom(clamp(zoom + 25, 50, 200))}><Plus /></TooltipButton>
          <TooltipButton variant="ghost" size="icon" aria-label="Fit artboard" title="Fit artboard" onClick={() => setZoom(100)}><Maximize /></TooltipButton>
        </div>
      </div>
    </Tabs>
  )
}
