import { useEffect, useMemo, useState } from 'react'
import { Waves } from 'lucide-react'
import { Popover } from 'radix-ui'
import type { PathKit } from 'pathkit-wasm'
import { Button } from '@/components/ui/button'
import type { Shape } from '@/hatch/hatch'
import Range from '@/hatch/Range'
import { readNodes, type EditablePath } from './edit-shape'
import { initialRoughness, roughenPath } from './roughen-path'

export default function RoughenPath({ shape, getGeometry, onApply }: {
  shape: Shape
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
    if (source?.shape !== shape) return
    try { return { shape: roughenPath(shape, source.nodes, settings, source.kit) } }
    catch { return { error: 'This roughness exceeds the supported path limits.' } }
  }, [shape, settings, source])

  const preview = result?.shape ?? shape
  const { x, y, width, height } = preview.bounds
  const padding = Math.max(width, height, 1) * 0.12
  const status = error || result?.error

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button variant="outline" size="xs" className="roughen-trigger"><Waves /> Roughen path</Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="color-library-popover roughen-popover" side="left" align="start" sideOffset={8}
          collisionPadding={12} aria-label="Roughen path">
          <h3>Roughen path</h3>
          <svg className="roughen-preview" aria-label="Roughened path preview" role="img"
            viewBox={`${x - padding} ${y - padding} ${width + 2 * padding} ${height + 2 * padding}`}>
            <path d={preview.path} fill={preview.filled ? 'var(--accent)' : 'none'} fillRule="evenodd"
              stroke="var(--primary)" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <Range label="Roughness amount" value={settings.amount} max={12} unit="%"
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
            <Button size="xs" disabled={!result?.shape || preview === shape || Boolean(status)} onClick={() => {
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
