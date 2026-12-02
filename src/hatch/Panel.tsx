/**
 * @file Provides native disclosure sections with distinct heading levels and separately actionable
 *       header controls.
 */

import { ChevronRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export default function Panel({ title, children, action, detail, icon: Icon, nested = false, defaultOpen = true, className }: {
  title: string
  children: ReactNode
  action?: ReactNode
  detail?: ReactNode
  icon?: LucideIcon
  nested?: boolean
  defaultOpen?: boolean
  className?: string
}) {
  const Heading = nested ? 'h3' : 'h2'

  return (
    <details className={cn('inspector-section', className)} data-nested={nested ? '' : undefined} open={defaultOpen}>
      <summary className="section-heading" data-action={action ? '' : undefined}>
        {Icon && !nested && <span className="section-icon" aria-hidden><Icon size={14} /></span>}
        <Heading className="section-title"><span>{title}</span></Heading>
        {detail && <span className="section-detail">{detail}</span>}
        <ChevronRight size={14} className="section-chevron" aria-hidden />
      </summary>
      {action && <div className="section-action">{action}</div>}
      <div className="section-body">{children}</div>
    </details>
  )
}
