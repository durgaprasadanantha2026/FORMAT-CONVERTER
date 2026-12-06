import { FORMATS } from '../lib/formats'

interface HeroProps {
  online?: boolean
  onNavigate?: (path: string, hash?: string) => void
}

export function Hero(_props: HeroProps) {
  const converted = FORMATS.filter((f) => f.client).length
  return (
    <section className="hero">
      <div className="hero-content">
        <header className="hero-header">
          <h1 className="hero-title">Convert files entirely in your browser</h1>
          <p className="hero-sub">No installation required. All 27 supported formats convert locally, keeping your files private.</p>
        </header>

        <div className="hero-stats">
          {converted} formats convert in-browser
        </div>

        <nav className="hero-nav" aria-label="Sections">
          <a
            href="/#converter"
            onClick={(event) => {
              event.preventDefault()
              _props.onNavigate?.('/', 'converter')
            }}
          >
            Convert
          </a>
          <a
            href="/#formats"
            onClick={(event) => {
              event.preventDefault()
              _props.onNavigate?.('/', 'formats')
            }}
          >
            Formats
          </a>
        </nav>
      </div>
    </section>
  )
}