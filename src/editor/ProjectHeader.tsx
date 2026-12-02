/**
 * @file Displays project identity and autosave state and exposes file commands.
 */

import { useRef } from 'react'
import { Check, Download, FilePlus2, FolderOpen, Save, Waves } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import TooltipButton from '@/components/TooltipButton'
import type useProjectFiles from './useProjectFiles'

export default function ProjectHeader({ name, setName, saved, newProject, openProject, saveProject, exportSvg }: ReturnType<typeof useProjectFiles>) {
  const fileInput = useRef<HTMLInputElement>(null)

  return (
    <header className="app-header">
      <div className="brand"><span className="brand-mark"><Waves size={23} strokeWidth={2.3} /></span>Hatch Studio</div>
      <div className="project-title">
        <span className="title-divider" />
        <Input className="project-name" aria-label="Project name" value={name} maxLength={65} onChange={event => setName(event.target.value)} />
        <span className="save-state" title={saved ? 'Saved in this browser' : 'Local autosave unavailable'}>{saved && <Check size={13} />}{saved ? 'Saved locally' : 'Autosave unavailable'}</span>
      </div>
      <div className="header-actions">
        <TooltipButton variant="ghost" size="sm" aria-label="New project" title="New project" onClick={newProject}>
          <FilePlus2 /><span className="action-text">New</span>
        </TooltipButton>
        <input type="file" accept=".json,application/json" hidden ref={fileInput}
          onChange={event => { const file = event.target.files?.[0]; if (file) void openProject(file); event.target.value = '' }} />
        <TooltipButton variant="ghost" size="sm" aria-label="Open project" onClick={() => fileInput.current?.click()}>
          <FolderOpen /> <span className="action-text">Open</span>
        </TooltipButton>
        <TooltipButton variant="ghost" size="sm" aria-label="Save project" onClick={saveProject}>
          <Save /> <span className="action-text">Save project</span>
        </TooltipButton>
        <Button size="sm" onClick={exportSvg}><Download /> Export SVG</Button>
      </div>
    </header>
  )
}
