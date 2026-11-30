import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Check, Circle, Download, FilePlus2, FolderOpen, Maximize, Minus, MousePointer2, PenTool, Plus, Redo2,
  RotateCcw, Save, Shuffle, SlidersHorizontal, Spline, Square, Undo2, Waves,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import TooltipButton from './TooltipButton'
import { Tooltip } from 'radix-ui'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { Slider } from '@/components/ui/slider'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import Drawing, { type Tool } from './Drawing'
import Artwork from './Artwork'
import ShapeEditor from './ShapeEditor'
import Layers from './Layers'
import ArtboardSettings from './ArtboardSettings'
import ArrangePanel from './ArrangePanel'
import ColorPicker from './ColorPicker'
import { useColorLibrary } from './color-library'
import ShapeLibrary from './ShapeLibrary'
import { artworkMimeType, copyArtwork, pasteArtwork, readArtwork } from './clipboard'
import { alignItems, booleanItems, distributeItems, type Alignment, type Axis, type BooleanOperation } from './arrange'
import {
  createShape, duplicateItem, emptyDocument, exportDocument, groupItems, itemIsVisible, nextMotifName, parseDocument,
  reorderItems, replaceStack, resetHatch, sameMotifShape, sampleDocument, siblingsContaining, translateItem, ungroupItem, updateItem,
  type Item, type ShapeItem, type StudioDocument,
} from './document'

async function loadGeometry() {
  return (await import('./pathkit-browser')).loadPathKit()
}
const newId = () => crypto.randomUUID()
import {
  clamp, defaultProject, generateHatch, getMotif, maxRandomSeed, modes, motifBoard, motifs,
  motifTransform, round, variationLimits, type Hatch, type Mode, type Shape, type Variation,
} from './hatch'

type View = 'Preview' | 'Motif' | 'Boundary'
type Snapshot = { document: StudioDocument; selection: string[] }
type History = { past: Snapshot[]; current: Snapshot; future: Snapshot[] }
const storageKey = 'hatch-studio.project.v2'
const legacyStorageKey = 'hatch-studio.project.v1'

function snapshot(document: StudioDocument): Snapshot {
  return { document, selection: document.items.length ? [document.items[document.items.length - 1].id] : [] }
}
const tools = [
  { id: 'select', name: 'Pointer', shortcut: 'V', icon: MousePointer2 },
  { id: 'pen', name: 'Pen', shortcut: 'P', icon: PenTool },
  { id: 'rectangle', name: 'Rectangle', shortcut: 'R', icon: Square },
  { id: 'ellipse', name: 'Ellipse', shortcut: 'E', icon: Circle },
  { id: 'edit', name: 'Edit points', shortcut: 'A', icon: Spline },
] as const

function load() {
  try {
    const saved = localStorage.getItem(storageKey) ?? localStorage.getItem(legacyStorageKey)
    if (saved) return parseDocument(saved)
  } catch {
    // Start with the sample if the stored project cannot be read.
  }
  return sampleDocument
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
  onChange: (value: number, fromSlider: boolean) => void
  onStart: () => void
  onEnd: () => void
}) {
  const [draft, setDraft] = useState<string | null>(null)

  function commit() {
    if (draft?.trim()) {
      const parsed = Number(draft)
      if (Number.isFinite(parsed)) {
        const next = round(min + Math.round((clamp(parsed, min, max) - min) / step) * step)
        if (next !== value) onChange(next, false)
      }
    }
    setDraft(null)
  }

  return (
    <div className="range-field">
      <div className="field-line">
        <span>{label}</span>
        <div className="range-number">
          <Input type="number" inputMode={step % 1 ? 'decimal' : undefined} aria-label={label}
            min={min} max={max} step={step} value={draft ?? value}
            onChange={event => setDraft(event.target.value)} onBlur={commit}
            onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault()
                commit()
              }
              if (event.key === 'Escape') setDraft(null)
            }} />
          {unit && <span aria-hidden="true">{unit.trim()}</span>}
        </div>
      </div>
      <Slider aria-label={label} value={[value]} min={min} max={max} step={step}
        onPointerDownCapture={onStart} onPointerCancel={onEnd} onValueCommit={onEnd}
        onValueChange={([next]) => onChange(next, true)} />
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
      <path d={shape.path} transform={motifTransform(shape)} fill={shape.filled ? 'currentColor' : 'none'} fillRule="evenodd"
        stroke="currentColor" strokeWidth={Math.max(shape.bounds.width, shape.bounds.height) / 20} strokeLinecap="round" />
    </svg>
  )
}

