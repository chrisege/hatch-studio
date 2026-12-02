/**
 * @file Combines a color wheel, hex entry, harmony choices, and the shared saved swatches.
 */

import { lazy, Suspense, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Collapsible } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { HarmonyMode } from './color-harmony'
import SavedColorSwatches from './SavedColorSwatches'
import { normalizeHex, type useColorLibrary } from './color-library'

const HarmonyWheel = lazy(() => import('./HarmonyWheel'))

export default function ColorPicker({ label, value, disabled, onChange, library }: {
  label: string
  value: string
  disabled?: boolean
  onChange: (color: string) => void
  library: ReturnType<typeof useColorLibrary>
}) {
  const [wheelOpen, setWheelOpen] = useState(true)
  const [mode, setMode] = useState<HarmonyMode>('complementary')
  const [draft, setDraft] = useState<string | null>(null)
  const currentHex = normalizeHex(value) ?? value

  function commit() {
    const next = draft === null ? null : normalizeHex(draft)
    if (next && next !== currentHex) onChange(next)
    setDraft(null)
  }

  return (
    <Collapsible.Root className="color-picker" role="group" aria-label={`${label} color`}
      open={wheelOpen && !disabled} onOpenChange={setWheelOpen} disabled={disabled}>
      <div className="color-picker-main">
        <Collapsible.Trigger asChild>
          <Button type="button" size="xs" variant="ghost" className="harmony-trigger" aria-label={`${label} color wheel`}>
            <ChevronRight className="harmony-chevron" aria-hidden />
            <span className="saved-color-swatch" style={{ background: currentHex }} aria-hidden />
            {label}
          </Button>
        </Collapsible.Trigger>
        <Input aria-label={`${label} hex`} value={draft ?? value} maxLength={7} disabled={disabled}
          onChange={event => setDraft(event.target.value)} onBlur={commit}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault()
              commit()
            }
            if (event.key === 'Escape') setDraft(null)
          }} />
      </div>
      <Collapsible.Content className="harmony-controls">
        <Suspense fallback={<p role="status">Loading color wheel…</p>}>
          <HarmonyWheel label={label} value={currentHex} mode={mode} onModeChange={setMode} library={library} onChange={color => {
            setDraft(null)
            onChange(color)
          }} />
        </Suspense>
      </Collapsible.Content>
      <SavedColorSwatches label={label} value={currentHex} library={library} disabled={disabled} onChange={color => {
        setDraft(null)
        onChange(color)
      }} />
    </Collapsible.Root>
  )
}
