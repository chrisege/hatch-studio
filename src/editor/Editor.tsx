import { useEffect, useRef, useState } from 'react'
import type { PathKit } from 'pathkit-wasm'
import type { Tool } from '@/canvas/Drawing'
import type { Shape } from '@/hatch/hatch'
import EditorSidebar from './EditorSidebar'
import ProjectHeader from './ProjectHeader'
import Workspace from './Workspace'
import useArrangement from './useArrangement'
import useEditorDocument from './useEditorDocument'
import useEditorInput from './useEditorInput'
import useProjectFiles from './useProjectFiles'
import type { EditorView } from './tools'

async function loadGeometry() {
  return (await import('@/geometry/pathkit-browser')).loadPathKit()
}

export type EditorProps = { getGeometry?: () => Promise<PathKit> }

export default function Editor({ getGeometry = loadGeometry }: EditorProps) {
  const editor = useEditorDocument()
  const [view, setView] = useState<EditorView>('Preview')
  const [tool, setTool] = useState<Tool>('select')
  const [zoom, setZoom] = useState(100)
  const [notice, setNotice] = useState('')
  const drawingKeys = useRef<((key: string) => boolean) | null>(null)
  const activeView = editor.selectedShape ? view : 'Preview'
  const files = useProjectFiles(editor.document, editor.replace, editor.update, () => switchView('Preview'), setNotice)
  const arrangement = useArrangement(editor, getGeometry, setNotice)
  useEditorInput(editor, { activeView, tool, chooseTool, switchView, drawingKeys })

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3600)
    return () => window.clearTimeout(timer)
  }, [notice])

  function switchView(next: EditorView) {
    setView(next)
    setTool('select')
    setZoom(100)
  }

  function chooseTool(next: Tool) {
    if (next === 'edit') {
      if (!editor.editableShape) return
      setView('Preview')
    }
    setTool(next)
  }

  function editShape(id: string) {
    editor.select(id, false)
    setTool('edit')
  }

  function draw(shape: Shape) {
    if (activeView === 'Motif') editor.registerMotif(shape)
    else if (activeView === 'Boundary') {
      editor.patchShape(item => ({ ...item, position: { x: 0, y: 0 }, hatch: { ...item.hatch, boundary: shape } }))
    } else editor.addShape(shape)
  }

  return (
    <div className="studio">
      <ProjectHeader {...files} />
      <main className="editor">
        <Workspace editor={editor} activeView={activeView} tool={tool} zoom={zoom} setZoom={setZoom}
          switchView={switchView} chooseTool={chooseTool} editShape={editShape} draw={draw}
          drawingKeys={drawingKeys} getGeometry={getGeometry} setNotice={setNotice} />
        <EditorSidebar editor={editor} arrangement={arrangement} notify={setNotice}
          drawMotif={() => { switchView('Motif'); setTool('pen') }} />
      </main>
      {notice && <div className="notice" role="status">{notice}</div>}
    </div>
  )
}
