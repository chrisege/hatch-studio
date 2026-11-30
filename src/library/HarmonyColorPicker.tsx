import { lazy, Suspense, useState } from 'react'
import { Popover } from 'radix-ui'
import { Button } from '@/components/ui/button'
import type { HarmonyMode } from './color-harmony'

const HarmonyWheel = lazy(() => import('./HarmonyWheel'))

export default function HarmonyColorPicker({ label, value, disabled, onChange }: {
  label: string
  value: string
  disabled?: boolean
  onChange: (color: string) => void
}) {
  const [mode, setMode] = useState<HarmonyMode>('complementary')

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button type="button" size="xs" variant="ghost" className="harmony-trigger"
          aria-label={`Choose ${label.toLowerCase()} color`} disabled={disabled}>
          <span className="saved-color-swatch" style={{ background: value }} aria-hidden />
          {label}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="color-library-popover harmony-popover" aria-label={`${label} color wheel`}
          align="start" sideOffset={6} collisionPadding={12}>
          <Suspense fallback={<p role="status">Loading color wheel…</p>}>
            <HarmonyWheel label={label} value={value} mode={mode} onModeChange={setMode} onChange={onChange} />
          </Suspense>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
