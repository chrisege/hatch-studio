/**
 * @file Renders the affected artwork beside the isolated motif editor using the current preview
 *       items.
 */

import type { CSSProperties } from 'react'
import Artwork from '@/canvas/Artwork'
import type { Frame, Item } from '@/document/document'

export default function MotifArtboardPreview({ frame, items }: { frame: Frame; items: Item[] }) {
  return (
    <section className="motif-pane" aria-label="Artboard preview">
      <h2>Artboard preview</h2>
      <div className="viewport">
        <div className="stage">
          <div className="artboard motif-preview-board" style={{ '--ratio': frame.width / frame.height, aspectRatio: `${frame.width} / ${frame.height}` } as CSSProperties}>
            <Artwork frame={frame} items={items} />
          </div>
        </div>
      </div>
    </section>
  )
}
