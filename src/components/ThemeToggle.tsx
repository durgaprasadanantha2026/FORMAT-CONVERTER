import { AnimatePresence, motion } from 'motion/react'
import type { Theme } from '../lib/prefs'

interface ThemeToggleProps {
  theme: Theme
  onToggle: () => void
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="4.5" fill="currentColor" />
      <g stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
        <path d="M12 2.3v2.2M12 19.5v2.2M2.3 12h2.2M19.5 12h2.2" />
        <path d="M5.1 5.1l1.6 1.6M17.3 17.3l1.6 1.6M18.9 5.1l-1.6 1.6M6.7 17.3l-1.6 1.6" />
      </g>
    </svg>
  )
}

function CrescentStarIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" fill="currentColor" />
      <path
        d="M19.05 2.6l.62 1.73 1.73.62-1.73.62-.62 1.73-.62-1.73-1.73-.62 1.73-.62Z"
        fill="currentColor"
      />
    </svg>
  )
}

export function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={onToggle}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          className="theme-icon"
          initial={{ opacity: 0, rotate: -45, scale: 0.65 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={{ opacity: 0, rotate: 45, scale: 0.65 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
        >
          {theme === 'dark' ? <CrescentStarIcon /> : <SunIcon />}
        </motion.span>
      </AnimatePresence>
    </button>
  )
}
