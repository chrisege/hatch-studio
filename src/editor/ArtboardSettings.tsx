import { Crop } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { artboardDimension, aspectRatios, maxArtboardSize, withAspectRatio, type Frame } from '@/document/document'

export default function ArtboardSettings({ frame, onResize }: { frame: Frame; onResize: (frame: Frame) => void }) {
  return (
    <details className="artboard-settings">
      <summary><Crop size={16} /><span>Artboard</span><span className="artboard-size">{frame.width} × {frame.height}</span></summary>
      <form key={`${frame.width}x${frame.height}`} onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        onResize({ width: artboardDimension(Number(data.get('width'))), height: artboardDimension(Number(data.get('height'))) })
      }}>
        <label>Width <Input type="number" name="width" min={1} max={maxArtboardSize} required defaultValue={frame.width} /></label>
        <label>Height <Input type="number" name="height" min={1} max={maxArtboardSize} required defaultValue={frame.height} /></label>
        <Button size="sm" variant="outline" type="submit">Apply</Button>
      </form>
      <div className="aspect-options" role="group" aria-label="Artboard aspect ratio">
        {aspectRatios.map(ratio => (
          <Button key={ratio} variant="outline" size="sm" onClick={() => onResize(withAspectRatio(frame, ratio))}>{ratio}</Button>
        ))}
      </div>
    </details>
  )
}
