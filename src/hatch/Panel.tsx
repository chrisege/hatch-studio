import type { ReactNode } from 'react'

export default function Panel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="inspector-section">
      <div className="section-heading"><h2>{title}</h2>{action}</div>
      {children}
    </section>
  )
}
