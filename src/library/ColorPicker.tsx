import { useState } from 'react'
import { Bookmark, Trash2 } from 'lucide-react'
import { Popover } from 'radix-ui'
import { Button } from '@/components/ui/button'
import TooltipButton from '@/components/TooltipButton'
import { Input } from '@/components/ui/input'
import HarmonyColorPicker from './HarmonyColorPicker'
import { colorNameLimit, normalizeHex, type useColorLibrary } from './color-library'

const palette = ['#231e30', '#593ac5', '#7858da', '#e2dafa', '#005f73', '#23885f', '#d3534b', '#fffefa']

export default function ColorPicker({ label, value, disabled, onChange, library }: {
  label: string
  value: string
  disabled?: boolean
  onChange: (color: string) => void
  library: ReturnType<typeof useColorLibrary>
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const currentHex = normalizeHex(value) ?? value
  const currentName = library.colors.find(color => color.hex === currentHex)?.name
  const channel = label.toLowerCase()

  function commit() {
    const next = draft === null ? null : normalizeHex(draft)
    if (next && next !== currentHex) onChange(next)
    setDraft(null)
  }

  return (
    <div className="color-picker" role="group" aria-label={`${label} color`}>
      <div className="color-picker-main">
        <HarmonyColorPicker label={label} value={currentHex} disabled={disabled} onChange={color => {
          setDraft(null)
          onChange(color)
        }} />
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
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button type="button" size="xs" variant="ghost" className="color-library-trigger"
            aria-label={`${label} color library`} disabled={disabled}><Bookmark /> My Colors</Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content className="color-library-popover" aria-label={`My Colors for ${label}`}
            align="end" sideOffset={6} collisionPadding={12}>
            <h3>My Colors</h3>
            {library.colors.length ? <ul className="saved-colors">
              {library.colors.map(color => (
                <li key={color.hex}>
                  <Popover.Close asChild>
                    <Button size="sm" variant="ghost" className="saved-color" aria-label={`Apply ${color.name} (${color.hex}) to ${channel}`}
                      aria-pressed={color.hex === currentHex} onClick={() => {
                        if (color.hex !== currentHex) onChange(color.hex)
                      }}>
                      <span className="saved-color-swatch" style={{ background: color.hex }} />
                      <span className="saved-color-name">{color.name}</span>
                      <code>{color.hex}</code>
                    </Button>
                  </Popover.Close>
                  <TooltipButton type="button" size="icon-xs" variant="ghost" title={`Remove ${color.name}`}
                    aria-label={`Remove ${color.name} (${color.hex}) from My Colors`} onClick={() => library.remove(color.hex)}>
                    <Trash2 />
                  </TooltipButton>
                </li>
              ))}
            </ul> : <p className="color-library-message">Save a color to reuse it in Ink or Fill.</p>}
            <form className="color-library-save" key={`${currentHex}:${currentName ?? ''}`} onSubmit={event => {
              event.preventDefault()
              const data = new FormData(event.currentTarget)
              const name = data.get('name')
              if (typeof name === 'string') library.save(name, currentHex)
            }}>
              <span className="saved-color-swatch" style={{ background: currentHex }} title={currentHex} />
              <Input name="name" aria-label="Color name" placeholder="Color name" required
                maxLength={colorNameLimit} defaultValue={currentName} />
              <Button type="submit" size="xs">{currentName ? 'Update name' : 'Save color'}</Button>
            </form>
            {library.sessionOnly && <p className="color-library-message" role="status">Library changes are saved for this session.</p>}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  )
}
