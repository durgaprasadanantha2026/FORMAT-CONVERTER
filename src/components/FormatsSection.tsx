import { useState, type MouseEvent } from 'react'
import {
  CATEGORIES,
  FORMATS,
  POPULAR_PAIRS,
  formatLabel,
  hasRoute,
  incomingFor,
  pairSlug,
  targetsFor,
  type CategoryId,
} from '../lib/formats'
import { Icon } from './Icon'
import { SectionHead } from './SectionHead'

interface FormatsSectionProps {
  onNavigate: (path: string, hash?: string) => void
}

type Filter = 'all' | CategoryId

export function FormatsSection({ onNavigate }: FormatsSectionProps) {
  const [filter, setFilter] = useState<Filter>('all')
  const visible = filter === 'all' ? FORMATS : FORMATS.filter((item) => item.category === filter)

  const open = (from: string, to: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    onNavigate(`/convert/${pairSlug(from, to)}`)
  }

  return (
    <section className="section" id="formats">
      <SectionHead
        index="02"
        title="Formats"
        note={`${FORMATS.length} formats are catalogued; every card marked in-browser converts here, with no native tools and no network call.`}
        aside={
          <div className="format-tabs" role="tablist" aria-label="Filter formats">
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              className={`tab ${filter === 'all' ? 'is-active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All
              <span className="tab-count mono">{FORMATS.length}</span>
            </button>
            {CATEGORIES.map((category) => (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={filter === category.id}
                className={`tab ${filter === category.id ? 'is-active' : ''}`}
                onClick={() => setFilter(category.id)}
              >
                {category.label}
                <span className="tab-count mono">
                  {FORMATS.filter((item) => item.category === category.id).length}
                </span>
              </button>
            ))}
          </div>
        }
      />

      <ul className="format-grid">
        {visible.map((spec) => {
          const live = hasRoute(spec.id)
          const writeOnly = !live && incomingFor(spec.id).length > 0
          return (
            <li key={spec.id} className={`format-item ${live || writeOnly ? '' : 'is-dormant'}`}>
              <div className="format-item-top">
                <span className="format-label">{spec.label}</span>
                <span className={`format-badge mono ${live || writeOnly ? 'is-browser' : 'is-native'}`}>
                  {live ? `${targetsFor(spec.id).length} targets` : writeOnly ? 'write only' : 'native only'}
                </span>
              </div>
              <span className="format-ext mono">.{spec.ext}</span>
              <p className="format-note">{spec.note}</p>
            </li>
          )
        })}
      </ul>

      <div className="pair-block">
        <h2 className="pair-heading">Popular conversions</h2>
        <div className="pair-grid">
          {POPULAR_PAIRS.map((pair) => (
            <a
              key={`${pair.from}-${pair.to}`}
              href={`/convert/${pairSlug(pair.from, pair.to)}`}
              className="pair-link"
              onClick={open(pair.from, pair.to)}
            >
              <span className="pair-link-route">
                {formatLabel(pair.from)}
                <Icon name="arrowRight" size={12} />
                {formatLabel(pair.to)}
              </span>
              <span className="pair-link-tag mono">browser</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}
