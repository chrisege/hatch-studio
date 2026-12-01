import type { PathKit } from 'pathkit-wasm'
import RoughenPath from '@/canvas/RoughenPath'
import Panel from '@/hatch/Panel'
import { shapePaintModes, type PathPaint } from '@/hatch/paint'
import PathPaintControls from './PathPaintControls'
import { Input } from '@/components/ui/input'
import HatchInspector from '@/hatch/HatchInspector'
import { hatchFor, withHatch } from '@/document/document'
import type { HatchChannel } from '@/hatch/hatch'
import { useColorLibrary } from '@/library/color-library'
import ArtboardSettings from './ArtboardSettings'
import Layers from './Layers'
import ArrangePanel from './ArrangePanel'
import type useEditorDocument from './useEditorDocument'
import type useArrangement from './useArrangement'

export default function EditorSidebar({ editor, arrangement, drawMotif, editMotif, notify, getGeometry, setHatchChannel }: {
  setHatchChannel: (channel: HatchChannel) => void
  getGeometry: () => Promise<PathKit>
  editor: ReturnType<typeof useEditorDocument>
  arrangement: ReturnType<typeof useArrangement>
  drawMotif: () => void
  editMotif: () => void
  notify: (message: string) => void
}) {
  const colorLibrary = useColorLibrary()
  const { document, selection, selectedItem, selectedShape, chosen, customMotifs, canRaise, canLower,
    select, duplicate, remove, group, ungroup, reorder, resizeArtboard, changeItem, patch, patchShape, renameMotif, rangeEvents } = editor

  function updatePaint(paint: PathPaint, fromSlider = false) {
    patchShape(item => {
      const next = { ...item, paint: { ...item.paint, ...paint } }
      if (paint.stroke?.mode === 'hatch' && item.paint?.stroke?.mode !== 'hatch') {
        return withHatch(next, 'stroke', { ...hatchFor(item, 'stroke'), enabled: true })
      }
      if (paint.fill?.mode === 'hatch' && item.paint?.fill?.mode !== 'hatch' && item.hatch.enabled === false) {
        return withHatch(next, 'fill', { ...item.hatch, enabled: true })
      }
      return next
    }, fromSlider)
  }

  return (
    <aside className="inspector" aria-label="Inspector">
      <ArtboardSettings frame={document.frame} onResize={resizeArtboard} />
      <Layers items={document.items} selected={selection} onSelect={select}
        onVisibility={id => changeItem(id, item => ({ ...item, hidden: !item.hidden }))}
        onDuplicate={duplicate} onDelete={remove} onGroup={group} onUngroup={ungroup} onOrder={reorder}
        canGroup={chosen.length > 1} canUngroup={selectedItem?.kind === 'group'} canRaise={canRaise} canLower={canLower} />
      {selectedItem && <label className="layer-name">Layer name
        <Input key={selectedItem.id + selectedItem.name} aria-label="Layer name" defaultValue={selectedItem.name} maxLength={65}
          onBlur={event => {
            const name = event.target.value.trim()
            if (!name) event.target.value = selectedItem.name
            else if (name !== selectedItem.name) changeItem(selectedItem.id, item => ({ ...item, name }))
          }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
      </label>}
      <ArrangePanel {...arrangement} />
      {selectedShape && <Panel key={selectedShape.id} title="Shape appearance" action={<RoughenPath
        shape={selectedShape.hatch.boundary} getGeometry={getGeometry} onApply={next => editor.commitShape(selectedShape, next)} />}>
        <PathPaintControls label="Shape" modes={shapePaintModes}
          fill={selectedShape.paint?.fill ?? { mode: 'hatch', color: selectedShape.hatch.paper }}
          stroke={selectedShape.paint?.stroke ?? { mode: 'transparent', color: selectedShape.hatch.ink, width: 2 }}
          library={colorLibrary} gesture={rangeEvents}
          onFill={fill => updatePaint({ fill })} onStroke={(stroke, fromSlider) => updatePaint({ stroke }, fromSlider)} />
      </Panel>}
      {selectedShape ? <HatchInspector key={`${selectedShape.id}-${editor.channel}`} shape={selectedShape} channel={editor.channel} setChannel={setHatchChannel} customMotifs={customMotifs}
        colorLibrary={colorLibrary} gesture={rangeEvents} patch={patch} drawMotif={drawMotif} editMotif={editMotif} renameMotif={renameMotif}
        reset={() => {
          editor.resetHatchSettings()
          notify('Sample settings restored')
        }} /> : <p className="inspector-empty">Select a shape to edit its hatch effects.</p>}
    </aside>
  )
}
