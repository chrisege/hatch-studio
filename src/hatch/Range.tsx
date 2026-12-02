/**
 * @file Combines a slider with a validated numeric draft and reports pointer gesture boundaries for
 *       undo grouping.
 */

import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { clamp, round } from './hatch'

export type RangeGesture = { onStart: () => void; onEnd: () => void }

export default function Range({ label, value, min = 0, max = 100, step = 1, unit = '', onChange, onStart, onEnd }: {
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  unit?: string
  onChange: (value: number, fromSlider: boolean) => void
  onStart?: () => void
  onEnd?: () => void
}) {
  const [draft, setDraft] = useState<string | null>(null)

  /**
   * A typed value commits once on blur or Enter. Clamp and quantize it to the slider step before
   * notifying the caller.
   */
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
