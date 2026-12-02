/**
 * @file Connects editor state to the workspace and inspector and scopes temporary previews to the
 *       current target.
 */

import { useEffect, useRef, useState } from 'react'
import type { PathKit } from 'pathkit-wasm'
import { useColorLibrary } from '@/library/color-library'
import type { RoughenPreview } from '@/canvas/RoughenPath'
import type { Tool } from '@/canvas/Drawing'
import type { HatchChannel, Shape } from '@/hatch/hatch'
import EditorSidebar from './EditorSidebar'
import MotifInspector from './MotifInspector'
import ProjectHeader from './ProjectHeader'
import Workspace from './Workspace'
import useArrangement from './useArrangement'
import useEditorDocument from './useEditorDocument'
import useEditorInput from './useEditorInput'
import useProjectFiles, { loadProject } from './useProjectFiles'
import useMotifEditor from './useMotifEditor'
import type { EditorView } from './tools'

async function loadGeometry() {
  return (await import('@/geometry/pathkit-browser')).loadPathKit()
}

export type EditorProps = { getGeometry?: () => Promise<PathKit> }

export default function Editor({ getGeometry = loadGeometry }: EditorProps) {
  const [hatchChannel, setHatchChannel] = useState<HatchChannel>('fill')
  const [initialProject] = useState(loadProject)
  const editor = useEditorDocument(initialProject.document, hatchChannel)
  const colorLibrary = useColorLibrary()
  const [view, setView] = useState<EditorView>('Preview')
  const [tool, setTool] = useState<Tool>('select')
  const [zoom, setZoom] = useState(100)
  const [notice, setNotice] = useState('')
  const [roughenPreview, setRoughenPreview] = useState<RoughenPreview | null>(null)
  const drawingKeys = useRef<((key: string) => boolean) | null>(null)
  const activeView = editor.selectedShape ? view : 'Preview'
  const motif = useMotifEditor(editor, getGeometry, setNotice)
  const roughenTarget = `${activeView}:${editor.selectedShape?.id ?? ''}:${activeView === 'Motif' ? editor.channel : ''}`
  const roughenSource = activeView === 'Motif' ? motif.shape : editor.selectedShape?.hatch.boundary
  const roughenedShape = roughenPreview?.target === roughenTarget && roughenPreview.source === roughenSource
    ? roughenPreview.shape : undefined
  const files = useProjectFiles(editor.document, initialProject.name, editor.replace, editor.update, () => { setHatchChannel('fill'); switchView('Preview') }, setNotice)
  const arrangement = useArrangement(editor, getGeometry, setNotice)
  useEditorInput(editor, { activeView, tool, chooseTool, switchView, drawingKeys, motif })

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3600)
    return () => window.clearTimeout(timer)
  }, [notice])

  function switchView(next: EditorView) {
    motif.select(true)
    motif.setDraft(null)
    setView(next)
    setTool('select')
    setZoom(100)
  }

  function chooseTool(next: Tool) {
    if (next === 'edit' && !(activeView === 'Motif' ? motif.selected : editor.editableShape)) return
    setTool(next)
  }

  function editShape(id: string) {
    if (activeView === 'Motif') motif.select(true)
    else editor.select(id, false)
    setTool('edit')
  }

  function draw(shape: Shape) {
    if (activeView === 'Motif') editor.registerMotif(shape)
    else editor.addShape(shape)
  }

  function drawMotif() {
    switchView('Motif')
    setTool('pen')
  }

  return (
    <div className="studio">
      <ProjectHeader {...files} />
      <main className="editor">
        <Workspace editor={editor} arrangement={arrangement} colorLibrary={colorLibrary} motif={motif} activeView={activeView} roughenedShape={roughenedShape} tool={tool} zoom={zoom} setZoom={setZoom}
          switchView={switchView} chooseTool={chooseTool} editShape={editShape} draw={draw}
          drawingKeys={drawingKeys} getGeometry={getGeometry} setNotice={setNotice} />
        {activeView === 'Motif' && editor.selectedShape ?
          <MotifInspector layer={editor.selectedShape} editor={editor} colorLibrary={colorLibrary} drawMotif={drawMotif}
            getGeometry={getGeometry} roughenTarget={roughenTarget} onRoughenPreview={setRoughenPreview} centerMotif={motif.center} onPick={() => { motif.select(true); setTool('select') }} /> :
          <EditorSidebar editor={editor} colorLibrary={colorLibrary} setHatchChannel={setHatchChannel} getGeometry={getGeometry} notify={setNotice} roughenTarget={roughenTarget} onRoughenPreview={setRoughenPreview}
            drawMotif={drawMotif} editMotif={() => switchView('Motif')} />}
      </main>
      {notice && <div className="notice" role="status">{notice}</div>}
    </div>
  )
}
