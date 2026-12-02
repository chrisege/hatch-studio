/**
 * @file Shows a parameter’s mode selector and exposes amplitude and seed controls where applicable.
 */

import type { ReactNode } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { maxRandomSeed, modes, type Mode, type VariationAmount } from './hatch'
import Range, { type RangeGesture } from './Range'

export default function VariationControls({ label, setting, maxAmount, unit, step, className = 'variation', gesture, onChange, children }: {
  label: string
  setting: VariationAmount
  maxAmount: number
  unit: string
  step?: number
  className?: string
  gesture: RangeGesture
  onChange: (changes: Partial<VariationAmount>, fromSlider?: boolean) => void
  children?: ReactNode
}) {
  return (
    <div className={className}>
      <div className="field-line variation-mode">
        <span>{children ? label : `${label} variation`}</span>
        <Select value={setting.mode} onValueChange={mode => onChange({ mode: mode as Mode })}>
          <SelectTrigger aria-label={`${label} variation`} size="sm"><SelectValue /></SelectTrigger>
          <SelectContent>{modes.map(mode => <SelectItem value={mode} key={mode}>{mode}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {children}
      {setting.mode !== 'Constant' && <Range label={`${label} variation amount`} value={setting.amount}
        max={maxAmount} unit={unit} step={step} onChange={(amount, fromSlider) => onChange({ amount }, fromSlider)} {...gesture} />}
      {setting.mode === 'Random' && <Range label={`${label} random seed`} value={setting.randomSeed ?? 0}
        max={maxRandomSeed} onChange={(randomSeed, fromSlider) => onChange({ randomSeed }, fromSlider)} {...gesture} />}
    </div>
  )
}
