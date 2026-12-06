const THEME_KEY = 'omniconvert.theme'
const KEEP_KEY = 'omniconvert.keepResults'

export type Theme = 'dark' | 'light'

export function loadTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    /* storage can be blocked; the dark default still works */
  }
  return 'dark'
}

export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    /* ignore */
  }
}

export function loadKeepResults(): boolean {
  try {
    return localStorage.getItem(KEEP_KEY) === 'true'
  } catch {
    return false
  }
}

export function saveKeepResults(value: boolean): void {
  try {
    localStorage.setItem(KEEP_KEY, String(value))
  } catch {
    /* ignore */
  }
}