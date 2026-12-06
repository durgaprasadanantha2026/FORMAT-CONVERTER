import type { Theme } from '../lib/prefs'

interface HeaderProps {
  online: boolean
  checking: boolean
  theme: Theme
  onToggleTheme: () => void
  onNavigate: (path: string, hash?: string) => void
}

export function Header({ online, checking }: HeaderProps) {
  const mode = online ? 'ok' : 'accent'

  return (
    <header className="header" aria-label="Header">
      <div className="header-main">
        <h1 className="header-title">OmniConvert</h1>
        <p className="header-sub">Convert files entirely in your browser</p>
      </div>

      <div className="header-tools">
        <span
          className={`status-pill mono tone-${mode}`}
          title="Everything that runs in the browser works without a local engine."
        >
          <span className={`status-dot ${checking ? 'is-checking' : ''}`} aria-hidden="true" />
          {online ? 'Online' : 'Offline'}
        </span>
      </div>
    </header>
  )
}