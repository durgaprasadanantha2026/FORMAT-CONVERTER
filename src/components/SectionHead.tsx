import type { ReactNode } from 'react'

export function SectionHead({
  index,
  title,
  note,
  aside,
}: {
  index: string
  title: string
  note?: string
  aside?: ReactNode
}) {
  return (
    <div className="section-head">
      <div className="section-head-text">
        <p className="section-index mono">
          <span>{index}</span> / {title}
        </p>
        {note ? <p className="section-note">{note}</p> : null}
      </div>
      {aside ? <div className="section-head-aside">{aside}</div> : null}
    </div>
  )
}
