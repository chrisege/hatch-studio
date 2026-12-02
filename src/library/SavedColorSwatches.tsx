/**
 * @file Applies colors from the shared library and exposes saving, renaming, and removal within the
 *       picker.
 */

import { useState } from 'react'
import { Pencil, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import TooltipButton from '@/components/TooltipButton'
import { colorNameLimit, type useColorLibrary } from './color-library'

export default function SavedColorSwatches({ label, value, library, disabled, onChange }: {
  label: string
  value: string
  library: ReturnType<typeof useColorLibrary>
  disabled?: boolean
  onChange: (color: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const current = library.colors.find(color => color.hex === value)
  const channel = label.toLowerCase()

  return (
    <div className="saved-swatch-section" role="group" aria-label={`${label} saved colors`}>
      <div className="saved-swatch-heading">
        <span>Saved colors</span>
        <TooltipButton type="button" size="icon-xs" variant="ghost" title={current ? 'Color already saved' : 'Save current color'}
          aria-label={`Save current ${channel} color`} disabled={disabled || !!current} onClick={() => library.add([value])}>
          <Plus />
        </TooltipButton>
        {library.colors.length > 0 && <Button type="button" size="xs" variant={editing ? 'secondary' : 'ghost'}
          aria-label={`Edit ${channel} saved colors`} aria-pressed={editing} disabled={disabled}
          onClick={() => setEditing(open => !open)}>
          {editing ? 'Done' : <><Pencil /> Edit</>}
        </Button>}
      </div>
      {library.colors.length > 0 ? <ul className="saved-swatch-list">
        {library.colors.map(({ hex, name }) => {
          const description = name === hex ? hex : `${name} (${hex})`
          return (
            <li key={hex}>
              <button type="button" className="saved-swatch" style={{ background: hex }} title={description}
                aria-label={`Apply ${description} to ${channel}`} aria-pressed={hex === value} disabled={disabled}
                onClick={() => { if (hex !== value) onChange(hex) }} />
              {editing && !disabled && <TooltipButton type="button" variant="secondary" size="icon-xs"
                className="saved-swatch-remove" title={`Remove ${name}`} aria-label={`Remove ${description} from ${label} saved colors`}
                onClick={() => {
                  library.remove(hex)
                  if (library.colors.length === 1) setEditing(false)
                }}>
                <X />
              </TooltipButton>}
            </li>
          )
        })}
      </ul> : <p className="color-library-message">Save a color to reuse it here.</p>}
      {editing && !disabled && current && <form className="color-library-save" key={`${current.hex}:${current.name}`} onSubmit={event => {
        event.preventDefault()
        const name = new FormData(event.currentTarget).get('name')
        if (typeof name === 'string') library.save(name, current.hex)
      }}>
        <Input name="name" aria-label={`${label} color name`} placeholder="Color name" required
          maxLength={colorNameLimit} defaultValue={current.name === current.hex ? undefined : current.name} />
        <Button type="submit" size="xs">Rename</Button>
      </form>}
      {library.sessionOnly && <p className="color-library-message" role="status">Saved for this session.</p>}
    </div>
  )
}
