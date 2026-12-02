/**
 * @file Edits hue, saturation, and lightness, previews pointer changes, and offers generated
 *       harmony colors.
 */

import { useState } from 'react'
import { BookmarkPlus } from 'lucide-react'
import { ColorThumb, ColorWheel, ColorWheelTrack, parseColor, type Color } from 'react-aria-components/ColorWheel'
import { ColorSlider, SliderOutput, SliderTrack } from 'react-aria-components/ColorSlider'
import { ColorSwatch } from 'react-aria-components/ColorSwatch'
import { Label } from 'react-aria-components/Label'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { colorHex, harmonyModes, harmonyPalette, type HarmonyMode } from './color-harmony'
import type { useColorLibrary } from './color-library'

const innerRadius = 59
const outerRadius = 83
const markerRadius = (innerRadius + outerRadius) / 2

export default function HarmonyWheel({ label, value, mode, onModeChange, onChange, library }: {
  label: string
  value: string
  mode: HarmonyMode
  onModeChange: (mode: HarmonyMode) => void
  onChange: (color: string) => void
  library: ReturnType<typeof useColorLibrary>
}) {
  const [preview, setPreview] = useState<{ source: string; color: Color }>()
  const color = preview?.source === value ? preview.color : parseColor(value).toFormat('hsl')
  const palette = harmonyPalette(color, mode)
  const paletteHexes = palette.map(colorHex)
  const savedHexes = new Set(library.colors.map(entry => entry.hex))
  const paletteSaved = paletteHexes.every(hex => savedHexes.has(hex))
  const hex = colorHex(color)
  const channel = label.toLowerCase()

  /**
   * Commits the final color after previewing continuous wheel or slider movement.
   */
  function commit(next: Color) {
    const nextHex = colorHex(next)
    setPreview({ source: nextHex, color: next })
    if (nextHex !== value) onChange(nextHex)
  }

  const interaction = {
    value: color,
    onChange: (next: Color) => setPreview({ source: value, color: next }),
    onChangeEnd: commit,
  }

  return (
    <>
      <div className="harmony-mode">
        <span>Harmony</span>
        <Select value={mode} onValueChange={next => onModeChange(next as HarmonyMode)}>
          <SelectTrigger aria-label={`${label} color harmony`} size="sm"><SelectValue /></SelectTrigger>
          <SelectContent position="popper">
            {Object.entries(harmonyModes).map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="harmony-wheel" onChange={event => {
        if (event.target instanceof HTMLInputElement) commit(color.withChannelValue('hue', event.target.valueAsNumber))
      }}>
        <ColorWheel aria-label={`${label} hue`} innerRadius={innerRadius} outerRadius={outerRadius} {...interaction}>
          <ColorWheelTrack />
          <div className="harmony-wheel-center" aria-hidden="true">
            <ColorSwatch className="harmony-current-swatch" color={color} />
            <code>{hex}</code>
          </div>
          {mode !== 'monochromatic' && palette.slice(1).map(swatch => {
            const angle = swatch.getChannelValue('hue') * Math.PI / 180
            return <ColorSwatch key={colorHex(swatch)} className="harmony-wheel-marker" color={swatch} aria-hidden
              style={{ left: outerRadius + markerRadius * Math.cos(angle), top: outerRadius + markerRadius * Math.sin(angle) }} />
          })}
          <ColorThumb className="harmony-thumb" />
        </ColorWheel>
      </div>
      {(['saturation', 'lightness'] as const).map(component => (
        <ColorSlider key={component} channel={component} colorSpace="hsl" className="harmony-slider" {...interaction}>
          <div className="field-line">
            <Label>{component === 'saturation' ? 'Saturation' : 'Lightness'}</Label>
            <SliderOutput />
          </div>
          <SliderTrack className="harmony-slider-track"><ColorThumb className="harmony-thumb" /></SliderTrack>
        </ColorSlider>
      ))}
      <div className="harmony-swatches" role="group" aria-label={`${label} harmony palette`}>
        {palette.map((swatch, index) => {
          const swatchHex = paletteHexes[index]
          return (
            <Button key={swatchHex} type="button" variant="outline" className="harmony-swatch"
              aria-label={`Apply and save ${swatchHex} to ${channel}`} aria-pressed={swatchHex === value}
              title={savedHexes.has(swatchHex) ? `Apply ${swatchHex} (saved)` : `Apply and save ${swatchHex}`}
              onClick={() => {
                library.add([swatchHex])
                commit(swatch)
              }}>
              <ColorSwatch className="harmony-swatch-preview" color={swatch} aria-hidden />
              <code>{swatchHex}</code>
            </Button>
          )
        })}
      </div>
      {paletteHexes.length > 1 && <Button type="button" size="xs" variant="outline" className="harmony-save-palette"
        disabled={paletteSaved} onClick={() => library.add(paletteHexes)}>
        <BookmarkPlus /> {paletteSaved ? 'Palette saved' : 'Save palette'}
      </Button>}
    </>
  )
}
