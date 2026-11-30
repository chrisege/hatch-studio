import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Check, Circle, Download, FolderOpen, Maximize, Minus, MousePointer2, PenTool, Plus, Redo2,
  RotateCcw, Save, Shuffle, SlidersHorizontal, Square, Undo2, Waves,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { Slider } from '@/components/ui/slider'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import Drawing, { type Tool } from './Drawing'
import {
  artboard, clamp, defaultProject, exportArtwork, generateHatch, getMotif, modes, motifBoard, motifs,
  motifTransform, parseProject, type Mode, type Project, type Shape, type Variation,
} from './hatch'

type View = 'Preview' | 'Motif' | 'Boundary'
type History = { past: Project[]; current: Project; future: Project[] }
const storageKey = 'hatch-studio.project.v1'
const tools = [
  { id: 'select', name: 'Pointer', shortcut: 'V', icon: MousePointer2 },
  { id: 'pen', name: 'Pen', shortcut: 'P', icon: PenTool },
  { id: 'rectangle', name: 'Rectangle', shortcut: 'R', icon: Square },
  { id: 'ellipse', name: 'Ellipse', shortcut: 'E', icon: Circle },
] as const

function load() {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) return parseProject(saved)
  } catch {
    // Start with the sample if the stored project cannot be read.
  }
  return defaultProject
}

function download(contents: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Range({ label, value, min = 0, max = 100, step = 1, unit = '', onChange, onStart, onEnd }: {
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  unit?: string
  onChange: (value: number) => void
  onStart: () => void
  onEnd: () => void
}) {
  return (
    <div className="range-field">
      <div className="field-line"><span>{label}</span><output>{value}{unit}</output></div>
      <Slider aria-label={label} value={[value]} min={min} max={max} step={step}
        onPointerDownCapture={onStart} onPointerCancel={onEnd} onValueCommit={onEnd}
        onValueChange={([next]) => onChange(next)} />
    </div>
  )
}

function Panel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="inspector-section">
      <div className="section-heading"><h2>{title}</h2>{action}</div>
      {children}
    </section>
  )
}

function MotifIcon({ shape }: { shape: Shape }) {
  return (
    <svg viewBox="-23 -23 46 46" aria-hidden="true">
      <path d={shape.path} transform={motifTransform(shape)} fill={shape.filled ? 'currentColor' : 'none'}
        stroke="currentColor" strokeWidth={Math.max(shape.bounds.width, shape.bounds.height) / 20} strokeLinecap="round" />
    </svg>
  )
}

function Artwork({ project, motif, copies }: {
  project: Project
  motif: Shape
  copies: ReturnType<typeof generateHatch>
}) {
  return (
    <svg className="artwork" viewBox={`0 0 ${artboard.width} ${artboard.height}`} role="img" aria-label="Live hatch artwork">
      <defs>
        <clipPath id="art-boundary"><path d={project.boundary.path} clipRule="evenodd" /></clipPath>
        <path id="art-motif" d={motif.path} transform={motifTransform(motif)} fill={motif.filled ? project.ink : 'none'}
          stroke={project.ink} strokeWidth={project.thickness * Math.max(motif.bounds.width, motif.bounds.height) / 36}
          strokeLinecap="round" strokeLinejoin="round" />
      </defs>
      {project.keepFill && <path d={project.boundary.path} fill={project.paper} fillRule="evenodd" />}
      <g clipPath="url(#art-boundary)">
        {copies.map(copy => <use key={copy.id} href="#art-motif" transform={copy.transform} />)}
      </g>
    </svg>
  )
}

const initialName = 'Violet Current'
const storageNameKey = 'hatch-studio.name'
function loadName() {
  try { return localStorage.getItem(storageNameKey) || initialName } catch { return initialName }
}

