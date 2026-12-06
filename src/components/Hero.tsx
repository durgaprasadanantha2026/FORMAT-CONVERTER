import { clientFormatCount, conversionRouteCount } from '../lib/formats'

interface HeroProps {
  onNavigate: (path: string, hash?: string) => void
}

export function Hero({ onNavigate }: HeroProps) {
  return (
    <section className="hero">
      <div className="shell hero-inner">
        <p className="kicker mono">Private by default · nothing is uploaded</p>
        <h1 className="hero-title">Convert files entirely in your browser</h1>
        <p className="hero-sub">
          Drag a file onto the court and it is checked, converted and returned to you in this tab. No
          installer, no account, no server-side copy of your work.
        </p>

        <div className="hero-stats">
          <div className="stat">
            <p className="stat-label">Formats</p>
            <p className="stat-value">{clientFormatCount}</p>
          </div>
          <div className="stat">
            <p className="stat-label">Routes</p>
            <p className="stat-value">{conversionRouteCount}</p>
          </div>
          <div className="stat">
            <p className="stat-label">Uploads</p>
            <p className="stat-value">0</p>
          </div>
          <div className="stat">
            <p className="stat-label">Offline</p>
            <p className="stat-value">100%</p>
          </div>
        </div>

        <div className="hero-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate('/', 'converter')}
          >
            Start converting
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => onNavigate('/', 'formats')}>
            Browse formats
          </button>
        </div>
      </div>
    </section>
  )
}
