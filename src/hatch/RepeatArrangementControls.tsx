/**
 * @file Maps the five arrangement modes to concrete placement settings while preserving existing
 *       saved layouts.
 */

import type { ReactNode } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { getDensityPlacement, maxRandomSeed, modes, variationLimits, type Hatch, type Mode, type VariationAmount } from './hatch'
import Range, { type RangeGesture } from './Range'

export default function RepeatArrangementControls({ project, variation, gesture, patch, children }: {
  children?: ReactNode
  project: Hatch
  variation: VariationAmount
  gesture: RangeGesture
  patch: (changes: Partial<Hatch>, fromSlider?: boolean) => void
}) {
  const grid = project.repeatLayout === 'Grid'
  const regular = getDensityPlacement(project) === 'Regular'
  const { mode } = variation
  const matchesArrangement = mode === 'Random' ? !grid && !regular : grid && (mode === 'Constant' || regular)
  const { min, max, maxAmount } = variationLimits.distribution

  function changeMode(value: string) {
    const next = value as Mode
    const random = next === 'Random'
    patch({
      repeatLayout: random ? 'Staggered' : 'Grid',
      densityPlacement: random ? 'Scattered' : 'Regular',
      densityVariation: { ...variation, mode: next },
    })
  }

  return (
    <div className="variation">
      <div className="field-line variation-mode">
        <span>Repeat arrangement</span>
        <Select value={matchesArrangement ? mode : ''} onValueChange={changeMode}>
          <SelectTrigger aria-label="Repeat arrangement" size="sm"><SelectValue placeholder="Saved layout" /></SelectTrigger>
          <SelectContent>{modes.map(option => <SelectItem value={option} key={option}>{option}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <Range label="Density" value={project.density} min={min} max={max} unit="%" {...gesture}
        onChange={(density, fromSlider) => patch({ density }, fromSlider)} />
      {mode !== 'Constant' && <Range label="Density variation amount" value={variation.amount} max={maxAmount} unit="%" {...gesture}
        onChange={(amount, fromSlider) => patch({ densityVariation: { ...variation, amount } }, fromSlider)} />}
      {children}
      {mode === 'Random' && <Range label="Density random seed" value={variation.randomSeed ?? 0} max={maxRandomSeed} {...gesture}
        onChange={(randomSeed, fromSlider) => patch({ densityVariation: { ...variation, randomSeed } }, fromSlider)} />}
    </div>
  )
}