export default function App() {
  const [history, setHistory] = useState<History>(() => ({ past: [], current: load(), future: [] }))
  const [name, setName] = useState(loadName)
  const [view, setView] = useState<View>('Preview')
  const [tool, setTool] = useState<Tool>('select')
  const [zoom, setZoom] = useState(100)
  const [notice, setNotice] = useState('')
  const [saved, setSaved] = useState(false)
  const sliderGesture = useRef({ active: false, recorded: false })
  const fileInput = useRef<HTMLInputElement>(null)
  const drawingKeys = useRef<((key: string) => boolean) | null>(null)
  const project = history.current
  const motif = getMotif(project)
  const copies = useMemo(() => generateHatch(project), [project])
  const filename = (name.trim() || 'Untitled').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase()

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(project))
      localStorage.setItem(storageNameKey, name)
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }, [project, name])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3600)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const end = () => { sliderGesture.current.active = false }
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    return () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
  }, [])

  function update(makeNext: (current: Project) => Project, fromSlider = false) {
    const gesture = sliderGesture.current
    const grouped = fromSlider && gesture.active && gesture.recorded
    if (fromSlider && gesture.active) gesture.recorded = true
    setHistory(previous => ({
      past: grouped ? previous.past : [...previous.past.slice(-49), previous.current],
      current: makeNext(previous.current), future: [],
    }))
  }

  function patch(changes: Partial<Project>) {
    update(current => ({ ...current, ...changes }))
  }

  function undo() {
    setHistory(previous => previous.past.length ? {
      past: previous.past.slice(0, -1),
      current: previous.past[previous.past.length - 1],
      future: [previous.current, ...previous.future],
    } : previous)
  }

  function redo() {
    setHistory(previous => previous.future.length ? {
      past: [...previous.past, previous.current],
      current: previous.future[0],
      future: previous.future.slice(1),
    } : previous)
  }

  function switchView(next: View) {
    setView(next)
    setTool('select')
    setZoom(100)
  }

  function chooseTool(next: Tool) {
    if (view === 'Preview' && next !== 'select') {
      setView('Motif')
      setZoom(100)
    }
    setTool(next)
  }

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      const element = event.target as HTMLElement
      const key = event.key.toLowerCase()
      if ((event.metaKey || event.ctrlKey) && (key === 'z' || key === 'y')) {
        if (element.closest('input, textarea, [contenteditable]')) return
        event.preventDefault()
        if (key === 'y' || event.shiftKey) redo()
        else undo()
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (element.closest('input, textarea, button, select, [contenteditable], [role="slider"], [role="option"]')) return
      if (view !== 'Preview' && drawingKeys.current?.(event.key)) {
        event.preventDefault()
        return
      }
      const item = tools.find(item => item.shortcut.toLowerCase() === key)
      if (item) chooseTool(item.id)
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })

  async function openProject(file: File) {
    try {
      const opened = parseProject(await file.text())
      setHistory({ past: [], current: opened, future: [] })
      setName(opened.name ?? (file.name.replace(/(?:\.hatch)?\.json$/i, '').replaceAll('-', ' ') || 'Untitled'))
      switchView('Preview')
      setNotice('Project opened')
    } catch (error) {
      setNotice(error instanceof SyntaxError ? 'Choose a valid Hatch Studio project file.' : (error as Error).message)
    }
  }

  function draw(shape: Shape) {
    if (view === 'Motif') patch({ motif: 'Custom', custom: shape })
    if (view === 'Boundary') patch({ boundary: shape })
  }

  const rangeEvents = {
    onStart: () => { sliderGesture.current = { active: true, recorded: false } },
    onEnd: () => { sliderGesture.current.active = false },
  }

  function parameter(key: 'density' | 'dispersion' | 'direction' | 'thickness', label: string, options: {
    min?: number; max?: number; unit?: string; step?: number
  } = {}) {
    return <Range label={label} value={project[key]} {...options} {...rangeEvents}
      onChange={value => update(current => ({ ...current, [key]: value }), true)} />
  }

  function vary(key: 'scale' | 'rotation', changes: Partial<Variation>, fromSlider = false) {
    update(current => ({ ...current, [key]: { ...current[key], ...changes } }), fromSlider)
  }

  function variation(key: 'scale' | 'rotation', label: string) {
    const setting = project[key]
    const scale = key === 'scale'
    const unit = scale ? '%' : '°'
    return (
      <div className="variation">
        <div className="field-line variation-mode">
          <span>{label}</span>
          <Select value={setting.mode} onValueChange={mode => vary(key, { mode: mode as Mode })}>
            <SelectTrigger aria-label={`${label} variation`} size="sm"><SelectValue /></SelectTrigger>
            <SelectContent>{modes.map(mode => <SelectItem value={mode} key={mode}>{mode}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <Range label={`${label} base`} value={setting.base} min={scale ? 10 : -180} max={scale ? 200 : 180}
          unit={unit} onChange={base => vary(key, { base }, true)} {...rangeEvents} />
        {setting.mode !== 'Constant' && <Range label={`${label} variation amount`} value={setting.amount}
          max={scale ? 200 : 180} unit={unit} onChange={amount => vary(key, { amount }, true)} {...rangeEvents} />}
      </div>
    )
  }

  const frame = view === 'Motif' ? motifBoard : artboard
  const help = view === 'Preview' ? 'SVG artboard'
    : tool === 'pen' ? 'Click for corners, drag for curves. Enter or click the first point to finish.'
    : tool === 'rectangle' || tool === 'ellipse' ? 'Drag on the artboard to draw.'
    : `Choose a drawing tool to replace the ${view.toLowerCase()}.`

  return (
    <div className="studio">
      <header className="app-header">
        <div className="brand"><span className="brand-mark"><Waves size={23} strokeWidth={2.3} /></span>Hatch Studio</div>
        <div className="project-title">
          <span className="title-divider" />
          <Input className="project-name" aria-label="Project name" value={name} maxLength={65} onChange={event => setName(event.target.value)} />
          <span className="save-state" title={saved ? 'Saved in this browser' : 'Local autosave unavailable'}>{saved && <Check size={13} />}{saved ? 'Saved locally' : 'Autosave unavailable'}</span>
        </div>
        <div className="header-actions">
          <input type="file" accept=".json,application/json" hidden ref={fileInput}
            onChange={event => { const file = event.target.files?.[0]; if (file) void openProject(file); event.target.value = '' }} />
          <Button variant="ghost" size="sm" aria-label="Open project" onClick={() => fileInput.current?.click()}>
            <FolderOpen /> <span className="action-text">Open</span>
          </Button>
          <Button variant="ghost" size="sm" aria-label="Save project" onClick={() => {
            download(JSON.stringify({ ...project, name }, null, 2), `${filename}.hatch.json`, 'application/json')
            setNotice('Project file downloaded')
          }}><Save /> <span className="action-text">Save project</span></Button>
          <Button size="sm" onClick={() => {
            download(exportArtwork(project), `${filename}.svg`, 'image/svg+xml')
            setNotice('SVG downloaded')
          }}><Download /> Export SVG</Button>
        </div>
      </header>

      <main className="editor">
        <Tabs className="workspace" aria-label="Workspace" value={view} onValueChange={next => switchView(next as View)}>
          <div className="workspace-header">
            <TabsList aria-label="Artboard view">
              {(['Preview', 'Motif', 'Boundary'] as const).map(tab => <TabsTrigger key={tab} value={tab}>{tab}</TabsTrigger>)}
            </TabsList>
            <div className="history-actions">
              <Button variant="ghost" size="icon" title="Undo (⌘/Ctrl+Z)" aria-label="Undo" disabled={!history.past.length} onClick={undo}><Undo2 /></Button>
              <Button variant="ghost" size="icon" title="Redo (⌘/Ctrl+Shift+Z)" aria-label="Redo" disabled={!history.future.length} onClick={redo}><Redo2 /></Button>
            </div>
          </div>

          <TabsContent className="work-area" value={view} key={view}>
            <div className="tool-rail" aria-label="Drawing tools">
              {tools.map(({ id, name, shortcut, icon: Icon }) => (
                <Button key={id} size="icon" variant="ghost" className="tool-button" aria-label={name}
                  aria-pressed={tool === id} title={`${name} (${shortcut})`} onClick={() => chooseTool(id)}>
                  <Icon />
                </Button>
              ))}
            </div>
            <div className="viewport">
              <div className="stage">
                <div className={cn('artboard', view === 'Motif' && 'motif-board')} style={{
                  '--zoom': zoom / 100, aspectRatio: `${frame.width} / ${frame.height}`,
                } as React.CSSProperties}>
                  {view === 'Preview' ? <Artwork project={project} motif={motif} copies={copies} />
                    : <Drawing key={`${view}-${tool}`} tool={tool} frame={frame} role={view}
                      shape={view === 'Motif' ? motif : project.boundary} onDraw={draw} keyboard={drawingKeys} />}
                </div>
              </div>
            </div>
          </TabsContent>

          <div className="workspace-footer">
            <span className="canvas-help">{view === 'Preview' && <span className="live-dot" />}{help}</span>
            <div className="zoom-actions">
              <Button variant="ghost" size="icon" aria-label="Zoom out" disabled={zoom <= 50} onClick={() => setZoom(clamp(zoom - 25, 50, 200))}><Minus /></Button>
              <span>{zoom}%</span>
              <Button variant="ghost" size="icon" aria-label="Zoom in" disabled={zoom >= 200} onClick={() => setZoom(clamp(zoom + 25, 50, 200))}><Plus /></Button>
              <Button variant="ghost" size="icon" aria-label="Fit artboard" title="Fit artboard" onClick={() => setZoom(100)}><Maximize /></Button>
            </div>
          </div>
        </Tabs>

        <aside className="inspector" aria-label="Hatch settings">
          <div className="inspector-heading">
            <div className="inspector-heading-icon"><SlidersHorizontal size={18} /></div>
            <div><h1>Hatch effects</h1><p>{copies.length.toLocaleString()} instances generated</p></div>
            <Button variant="ghost" size="icon" title="Restore sample settings" aria-label="Restore sample settings" onClick={() => {
              patch({ ...defaultProject, boundary: project.boundary, motif: project.motif, custom: project.custom })
              setNotice('Sample settings restored')
            }}><RotateCcw /></Button>
          </div>

          <Panel title="Source motif">
            <div className="motif-options">
              {Object.entries(motifs).map(([label, shape]) => (
                <Button key={label} variant="outline" className="motif-option" aria-pressed={project.motif === label}
                  onClick={() => patch({ motif: label as keyof typeof motifs })}>
                  <MotifIcon shape={shape} /><span>{label}</span>
                </Button>
              ))}
            </div>
            {project.custom && <Button variant="outline" className="custom-motif" aria-pressed={project.motif === 'Custom'}
              onClick={() => patch({ motif: 'Custom' })}><MotifIcon shape={project.custom} /> Custom motif</Button>}
          </Panel>

          <Panel title="Distribution" action={<Button variant="ghost" size="icon" title="Shuffle seed" aria-label="Shuffle seed"
            onClick={() => { const [seed] = crypto.getRandomValues(new Uint32Array(1)); patch({ seed }) }}><Shuffle /></Button>}>
            {parameter('density', 'Density', { unit: '%' })}
            {parameter('dispersion', 'Dispersion', { unit: '%' })}
          </Panel>

          <Panel title="Transform">
            {variation('scale', 'Scale')}
            {variation('rotation', 'Rotation')}
            {(project.scale.mode !== 'Constant' || project.rotation.mode !== 'Constant') && parameter('direction', 'Variation angle', { max: 360, unit: '°' })}
          </Panel>

          <Panel title="Appearance">
            {parameter('thickness', 'Stroke weight', { min: 0.25, max: 6, step: 0.25, unit: ' px' })}
            <div className="color-controls">
              <label>Ink <input type="color" value={project.ink} onChange={event => patch({ ink: event.target.value })} /></label>
              <label>Fill <input type="color" value={project.paper} disabled={!project.keepFill} onChange={event => patch({ paper: event.target.value })} /></label>
            </div>
            <label className="field-line switch-line">Show boundary fill <Switch checked={project.keepFill} onCheckedChange={keepFill => patch({ keepFill })} /></label>
          </Panel>
        </aside>
      </main>
      {notice && <div className="notice" role="status">{notice}</div>}
    </div>
  )
}
