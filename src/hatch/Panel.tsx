import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export default function Panel({ title, children, action, detail, defaultOpen = true, className }: {
  title: string
  children: ReactNode
  action?: ReactNode
  detail?: ReactNode
  defaultOpen?: boolean
  className?: string
}) {
  return (
    <details className={cn('inspector-section', className)} open={defaultOpen}>
      <summary className="section-heading" data-action={action ? '' : undefined}>
        <ChevronRight size={14} className="section-chevron" aria-hidden />
        <h2><span>{title}</span></h2>
        {detail && <span className="section-detail">{detail}</span>}
      </summary>
      {action && <div className="section-action">{action}</div>}
      <div className="section-body">{children}</div>
    </details>
  )
}
