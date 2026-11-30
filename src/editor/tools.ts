import { Circle, MousePointer2, PenTool, Spline, Square } from 'lucide-react'

export type EditorView = 'Preview' | 'Motif' | 'Boundary'

export const tools = [
  { id: 'select', name: 'Pointer', shortcut: 'V', icon: MousePointer2 },
  { id: 'pen', name: 'Pen', shortcut: 'P', icon: PenTool },
  { id: 'rectangle', name: 'Rectangle', shortcut: 'R', icon: Square },
  { id: 'ellipse', name: 'Ellipse', shortcut: 'E', icon: Circle },
  { id: 'edit', name: 'Edit points', shortcut: 'A', icon: Spline },
] as const
