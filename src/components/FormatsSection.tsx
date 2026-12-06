import { CATEGORIES, FORMATS, formatLabel } from '../lib/formats'
import { Icon } from './Icon'
import { SectionHead } from './SectionHead'

interface FormatsSectionProps {
  onNavigate: (path: string, hash?: string) => void
}

export function FormatsSection({ onNavigate }: FormatsSectionProps) {
  return (
    <section className="section" id="formats">
      <SectionHead
        index="02"
        title="Formats"
        note="All 27 formats convert entirely in this browser, with no native tools required."
      />

      <div className="formats-grid">
        {CATEGORIES.map((category) => (
          <div key={category.id} className="formats-category">
            <h2 className="category-label">{category.label}</h2>
            <ul className="formats-list">
              {FORMATS.filter((f) => f.category === category.id).map((formatSpec) => (
                <li key={formatSpec.id} className="formats-item">
                  <button type="button" className="formats-button" onClick={() => onNavigate(`/convert/${formatSpec.id}-to-${formatSpec.id}`)}>
                    <span className="formats-icon">
                      <Icon name="file" size={20} />
                    </span>
                    <span className="formats-label">{formatLabel(formatSpec.id)}</span>
                    <span className="formats-note">{formatSpec.note ?? '—'}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="popular-pairs">
        <h2>Popular conversions</h2>
        <ul className="popular-list">
          <li className="popular-item">
            <a href="/convert/pdf-to-docx" className="popular-link">
              PDF → DOCX
              <Icon name="arrowRight" size={13} />
            </a>
          </li>
          <li className="popular-item">
            <a href="/convert/docx-to-pdf" className="popular-link">
              DOCX → PDF
              <Icon name="arrowRight" size={13} />
            </a>
          </li>
          <li className="popular-item">
            <a href="/convert/png-to-jpg" className="popular-link">
              PNG → JPG
              <Icon name="arrowRight" size={13} />
            </a>
          </li>
          <li className="popular-item">
            <a href="/convert/jpg-to-png" className="popular-link">
              JPG → PNG
              <Icon name="arrowRight" size={13} />
            </a>
          </li>
          <li className="popular-item">
            <a href="/convert/txt-to-md" className="popular-link">
              TXT → MD
              <Icon name="arrowRight" size={13} />
            </a>
          </li>
        </ul>
      </div>
    </section>
  )
}