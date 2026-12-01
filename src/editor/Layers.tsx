import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Folder, Group as GroupIcon, Square, Trash2, Ungroup } from 'lucide-react'
import type { ReactNode } from 'react'
import Panel from '@/hatch/Panel'
import TooltipButton from '@/components/TooltipButton'
import type { Item } from '@/document/document'

export default function Layers({
  items, selected, onSelect, onVisibility, onDuplicate, onDelete, onGroup, onUngroup, onOrder,
  canGroup, canUngroup, canRaise, canLower, children,
}: {
  items: Item[]
  selected: string[]
  onSelect: (id: string, extend: boolean) => void
  onVisibility: (id: string) => void
  onDuplicate: () => void
  onDelete: () => void
  onGroup: () => void
  onUngroup: () => void
  onOrder: (direction: -1 | 1) => void
  children?: ReactNode
  canGroup: boolean
  canUngroup: boolean
  canRaise: boolean
  canLower: boolean
}) {
  function rows(stack: Item[], level = 0, ancestorHidden = false) {
    return (
      <ul className="layer-list">
        {[...stack].reverse().map(item => {
          const isSelected = selected.includes(item.id)
          const hidden = item.hidden || ancestorHidden
          const Icon = item.kind === 'group' ? Folder : Square
          const Visibility = item.hidden ? EyeOff : Eye
          return (
            <li key={item.id}>
              <div className="layer-row" data-selected={isSelected} data-hidden={hidden} style={{ paddingLeft: 5 + level * 14 }}>
                <button type="button" className="layer-label" aria-pressed={isSelected} title={item.name}
                  onClick={event => onSelect(item.id, event.shiftKey || event.metaKey || event.ctrlKey)}>
                  <Icon size={15} /> <span>{item.name}</span>
                </button>
                <TooltipButton type="button" variant="ghost" size="icon" aria-label={`${item.hidden ? 'Show' : 'Hide'} ${item.name}`}
                  title={`${item.hidden ? 'Show' : 'Hide'} ${item.name}`} onClick={() => onVisibility(item.id)}><Visibility /></TooltipButton>
              </div>
              {item.kind === 'group' && rows(item.children, level + 1, hidden)}
            </li>
          )
        })}
      </ul>
    )
  }

  const actions = [
    { label: 'Duplicate selection', icon: Copy, action: onDuplicate, enabled: selected.length > 0 },
    { label: 'Group selection', icon: GroupIcon, action: onGroup, enabled: canGroup, relevant: canGroup },
    { label: 'Ungroup selection', icon: Ungroup, action: onUngroup, enabled: canUngroup, relevant: canUngroup },
    { label: 'Bring forward', icon: ArrowUp, action: () => onOrder(1), enabled: canRaise },
    { label: 'Send backward', icon: ArrowDown, action: () => onOrder(-1), enabled: canLower },
    { label: 'Delete selection', icon: Trash2, action: onDelete, enabled: selected.length > 0 },
  ]
  return (
    <Panel title="Layers">
      <div className="layer-scroll">{items.length ? rows(items) : <p>Draw a shape to add your first layer.</p>}</div>
      {selected.length > 0 && <div className="layer-actions">
        {actions.filter(action => action.relevant !== false).map(({ label, icon: Icon, action, enabled }) => (
          <TooltipButton key={label} variant="ghost" size="icon" aria-label={label} title={label} disabled={!enabled} onClick={action}>
            <Icon />
          </TooltipButton>
        ))}
      </div>}
      {children}
    </Panel>
  )
}
