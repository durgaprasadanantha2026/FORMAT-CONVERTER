import type { MouseEvent } from 'react'
import type { Theme } from '../lib/prefs'
import { ThemeToggle } from './ThemeToggle'

interface HeaderProps {
  online: boolean
  checking: boolean
  theme: Theme
  onToggleTheme: () => void
  onNavigate: (path: string, hash?: string) => void
}

export function Header({ online, checking, theme, onToggleTheme, onNavigate }: HeaderProps) {
  const go = (hash: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    onNavigate('/', hash)
  }

  return (
    <header className="site-header">
      <div className="shell header-inner">
        <a
          className="brand"
          href="/"
          onClick={(event) => {
            event.preventDefault()
            onNavigate('/')
          }}
          aria-label="OmniConvert home"
        >
          <img className="brand-mark" src="/icons/icon.svg" width={26} height={26} alt="" />
          <span className="brand-name">OmniConvert</span>
          <span className="brand-tag mono">offline-first</span>
        </a>

        <nav className="header-nav" aria-label="Sections">
          <a href="/#converter" onClick={go('converter')}>
            Converter
          </a>
          <a href="/#formats" onClick={go('formats')}>
            Formats
          </a>
          <a href="/#history" onClick={go('history')}>
            History
          </a>
          <a href="/#limitations" onClick={go('limitations')}>
            Limits
          </a>
        </nav>

        <div className="header-tools">
          <span
            className={`status-pill mono tone-${online ? 'ok' : 'accent'}`}
            title={
              online
                ? 'Online, but no file ever leaves this device.'
                : 'Offline and fully functional: the app shell is precached.'
            }
          >
            <span className={`status-dot ${checking ? 'is-checking' : ''}`} aria-hidden="true" />
            {online ? 'Online' : 'Offline'}
          </span>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </div>
    </header>
  )
}
