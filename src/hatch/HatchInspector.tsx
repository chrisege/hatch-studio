/**
 * @file Edits hatch settings for the active fill or stroke channel and supplies the repeat count.
 */

import { useMemo } from 'react'
import { RotateCcw, Shuffle, Waves } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import TooltipButton from '@/components/TooltipButton'
import { Switch } from '@/components/ui/switch'
import { hatchFor, type NamedMotif, type ShapeItem } from '@/document/document'
import ColorPicker from '@/library/ColorPicker'
import type { useColorLibrary } from '@/library/color-library'
import {
  generateHatch, shapePaint, variationLimits, type Hatch, type HatchChannel, type Mode, type VariationAmount,
} from './hatch'
import MotifPicker from './MotifPicker'
import Panel from './Panel'
import Range, { type RangeGesture } from './Range'
import VariationControls from './VariationControls'
import RepeatArrangementControls from './RepeatArrangementControls'

const defaultDistributionVariation: VariationAmount = { mode: 'Constant', amount: 25 }

function usesAngle(mode: Mode) {
  return mode !== 'Constant' && mode !== 'Random'
}

export default function HatchInspector({ shape, channel, setChannel, customMotifs, colorLibrary, patch, reset, drawMotif, editMotif, renameMotif, gesture }: {
  shape: ShapeItem
  channel: HatchChannel
  setChannel: (channel: HatchChannel) => void
  customMotifs: NamedMotif[]
  colorLibrary: ReturnType<typeof useColorLibrary>
  patch: (changes: Partial<Hatch>, fromSlider?: boolean) => void
  reset: () => void
  drawMotif: () => void
  editMotif: () => void
  renameMotif: (id: string, name: string) => void
  gesture: RangeGesture
}) {
  const project = useMemo(() => hatchFor(shape, channel), [shape, channel])
  const stroke = channel === 'stroke'
  const hasStrokeHatch = shape.paint?.stroke?.mode === 'hatch'
  const hasFillHatch = !shape.paint?.fill || shape.paint.fill.mode === 'hatch'
  const densityVariation = project.densityVariation ?? defaultDistributionVariation
  const dispersionVariation = project.dispersionVariation ?? defaultDistributionVariation
  const strokeVariation = project.strokeVariation ?? { mode: 'Constant', amount: 0 }
  const instanceCount = useMemo(() => {
    const style = shapePaint(shape.hatch, shape.paint, shape.strokeHatch)
    if (stroke) return style.hatchStroke ? generateHatch(project, style.outlineWidth).length : 0
    return style.hatchFill ? generateHatch(project, style.hatchStroke && !shape.strokeHatch ? style.outlineWidth : 0).length : 0
  }, [project, shape, stroke])

  function parameter(key: 'dispersion' | 'direction' | 'thickness', label: string, options: {
    min?: number; max?: number; unit?: string; step?: number
  }) {
    return <Range label={label} value={project[key]} {...options} {...gesture}
      onChange={(value, fromSlider) => patch({ [key]: value }, fromSlider)} />
  }

  const arrangementUsesAngle = usesAngle(densityVariation.mode)
  const constantGrid = densityVariation.mode === 'Constant' && project.repeatLayout === 'Grid'
  const distributionAngle = <Range label="Distribution angle" value={project.distributionDirection ?? 0} max={360} unit="°" {...gesture}
    onChange={(distributionDirection, fromSlider) => patch({ distributionDirection }, fromSlider)} />

  const controls = (
    <div key={`${shape.id}-${channel}`}>
      <label className="field-line hatch-switch">Show hatch <Switch checked={project.enabled !== false}
        onCheckedChange={enabled => patch({ enabled })} /></label>

      <div className="hatch-subsections">
        <MotifPicker nested project={project} customMotifs={customMotifs} patch={patch} drawMotif={drawMotif} editMotif={editMotif} renameMotif={renameMotif} />

        <Panel nested title="Distribution" action={<TooltipButton variant="ghost" size="icon" title="Shuffle seed" aria-label="Shuffle seed"
          onClick={() => { const [seed] = crypto.getRandomValues(new Uint32Array(1)); patch({ seed }) }}><Shuffle /></TooltipButton>}>
          <RepeatArrangementControls project={project} variation={densityVariation} patch={patch} gesture={gesture}>
            {constantGrid && <Range label="Grid angle" value={project.gridDirection ?? 0} max={360} unit="°" {...gesture}
              onChange={(gridDirection, fromSlider) => patch({ gridDirection }, fromSlider)} />}
            {arrangementUsesAngle && distributionAngle}
          </RepeatArrangementControls>
          <VariationControls label="Dispersion" setting={dispersionVariation} maxAmount={variationLimits.distribution.maxAmount}
            unit="%" gesture={gesture} onChange={(changes, fromSlider) => patch({ dispersionVariation: { ...dispersionVariation, ...changes } }, fromSlider)}>
            {parameter('dispersion', 'Dispersion', { ...variationLimits.distribution, unit: '%' })}
          </VariationControls>
          {!arrangementUsesAngle && usesAngle(dispersionVariation.mode) && distributionAngle}
        </Panel>

        <Panel nested title="Transform">
          {(['scale', 'rotation'] as const).map(key => {
            const label = key === 'scale' ? 'Scale' : 'Rotation'
            const unit = key === 'scale' ? '%' : '°'
            const setting = project[key]
            const { min, max, maxAmount } = variationLimits[key]
            return (
              <VariationControls key={key} label={label} setting={setting} maxAmount={maxAmount} unit={unit} gesture={gesture}
                onChange={(changes, fromSlider) => patch({ [key]: { ...setting, ...changes } }, fromSlider)}>
                <Range label={`${label} base`} value={setting.base} min={min} max={max} unit={unit} {...gesture}
                  onChange={(base, fromSlider) => patch({ [key]: { ...setting, base } }, fromSlider)} />
              </VariationControls>
            )
          })}
          {(project.scale.mode !== 'Constant' || project.rotation.mode !== 'Constant' || strokeVariation.mode !== 'Constant') &&
            parameter('direction', 'Variation angle', { max: 360, unit: '°' })}
        </Panel>

        <Panel nested title="Hatch appearance">
          {parameter('thickness', 'Stroke weight', { ...variationLimits.stroke, step: 0.25, unit: ' px' })}
          <VariationControls label="Stroke" setting={strokeVariation} maxAmount={variationLimits.stroke.maxAmount}
            unit="px" step={0.25} className="variation stroke-variation" gesture={gesture}
            onChange={(changes, fromSlider) => patch({ strokeVariation: { ...strokeVariation, ...changes } }, fromSlider)} />
          <div className="color-controls">
            <ColorPicker label="Ink" value={project.ink} library={colorLibrary} onChange={ink => patch({ ink })} />
            {!stroke && <ColorPicker label="Fill" value={project.paper} library={colorLibrary} disabled={!project.keepFill} onChange={paper => patch({ paper })} />}
          </div>
          {!stroke && <label className="field-line switch-line">Show boundary fill <Switch checked={project.keepFill} onCheckedChange={keepFill => patch({ keepFill })} /></label>}
        </Panel>
      </div>
    </div>
  )

  return (
    <Panel title={hasStrokeHatch && !hasFillHatch ? 'Stroke hatch' : 'Hatch effects'} className="hatch-inspector" icon={Waves}
      detail={`${instanceCount.toLocaleString()} repeats`}
      action={<TooltipButton variant="ghost" size="icon" title="Restore sample settings" aria-label="Restore sample settings" onClick={reset}><RotateCcw /></TooltipButton>}>
      {hasFillHatch && hasStrokeHatch ? (
        <Tabs className="hatch-tabs" value={channel} onValueChange={value => setChannel(value === 'stroke' ? 'stroke' : 'fill')}>
          <TabsList className="hatch-channel" aria-label="Hatch channel">
            <TabsTrigger value="fill">Fill hatch</TabsTrigger>
            <TabsTrigger value="stroke">Stroke hatch</TabsTrigger>
          </TabsList>
          {(['fill', 'stroke'] as const).map(option => (
            <TabsContent key={option} value={option} className="hatch-tab-panel">
              {channel === option && controls}
            </TabsContent>
          ))}
        </Tabs>
      ) : controls}
    </Panel>
  )
}
