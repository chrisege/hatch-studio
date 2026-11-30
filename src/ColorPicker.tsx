import { useState } from 'react'
import { Input } from '@/components/ui/input'

const palette = ['#231e30', '#593ac5', '#7858da', '#e2dafa', '#005f73', '#23885f', '#d3534b', '#fffefa']

export default function ColorPicker({ label, value, disabled, onChange }: {
  label: string
  value: string
  disabled?: boolean
  onChange: (color: string) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)

  function commit() {
    const color = draft?.trim()
    if (color && /^#?[a-f0-9]{6}$/i.test(color)) {
      const next = `#${color.replace(/^#/, '').toLowerCase()}`
      if (next !== value) onChange(next)
    }
    setDraft(null)
  }

  return (
    <div className="color-picker" role="group" aria-label={`${label} color`}>
      <div className="color-picker-main">
        <label>{label} <input type="color" value={value} disabled={disabled} onChange={event => {
          setDraft(null)
          onChange(event.target.value)
        }} /></label>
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
      <div className="color-swatches">
        {palette.map(color => <button key={color} type="button" title={color}
          aria-label={`Set ${label.toLowerCase()} to ${color}`} aria-pressed={color === value} disabled={disabled}
          style={{ background: color }} onClick={() => { if (color !== value) onChange(color) }} />)}
      </div>
    </div>
  )
}
