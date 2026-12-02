/**
 * @file Previews seeded roughness with fractional amount controls and commits editable geometry
 *       only when Apply is selected.
 */

import { useEffect, useMemo, useState } from 'react'
import { Waves } from 'lucide-react'
import { Popover } from 'radix-ui'
import type { PathKit } from 'pathkit-wasm'
import { Button } from '@/components/ui/button'
import type { Shape } from '@/hatch/hatch'
import Range from '@/hatch/Range'
import { readNodes, type EditablePath } from './edit-shape'
import { initialRoughness, roughenPath } from './roughen-path'

/**
 * Identifies a roughness draft by its editor target and original geometry so stale drafts can be
 * ignored.
 */
export type RoughenPreview = { target: string; source: Shape; shape: Shape }

export default function RoughenPath({ shape, target, getGeometry, onApply, onPreview }: {
  shape: Shape
  target: string
  onPreview: (preview: RoughenPreview | null) => void
  getGeometry: () => Promise<PathKit>
  onApply: (shape: Shape) => void
}) {
  const [open, setOpen] = useState(false)
  const [settings, setSettings] = useState(initialRoughness)
  const [source, setSource] = useState<{ shape: Shape; kit: PathKit; nodes: EditablePath }>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open) return
    let active = true
    setError('')
    void getGeometry().then(kit => {
      if (active) setSource({ shape, kit, nodes: readNodes(shape, kit) })
    }).catch(() => {
      if (active) setError('This path could not be opened for roughening.')
    })
    return () => { active = false }
  }, [open, shape, getGeometry])

  const result = useMemo(() => {
    if (!open || source?.shape !== shape) return
    try { return { shape: roughenPath(shape, source.nodes, settings, source.kit) } }
    catch { return { error: 'This roughness exceeds the supported path limits.' } }
  }, [open, shape, settings, source])

  const status = error || result?.error
  const preview = !status && result?.shape !== shape ? result?.shape : undefined
  useEffect(() => {
    if (!preview) return
    onPreview({ target, source: shape, shape: preview })
    return () => onPreview(null)
  }, [onPreview, preview, shape, target])

  return (
    <Popover.Root open={open} onOpenChange={next => {
      if (next) setSource(undefined)
      setOpen(next)
    }}>
      <Popover.Trigger asChild>
        <Button variant="outline" size="xs" className="roughen-trigger"><Waves /> Roughen path</Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="color-library-popover roughen-popover" side="left" align="start" sideOffset={8}
          collisionPadding={12} aria-label="Roughen path">
          <h3>Roughen path</h3>
          <Range label="Roughness amount" value={settings.amount} max={3} step={0.1} unit="%"
            onChange={amount => setSettings({ ...settings, amount })} />
          <Range label="Roughness detail" value={settings.detail} min={4} max={40}
            onChange={detail => setSettings({ ...settings, detail })} />
          <Range label="Roughness seed" value={settings.seed} max={255}
            onChange={seed => setSettings({ ...settings, seed })} />
          <div className="field-line roughen-actions" role="group" aria-label="Roughened points">
            <Button size="xs" variant={settings.smooth ? 'secondary' : 'ghost'} aria-pressed={settings.smooth}
              onClick={() => setSettings({ ...settings, smooth: true })}>Smooth</Button>
            <Button size="xs" variant={settings.smooth ? 'ghost' : 'secondary'} aria-pressed={!settings.smooth}
              onClick={() => setSettings({ ...settings, smooth: false })}>Corner</Button>
          </div>
          <div className="roughen-confirm">
            <Popover.Close asChild><Button size="xs" variant="outline">Cancel</Button></Popover.Close>
            <Button size="xs" disabled={!preview} onClick={() => {
              if (!preview) return
              try {
                onApply(preview)
                setOpen(false)
              } catch (error) {
                setError(error instanceof Error ? error.message : 'This path could not be roughened.')
              }
            }}>Apply roughness</Button>
          </div>
          {status && <p className="color-library-message" role="status">{status}</p>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