const initialName = 'Violet Current'
const storageNameKey = 'hatch-studio.name'
function loadName() {
  try { return localStorage.getItem(storageNameKey)?.slice(0, 65) || initialName } catch { return initialName }
}

export default function App({ getGeometry = loadGeometry }: { getGeometry?: typeof loadGeometry } = {}) {
  const [history, setHistory] = useState<History>(() => ({ past: [], current: snapshot(load()), future: [] }))
  const [name, setName] = useState(loadName)
  const [view, setView] = useState<View>('Preview')
  const [tool, setTool] = useState<Tool>('select')
  const [zoom, setZoom] = useState(100)
  const [notice, setNotice] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const colorLibrary = useColorLibrary()
  const sliderGesture = useRef({ active: false, recorded: false })
  const fileInput = useRef<HTMLInputElement>(null)
  const drawingKeys = useRef<((key: string) => boolean) | null>(null)
  const { document, selection } = history.current
  const stack = selection.length ? siblingsContaining(document.items, selection[0]) : undefined
  const selectedIds = new Set(selection)
  const chosen = stack?.filter(item => selectedIds.has(item.id)) ?? []
  const selectedItem = chosen.length === 1 ? chosen[0] : undefined
  const selectedShape = selectedItem?.kind === 'shape' ? selectedItem : undefined
  const customMotifs = document.customMotifs ?? []
  const editableShape = selectedShape && itemIsVisible(document.items, selectedShape.id) ? selectedShape : undefined
  const selectedHatch = selectedShape?.hatch
  const project = selectedHatch ?? defaultProject
  const activeView = selectedShape ? view : 'Preview'
  const activeMotif = project.motif === 'Custom' ? customMotifs.find(entry => entry.id === project.customId) : undefined
  const motif = getMotif(project)
  const strokeVariation = project.strokeVariation ?? { mode: 'Constant', amount: 0 }
  const instanceCount = useMemo(() => selectedHatch && selectedHatch.enabled !== false ? generateHatch(selectedHatch).length : 0, [selectedHatch])
  const filename = (name.trim() || 'Untitled').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase()

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(document))
      localStorage.setItem(storageNameKey, name)
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }, [document, name])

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

  function update(makeNext: (current: StudioDocument) => StudioDocument, fromSlider = false, nextSelection?: string[]) {
    const gesture = sliderGesture.current
    const grouped = fromSlider && gesture.active && gesture.recorded
    if (fromSlider && gesture.active) gesture.recorded = true
    setHistory(previous => {
      const next = makeNext(previous.current.document)
      if (next === previous.current.document) return previous
      return {
        past: grouped ? previous.past : [...previous.past.slice(-49), previous.current],
        current: { document: next, selection: nextSelection ?? previous.current.selection }, future: [],
      }
    })
  }

  function patchShape(change: (item: ShapeItem) => ShapeItem, fromSlider = false) {
    if (!selectedShape) return
    update(current => ({
      ...current,
      items: updateItem(current.items, selectedShape.id, item => item.kind === 'shape' ? change(item) : item),
    }), fromSlider)
  }

  function patch(changes: Partial<Hatch>, fromSlider = false) {
    patchShape(item => ({ ...item, hatch: { ...item.hatch, ...changes } }), fromSlider)
  }

  function changeStack(change: (items: Item[]) => Item[], nextSelection?: string[]) {
    if (!stack) return
    update(current => {
      if (current !== document) return current
      const items = replaceStack(current.items, stack, change)
      return items === current.items ? current : { ...current, items }
    }, false, nextSelection)
  }

  function select(id: string | null, extend: boolean) {
    const next = !id ? [] : !extend || (stack && !stack.some(item => item.id === id)) ? [id]
      : selectedIds.has(id) ? selection.filter(key => key !== id) : [...selection, id]
    setHistory(previous => ({ ...previous, current: { ...previous.current, selection: next } }))
  }

  function move(ids: string[], dx: number, dy: number) {
    update(current => ({
      ...current,
      items: ids.reduce((items, id) => updateItem(items, id, item => translateItem(item, dx, dy)), current.items),
    }))
  }

  function duplicate() {
    const copies = new Map(chosen.map(item => [item.id, duplicateItem(item, newId)]))
    changeStack(items => items.flatMap(item => {
      const copy = copies.get(item.id)
      return copy ? [item, copy] : [item]
    }), [...copies.values()].map(item => item.id))
  }

  function remove() {
    changeStack(items => items.filter(item => !selectedIds.has(item.id)), [])
  }

  function group() {
    if (chosen.length < 2) return
    const id = newId()
    changeStack(items => groupItems(items, selectedIds, id), [id])
  }

  function ungroup() {
    if (selectedItem?.kind !== 'group') return
    changeStack(items => ungroupItem(items, selectedItem.id), selectedItem.children.map(item => item.id))
  }

  const visibleChosen = chosen.filter(item => !item.hidden)
  const shapesForBoolean = chosen.filter((item): item is ShapeItem => item.kind === 'shape' && !item.hidden)
  const booleanCandidates = shapesForBoolean.length === chosen.length ? shapesForBoolean : []

  async function arrange(command: (kit: Awaited<ReturnType<typeof loadGeometry>>) => void) {
    if (busy) return
    setBusy(true)
    try {
      command(await getGeometry())
    } catch {
      setNotice('Unable to complete the vector operation.')
    } finally {
      setBusy(false)
    }
  }

  function applyLayout(items: Item[]) {
    const changes = new Map(items.map(item => [item.id, item]))
    changeStack(siblings => {
      const next = siblings.map(item => changes.get(item.id) ?? item)
      return next.some((item, index) => item !== siblings[index]) ? next : siblings
    })
  }

  function combine(operation: BooleanOperation) {
    void arrange(kit => {
      const result = booleanItems(booleanCandidates, operation, kit, newId)
      if (!result) {
        setNotice('The operation produced no area. The original shapes are still selected.')
        return
      }
      const top = booleanCandidates[booleanCandidates.length - 1]
      changeStack(items => items.flatMap(item => item === top ? [result] : selectedIds.has(item.id) ? [] : [item]), [result.id])
    })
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
    if (next === 'edit') {
      if (!editableShape) return
      setView('Preview')
    }
    setTool(next)
  }

  function editShape(id: string) {
    select(id, false)
    setTool('edit')
  }

  function commitShape(before: ShapeItem, boundary: Shape) {
    update(current => {
      const items = updateItem(current.items, before.id, item => {
        if (item.kind !== 'shape' || item.hatch.boundary !== before.hatch.boundary || item.position !== before.position) return item
        return { ...item, hatch: { ...item.hatch, boundary } }
      })
      return items === current.items ? current : { ...current, items }
    })
  }

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      const element = event.target as Element
      const key = event.key.toLowerCase()
      if ((event.metaKey || event.ctrlKey) && (key === 'z' || key === 'y')) {
        if (element?.closest?.('input, textarea, [contenteditable]')) return
        event.preventDefault()
        if (key === 'y' || event.shiftKey) redo()
        else undo()
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (element?.closest?.('input, textarea, button, select, [contenteditable], [role="slider"], [role="option"]')) return
      if (tool !== 'edit' && (activeView !== 'Preview' || tool !== 'select') && drawingKeys.current?.(event.key)) {
        event.preventDefault()
        return
      }
      if (key === 'escape' && tool === 'edit') {
        setTool('select')
        return
      }
      if (tool !== 'edit' && selection.length && (key === 'backspace' || key === 'delete')) {
        event.preventDefault()
        remove()
        return
      }
      const direction = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key]
      if (activeView === 'Preview' && tool === 'select' && selection.length && direction) {
        event.preventDefault()
        const step = event.shiftKey ? 10 : 1
        move(selection, direction[0] * step, direction[1] * step)
        return
      }
      const item = tools.find(item => item.shortcut.toLowerCase() === key)
      if (item) chooseTool(item.id)
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })

  useEffect(() => {
    function nativeClipboard(event: ClipboardEvent) {
      const target = event.target as Element | null
      return event.defaultPrevented || target?.closest?.('input, textarea, select, [contenteditable], [role="dialog"]')
    }

    function copy(event: ClipboardEvent) {
      if (nativeClipboard(event) || !chosen.length || !event.clipboardData || window.getSelection()?.toString()) return
      const payload = copyArtwork(document, chosen)
      event.clipboardData.setData('text/plain', payload)
      event.clipboardData.setData(artworkMimeType, payload)
      event.preventDefault()
    }

    function paste(event: ClipboardEvent) {
      if (nativeClipboard(event) || !event.clipboardData) return
      const source = readArtwork(event.clipboardData.getData(artworkMimeType))
        ?? readArtwork(event.clipboardData.getData('text/plain'))
      if (!source) return
      const result = pasteArtwork(document, source, stack ?? document.items, newId)
      event.preventDefault()
      update(current => current === document ? result.document : current, false, result.selection)
      switchView('Preview')
    }

    window.addEventListener('copy', copy)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('copy', copy)
      window.removeEventListener('paste', paste)
    }
  })

  async function openProject(file: File) {
    try {
      const opened = parseDocument(await file.text())
      setHistory({ past: [], current: snapshot(opened), future: [] })
      setName(opened.name ?? (file.name.replace(/(?:\.hatch)?\.json$/i, '').replaceAll('-', ' ').slice(0, 65) || 'Untitled'))
      switchView('Preview')
      setNotice('Project opened')
    } catch (error) {
      setNotice(error instanceof SyntaxError ? 'Choose a valid Hatch Studio project file.' : (error as Error).message)
    }
  }

  function registerMotif(shape: Shape, libraryName?: string) {
    if (!selectedShape) return
    const selectedId = selectedShape.id
    const id = newId()
    update(current => {
      const collection = current.customMotifs ?? []
      const reused = libraryName && collection.find(entry => sameMotifShape(entry.shape, shape))
      const entry = reused || { id, name: libraryName || nextMotifName(collection), shape }
      const items = updateItem(current.items, selectedId, item => item.kind === 'shape'
        ? { ...item, hatch: { ...item.hatch, motif: 'Custom', custom: entry.shape, customId: entry.id } } : item)
      return items === current.items ? current : {
        ...current, items, customMotifs: reused ? collection : [...collection, entry],
      }
    })
  }

  function draw(shape: Shape) {
    if (activeView === 'Motif') {
      registerMotif(shape)
    } else if (activeView === 'Boundary') {
      patchShape(item => ({ ...item, position: { x: 0, y: 0 }, hatch: { ...item.hatch, boundary: shape } }))
    } else {
      const id = newId()
      update(current => {
        const names = new Set<string>()
        function collect(items: Item[]) {
          for (const item of items) {
            names.add(item.name)
            if (item.kind === 'group') collect(item.children)
          }
        }
        collect(current.items)
        let index = 1
        while (names.has(`Shape ${index}`)) index++
        return { ...current, items: [...current.items, createShape(id, `Shape ${index}`, shape)] }
      }, false, [id])
    }
  }

  const rangeEvents = {
    onStart: () => { sliderGesture.current = { active: true, recorded: false } },
    onEnd: () => { sliderGesture.current.active = false },
  }

  function parameter(key: 'density' | 'dispersion' | 'direction' | 'thickness', label: string, options: {
    min?: number; max?: number; unit?: string; step?: number
  }) {
    return <Range label={label} value={project[key]} {...options} {...rangeEvents}
      onChange={(value, fromSlider) => patch({ [key]: value }, fromSlider)} />
  }

  function vary(key: 'scale' | 'rotation', changes: Partial<Variation>, fromSlider = false) {
    patch({ [key]: { ...project[key], ...changes } }, fromSlider)
  }

  function randomSeedRange(label: string, value: number | undefined, onChange: (seed: number, fromSlider: boolean) => void) {
    return <Range label={`${label} random seed`} value={value ?? 0} max={maxRandomSeed} onChange={onChange} {...rangeEvents} />
  }

  function variation(key: 'scale' | 'rotation', label: string) {
    const setting = project[key]
    const { min, max, maxAmount } = variationLimits[key]
    const unit = key === 'scale' ? '%' : '°'
    return (
      <div className="variation">
        <div className="field-line variation-mode">
          <span>{label}</span>
          <Select value={setting.mode} onValueChange={mode => vary(key, { mode: mode as Mode })}>
            <SelectTrigger aria-label={`${label} variation`} size="sm"><SelectValue /></SelectTrigger>
            <SelectContent>{modes.map(mode => <SelectItem value={mode} key={mode}>{mode}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <Range label={`${label} base`} value={setting.base} min={min} max={max}
          unit={unit} onChange={(base, fromSlider) => vary(key, { base }, fromSlider)} {...rangeEvents} />
        {setting.mode !== 'Constant' && <Range label={`${label} variation amount`} value={setting.amount}
          max={maxAmount} unit={unit} onChange={(amount, fromSlider) => vary(key, { amount }, fromSlider)} {...rangeEvents} />}
        {setting.mode === 'Random' && randomSeedRange(label, setting.randomSeed,
          (randomSeed, fromSlider) => vary(key, { randomSeed }, fromSlider))}
      </div>
    )
  }

  const frame = activeView === 'Motif' ? motifBoard : document.frame
  const help = tool === 'pen' ? 'Click for corners, drag for curves. Enter to finish.'
    : tool === 'rectangle' || tool === 'ellipse' ? 'Drag to draw. Hold Shift to constrain.'
    : tool === 'edit' ? 'Drag a point or curve handle. Esc returns to Pointer.'
    : activeView === 'Preview' ? 'Double-click to edit points. Drag handles to resize or rotate.'
    : activeView === 'Motif' ? 'Choose a drawing tool to create a new motif.'
    : 'Choose a drawing tool to replace the boundary.'


  return (
    <Tooltip.Provider delayDuration={300}><div className="studio">
      <header className="app-header">
        <div className="brand"><span className="brand-mark"><Waves size={23} strokeWidth={2.3} /></span>Hatch Studio</div>
        <div className="project-title">
          <span className="title-divider" />
          <Input className="project-name" aria-label="Project name" value={name} maxLength={65} onChange={event => setName(event.target.value)} />
          <span className="save-state" title={saved ? 'Saved in this browser' : 'Local autosave unavailable'}>{saved && <Check size={13} />}{saved ? 'Saved locally' : 'Autosave unavailable'}</span>
        </div>
        <div className="header-actions">
          <TooltipButton variant="ghost" size="sm" aria-label="New project" title="New project" onClick={() => {
            update(() => emptyDocument, false, [])
            setName('Untitled')
            switchView('Preview')
          }}><FilePlus2 /><span className="action-text">New</span></TooltipButton>
          <input type="file" accept=".json,application/json" hidden ref={fileInput}
            onChange={event => { const file = event.target.files?.[0]; if (file) void openProject(file); event.target.value = '' }} />
          <TooltipButton variant="ghost" size="sm" aria-label="Open project" onClick={() => fileInput.current?.click()}>
            <FolderOpen /> <span className="action-text">Open</span>
          </TooltipButton>
          <TooltipButton variant="ghost" size="sm" aria-label="Save project" onClick={() => {
            download(JSON.stringify({ ...document, name }, null, 2), `${filename}.hatch.json`, 'application/json')
            setNotice('Project file downloaded')
          }}><Save /> <span className="action-text">Save project</span></TooltipButton>
          <Button size="sm" onClick={() => {
            download(exportDocument(document), `${filename}.svg`, 'image/svg+xml')
            setNotice('SVG downloaded')
          }}><Download /> Export SVG</Button>
        </div>
      </header>

      <main className="editor">
        <Tabs className="workspace" aria-label="Workspace" value={activeView} onValueChange={next => switchView(next as View)}>
          <div className="workspace-header">
            <TabsList aria-label="Artboard view">
              {(['Preview', 'Motif', 'Boundary'] as const).map(tab => <TabsTrigger key={tab} value={tab} disabled={tab !== 'Preview' && !selectedShape}>{tab === 'Preview' ? 'Artboard' : tab}</TabsTrigger>)}
            </TabsList>
            <div className="history-actions">
              <ShapeLibrary selected={selectedShape} frame={document.frame} getGeometry={getGeometry}
                onPlace={(entry, position) => {
                  const id = newId()
                  update(current => ({
                    ...current, items: [...current.items, { ...createShape(id, entry.name, entry.shape), position }],
                  }), false, [id])
                  switchView('Preview')
                }}
                onUse={entry => registerMotif(entry.shape, entry.name)} />
              <TooltipButton variant="ghost" size="icon" title="Undo (⌘/Ctrl+Z)" aria-label="Undo" disabled={!history.past.length} onClick={undo}><Undo2 /></TooltipButton>
              <TooltipButton variant="ghost" size="icon" title="Redo (⌘/Ctrl+Shift+Z)" aria-label="Redo" disabled={!history.future.length} onClick={redo}><Redo2 /></TooltipButton>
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
                } as React.CSSProperties}>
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

        <aside className="inspector" aria-label="Inspector">
          <ArtboardSettings frame={document.frame} onResize={frame => update(current => (
            frame.width === current.frame.width && frame.height === current.frame.height ? current : { ...current, frame }
          ))} />
          <Layers items={document.items} selected={selection} onSelect={select}
            onVisibility={id => update(current => ({ ...current, items: updateItem(current.items, id, item => ({ ...item, hidden: !item.hidden })) }))}
            onDuplicate={duplicate} onDelete={remove} onGroup={group} onUngroup={ungroup}
            onOrder={direction => changeStack(items => reorderItems(items, selectedIds, direction))}
            canGroup={chosen.length > 1} canUngroup={selectedItem?.kind === 'group'}
            canRaise={Boolean(stack && reorderItems(stack, selectedIds, 1) !== stack)}
            canLower={Boolean(stack && reorderItems(stack, selectedIds, -1) !== stack)} />
          {selectedItem && <label className="layer-name">Layer name
            <Input key={selectedItem.id + selectedItem.name} aria-label="Layer name" defaultValue={selectedItem.name} maxLength={65}
              onBlur={event => {
                const name = event.target.value.trim()
                if (!name) event.target.value = selectedItem.name
                else if (name !== selectedItem.name) update(current => ({
                  ...current, items: updateItem(current.items, selectedItem.id, item => ({ ...item, name })),
                }))
              }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
          </label>}
          <ArrangePanel count={visibleChosen.length} shapeCount={booleanCandidates.length} busy={busy}
            onAlign={(axis: Axis, alignment: Alignment, toArtboard: boolean) => void arrange(kit =>
              applyLayout(alignItems(visibleChosen, axis, alignment, toArtboard ? document.frame : null, kit)))}
            onDistribute={(axis, mode) => void arrange(kit => applyLayout(distributeItems(visibleChosen, axis, mode, kit)))}
            onBoolean={combine}
            onStack={direction => changeStack(items => {
              const rest = items.filter(item => !selectedIds.has(item.id))
              const next = direction === 'front' ? [...rest, ...chosen] : [...chosen, ...rest]
              return next.some((item, index) => item !== items[index]) ? next : items
            })} />
          {selectedShape ? <div key={selectedShape.id} aria-label="Hatch settings">
            <div className="inspector-heading">
              <div className="inspector-heading-icon"><SlidersHorizontal size={18} /></div>
              <div><h1>Hatch effects</h1><p>{instanceCount.toLocaleString()} instances generated</p></div>
              <TooltipButton variant="ghost" size="icon" title="Restore sample settings" aria-label="Restore sample settings" onClick={() => {
                patchShape(item => ({ ...item, hatch: resetHatch(item.hatch) }))
                setNotice('Sample settings restored')
              }}><RotateCcw /></TooltipButton>
            </div>

            <label className="field-line hatch-switch">Show hatch <Switch checked={project.enabled !== false}
              onCheckedChange={enabled => patch({ enabled })} /></label>

            <Panel title="Source motif">
              <div className="motif-options">
                {Object.entries(motifs).map(([label, shape]) => (
                  <Button key={label} variant="outline" className="motif-option" aria-pressed={project.motif === label}
                    onClick={() => patch({ motif: label as keyof typeof motifs })}>
                    <MotifIcon shape={shape} /><span>{label}</span>
                  </Button>
                ))}
              </div>
              <div className="project-motifs">
                <div className="field-line">
                  <span>Custom motifs</span>
                  <Button size="xs" variant="outline" onClick={() => { switchView('Motif'); setTool('pen') }}>
                    <Plus /> Draw motif
                  </Button>
                </div>
                {customMotifs.length > 0 && <div className="project-motif-list">
                  {customMotifs.map(entry => <Button key={entry.id} variant="outline" className="custom-motif"
                    aria-pressed={activeMotif?.id === entry.id} title={entry.name}
                    onClick={() => patch({ motif: 'Custom', custom: entry.shape, customId: entry.id })}>
                    <MotifIcon shape={entry.shape} /><span>{entry.name}</span>
                  </Button>)}
                </div>}
                {activeMotif && <label className="field-line project-motif-name">
                  <span>Motif name</span>
                  <Input key={activeMotif.id + activeMotif.name} aria-label="Motif name" defaultValue={activeMotif.name} maxLength={65}
                    onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
                    onBlur={event => {
                      const name = event.target.value.trim()
                      event.target.value = name || activeMotif.name
                      if (name && name !== activeMotif.name) update(current => ({
                        ...current, customMotifs: current.customMotifs?.map(entry => entry.id === activeMotif.id ? { ...entry, name } : entry),
                      }))
                    }} />
                </label>}
              </div>
            </Panel>

            <Panel title="Distribution" action={<TooltipButton variant="ghost" size="icon" title="Shuffle seed" aria-label="Shuffle seed"
              onClick={() => { const [seed] = crypto.getRandomValues(new Uint32Array(1)); patch({ seed }) }}><Shuffle /></TooltipButton>}>
              {parameter('density', 'Density', { unit: '%' })}
              {parameter('dispersion', 'Dispersion', { unit: '%' })}
            </Panel>

            <Panel title="Transform">
              {variation('scale', 'Scale')}
              {variation('rotation', 'Rotation')}
              {(project.scale.mode !== 'Constant' || project.rotation.mode !== 'Constant' || strokeVariation.mode !== 'Constant') && parameter('direction', 'Variation angle', { max: 360, unit: '°' })}
            </Panel>

            <Panel title="Appearance">
              {parameter('thickness', 'Stroke weight', { ...variationLimits.stroke, step: 0.25, unit: ' px' })}
              <div className="variation stroke-variation">
                <div className="field-line variation-mode">
                  <span>Stroke variation</span>
                  <Select value={strokeVariation.mode} onValueChange={mode => patch({
                    strokeVariation: { ...strokeVariation, mode: mode as Mode },
                  })}>
                    <SelectTrigger aria-label="Stroke variation" size="sm"><SelectValue /></SelectTrigger>
                    <SelectContent>{modes.map(mode => <SelectItem value={mode} key={mode}>{mode}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                {strokeVariation.mode !== 'Constant' && <Range label="Stroke variation amount" value={strokeVariation.amount}
                  max={variationLimits.stroke.maxAmount} step={0.25} unit="px"
                  onChange={(amount, fromSlider) => patch({ strokeVariation: { ...strokeVariation, amount } }, fromSlider)}
                  {...rangeEvents} />}
                {strokeVariation.mode === 'Random' && randomSeedRange('Stroke', strokeVariation.randomSeed,
                  (randomSeed, fromSlider) => patch({ strokeVariation: { ...strokeVariation, randomSeed } }, fromSlider))}
              </div>
              <div className="color-controls">
                <ColorPicker key={selectedShape.id + '-ink'} label="Ink" value={project.ink} library={colorLibrary} onChange={ink => patch({ ink })} />
                <ColorPicker key={selectedShape.id + '-fill'} label="Fill" value={project.paper} library={colorLibrary} disabled={!project.keepFill} onChange={paper => patch({ paper })} />
              </div>
              <label className="field-line switch-line">Show boundary fill <Switch checked={project.keepFill} onCheckedChange={keepFill => patch({ keepFill })} /></label>
            </Panel>
          </div> : <p className="inspector-empty">Select a shape to edit its hatch effects.</p>}
        </aside>
      </main>
      {notice && <div className="notice" role="status">{notice}</div>}
    </div></Tooltip.Provider>
  )
}
