/**
 * @file Selects preset and custom motifs and exposes actions to draw, edit, and rename custom
 *       motifs.
 */

import { PenTool, Plus, Shapes } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { NamedMotif } from '@/document/document'
import { motifs, type Hatch } from './hatch'
import MotifIcon from './MotifIcon'
import Panel from './Panel'

export default function MotifPicker({ project, customMotifs, patch, drawMotif, editMotif, renameMotif, nested }: {
  project: Hatch
  customMotifs: NamedMotif[]
  patch: (changes: Partial<Hatch>) => void
  drawMotif: () => void
  editMotif?: () => void
  nested?: boolean
  renameMotif: (id: string, name: string) => void
}) {
  const activeMotif = project.motif === 'Custom' ? customMotifs.find(entry => entry.id === project.customId) : undefined
  return (
    <Panel title="Source motif" icon={Shapes} nested={nested} action={editMotif && <Button size="xs" variant="outline" onClick={editMotif}>
      <PenTool /> Edit motif
    </Button>}>
      <div className="motif-options">
        {Object.entries(motifs).map(([label, shape]) => (
          <Button key={label} variant="outline" className="motif-option" aria-pressed={project.motif === label}
            onClick={() => patch({ motif: label as keyof typeof motifs })}>
            <MotifIcon shape={shape} /><span>{label}</span>
          </Button>
        ))}
      </div>
      <div className="project-motifs">
        <div className="field-line">
          {customMotifs.length > 0 && <span>Custom motifs</span>}
          <Button size="xs" variant="outline" onClick={drawMotif}>
            <Plus /> Draw motif
          </Button>
        </div>
        {customMotifs.length > 0 && <div className="project-motif-list">
          {customMotifs.map(entry => <Button key={entry.id} variant="outline" className="custom-motif"
            aria-pressed={activeMotif?.id === entry.id} title={entry.name}
            onClick={() => patch({ motif: 'Custom', custom: entry.shape, customId: entry.id })}>
            <MotifIcon shape={entry.shape} /><span>{entry.name}</span>
          </Button>)}
        </div>}
        {activeMotif && <label className="field-line project-motif-name">
          <span>Motif name</span>
          <Input key={activeMotif.id + activeMotif.name} aria-label="Motif name" defaultValue={activeMotif.name} maxLength={65}
            onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
            onBlur={event => {
              const name = event.target.value.trim()
              event.target.value = name || activeMotif.name
              if (name && name !== activeMotif.name) renameMotif(activeMotif.id, name)
            }} />
        </label>}
      </div>
    </Panel>
  )
}
