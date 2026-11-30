import { useState } from 'react'
import { BookmarkPlus, LibraryBig, Plus, Trash2, Waves, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import type { PathKit } from 'pathkit-wasm'
import { Button } from '@/components/ui/button'
import TooltipButton from './TooltipButton'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { type Frame, type ShapeItem } from './document'
import { motifBoard, type Shape } from './hatch'
import { fitShape, libraryPosition, libraryStorageKey, readLibrary, starterShapes, type LibraryShape } from './shape-library'

function Thumbnail({ shape }: { shape: Shape }) {
  const { x, y, width, height } = shape.bounds
  const padding = Math.max(width, height) / 10
  return (
    <svg viewBox={`${x - padding} ${y - padding} ${width + padding * 2} ${height + padding * 2}`} aria-hidden="true">
      <path d={shape.path} fill={shape.filled ? 'currentColor' : 'none'} fillRule="evenodd"
        stroke="currentColor" strokeWidth={shape.filled ? 0 : 1.6} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export default function ShapeLibrary({ selected, frame, getGeometry, onPlace, onUse }: {
  selected?: ShapeItem
  frame: Frame
  getGeometry: () => Promise<PathKit>
  onPlace: (entry: LibraryShape, position: { x: number; y: number }) => void
  onUse: (entry: LibraryShape) => void
}) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState('starter')
  const [activeId, setActiveId] = useState(starterShapes[0].id)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [name, setName] = useState('')
  const [custom, setCustom] = useState(() => {
    try { return readLibrary(localStorage.getItem(libraryStorageKey)) } catch { return [] }
  })

  const entries = tab === 'starter' ? starterShapes : custom
  const active = entries.find(entry => entry.id === activeId) ?? entries[0]

  function store(entries: LibraryShape[]) {
    setCustom(entries)
    try {
      localStorage.setItem(libraryStorageKey, JSON.stringify(entries))
      setStatus('')
    } catch {
      setStatus('Browser storage is unavailable. Library changes are available for this session.')
    }
  }

  async function saveShape(shape: Shape, fallbackName: string) {
    setBusy(true)
    try {
      const fitted = fitShape(shape, motifBoard, await getGeometry())
      const entry = { id: crypto.randomUUID(), name: (name.trim() || fallbackName).slice(0, 65), shape: fitted }
      store([...custom, entry])
      setActiveId(entry.id)
      setTab('saved')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Unable to save this shape.')
    } finally {
      setBusy(false)
    }
  }

  async function place(entry: LibraryShape) {
    setBusy(true)
    try {
      const { bounds } = entry.shape
      const shape = bounds.width > frame.width * 0.84 || bounds.height > frame.height * 0.84
        ? fitShape(entry.shape, frame, await getGeometry()) : entry.shape
      onPlace({ ...entry, shape }, libraryPosition(shape, frame))
      setOpen(false)
    } catch {
      setStatus('Unable to place this shape on the artboard.')
    } finally {
      setBusy(false)
    }
  }

  function cards(items: LibraryShape[], empty = false) {
    if (empty) return <p className="library-empty">Save a boundary or custom motif to build your collection.</p>
    return (
      <div className="library-grid">
        {items.map(entry => (
          <Button key={entry.id} variant="outline" className="library-card" aria-pressed={entry.id === active?.id}
            onClick={() => setActiveId(entry.id)} disabled={busy}>
            <Thumbnail shape={entry.shape} /><span>{entry.name}</span>
          </Button>
        ))}
      </div>
    )
  }

  return (
    <Dialog.Root open={open} onOpenChange={next => {
      setOpen(next)
      if (next) setName('')
    }}>
      <Dialog.Trigger asChild>
        <TooltipButton size="sm" variant="ghost" aria-label="Shape library" title="Shape library" className="library-trigger">
          <LibraryBig /><span>Library</span>
        </TooltipButton>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="library-overlay" />
        <Dialog.Content className="library-dialog">
          <div className="library-header">
            <Dialog.Title>Shape Library</Dialog.Title>
            <Dialog.Close asChild><TooltipButton size="icon-sm" variant="ghost" aria-label="Close shape library"><X /></TooltipButton></Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">Choose a shape to place on the artboard or use as the selected layer’s motif.</Dialog.Description>
          <Tabs value={tab} onValueChange={setTab}>
            <div className="library-tabs">
              <TabsList aria-label="Shape collections">
                <TabsTrigger value="starter">Starter shapes</TabsTrigger>
                <TabsTrigger value="saved">My shapes</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="starter" className="library-content">{cards(starterShapes)}</TabsContent>
            <TabsContent value="saved" className="library-content">{cards(custom, !custom.length)}</TabsContent>
          </Tabs>
          {active && <div className="library-actions">
            <Button size="sm" disabled={busy || !active.shape.filled} onClick={() => void place(active)}><Plus /> Place on artboard</Button>
            <Button size="sm" variant="outline" disabled={!selected || busy} onClick={() => {
              onUse(active)
              setOpen(false)
            }}><Waves /> Use as motif</Button>
            {tab === 'saved' && <TooltipButton size="icon-sm" variant="ghost" disabled={busy}
              aria-label="Remove saved shape" title="Remove saved shape"
              onClick={() => store(custom.filter(entry => entry.id !== active.id))}><Trash2 /></TooltipButton>}
          </div>}
          {active && !active.shape.filled && <p className="library-status">Open paths can be used as motifs.</p>}
          {selected && <form className="library-save" onSubmit={event => {
            event.preventDefault()
            if (!busy) void saveShape(selected.hatch.boundary, selected.name)
          }}>
            <div><label htmlFor="library-shape-name"><BookmarkPlus size={16} /> Save selected shape</label>
              <Input id="library-shape-name" value={name} onChange={event => setName(event.target.value)}
                placeholder={selected.name} maxLength={65} /></div>
            <Button size="sm" variant="outline" disabled={busy} type="submit">Save boundary</Button>
            {selected.hatch.custom && <Button size="sm" variant="outline" disabled={busy} type="button"
              onClick={() => void saveShape(selected.hatch.custom!, `${selected.name} motif`)}>Save custom motif</Button>}
          </form>}
          {status && <p className="library-status" role="status">{status}</p>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
