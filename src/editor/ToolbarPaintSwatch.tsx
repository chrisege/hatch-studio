/**
 * @file Shows a paint channel’s current mode and opens the controls for that channel.
 */

import type { CSSProperties, ReactNode } from 'react'
import { Popover } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { HatchChannel } from '@/hatch/hatch'
import type { PaintMode } from '@/hatch/paint'
import ColorPicker from '@/library/ColorPicker'
import type { useColorLibrary } from '@/library/color-library'

const titles = { transparent: 'Transparent', solid: 'Solid', hatch: 'Hatch' }

export default function ToolbarPaintSwatch<M extends PaintMode>({ channel, mode, color, modes, library, onMode, onColor, children }: {
  channel: HatchChannel
  mode: M
  color: string
  modes: readonly M[]
  library: ReturnType<typeof useColorLibrary>
  onMode: (mode: M) => void
  onColor: (color: string) => void
  children?: ReactNode
}) {
  const label = channel === 'fill' ? 'Fill' : 'Stroke'
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button type="button" size="icon" variant="outline" className={`toolbar-paint-swatch toolbar-paint-${channel}`}
          data-mode={mode} aria-label={`Quick ${channel}`} title={`Quick ${channel}: ${titles[mode]}`}
          style={{ '--swatch-ink': color } as CSSProperties} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="color-library-popover toolbar-paint-popup" side="right" align="start"
          sideOffset={12} collisionPadding={12} aria-label={`Quick ${channel} paint`}>
          <div className="field-line">
            <span>{label}</span>
            <Select value={mode} onValueChange={next => onMode(next as M)}>
              <SelectTrigger aria-label={`Quick ${channel} mode`} size="sm"><SelectValue /></SelectTrigger>
              <SelectContent position="popper">
                {modes.map(option => <SelectItem key={option} value={option}>{titles[option]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {mode !== 'transparent' && <ColorPicker label={mode === 'hatch' ? 'Hatch ink' : label}
            value={color} library={library} onChange={onColor} />}
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
