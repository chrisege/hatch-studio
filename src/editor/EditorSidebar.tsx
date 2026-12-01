import { Paintbrush } from 'lucide-react'
import type { PathKit } from 'pathkit-wasm'
import RoughenPath, { type RoughenPreview } from '@/canvas/RoughenPath'
import Panel from '@/hatch/Panel'
import { shapePaintModes, type PathPaint } from '@/hatch/paint'
import PathPaintControls from './PathPaintControls'
import { Input } from '@/components/ui/input'
import HatchInspector from '@/hatch/HatchInspector'
import { changeShapePaint, shapeFill, shapeStroke } from '@/document/appearance'
import type { HatchChannel } from '@/hatch/hatch'
import type { useColorLibrary } from '@/library/color-library'
import ArtboardSettings from './ArtboardSettings'
import Layers from './Layers'
import ArrangePanel from './ArrangePanel'
import type useEditorDocument from './useEditorDocument'
import type useArrangement from './useArrangement'

export default function EditorSidebar({ editor, arrangement, colorLibrary, drawMotif, editMotif, notify, getGeometry, setHatchChannel, roughenTarget, onRoughenPreview }: {
  setHatchChannel: (channel: HatchChannel) => void
  getGeometry: () => Promise<PathKit>
  editor: ReturnType<typeof useEditorDocument>
  colorLibrary: ReturnType<typeof useColorLibrary>
  arrangement: ReturnType<typeof useArrangement>
  drawMotif: () => void
  editMotif: () => void
  notify: (message: string) => void
  roughenTarget: string
  onRoughenPreview: (preview: RoughenPreview | null) => void
}) {
  const { document, selection, selectedItem, selectedShape, chosen, customMotifs, canRaise, canLower,
    select, duplicate, remove, group, ungroup, reorder, updateArtboard, changeItem, patch, patchShape, renameMotif, rangeEvents } = editor

  function updatePaint(paint: PathPaint, fromSlider = false) {
    patchShape(item => changeShapePaint(item, paint), fromSlider)
  }

  return (
    <aside className="inspector" aria-label="Inspector">
      <ArtboardSettings frame={document.frame} library={colorLibrary} onChange={updateArtboard} />
      <Layers items={document.items} selected={selection} onSelect={select}
        onVisibility={id => changeItem(id, item => ({ ...item, hidden: !item.hidden }))}
        onDuplicate={duplicate} onDelete={remove} onGroup={group} onUngroup={ungroup} onOrder={reorder}
        canGroup={chosen.length > 1} canUngroup={selectedItem?.kind === 'group'} canRaise={canRaise} canLower={canLower}>
        {selectedItem && <label className="layer-name">Layer name
          <Input key={selectedItem.id + selectedItem.name} aria-label="Layer name" defaultValue={selectedItem.name} maxLength={65}
            onBlur={event => {
              const name = event.target.value.trim()
              if (!name) event.target.value = selectedItem.name
              else if (name !== selectedItem.name) changeItem(selectedItem.id, item => ({ ...item, name }))
            }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
        </label>}
      </Layers>
      {chosen.length > 1 && <ArrangePanel {...arrangement} />}
      {selectedShape && <Panel title="Shape appearance" icon={Paintbrush} action={<RoughenPath
        key={roughenTarget} target={roughenTarget} shape={selectedShape.hatch.boundary} getGeometry={getGeometry} onPreview={onRoughenPreview} onApply={next => editor.commitShape(selectedShape, next)} />}>
        <PathPaintControls key={selectedShape.id} label="Shape" modes={shapePaintModes}
          fill={shapeFill(selectedShape)}
          stroke={shapeStroke(selectedShape)}
          library={colorLibrary} gesture={rangeEvents}
          onFill={fill => updatePaint({ fill })} onStroke={(stroke, fromSlider) => updatePaint({ stroke }, fromSlider)} />
      </Panel>}
      {selectedShape && editor.hasHatch && <HatchInspector shape={selectedShape} channel={editor.channel} setChannel={setHatchChannel} customMotifs={customMotifs}
        colorLibrary={colorLibrary} gesture={rangeEvents} patch={patch} drawMotif={drawMotif} editMotif={editMotif} renameMotif={renameMotif}
        reset={() => {
          editor.resetHatchSettings()
          notify('Sample settings restored')
        }} />}
    </aside>
  )
}
