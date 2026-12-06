import { FORMATS } from './formats'

export function formatBytes(bytes: number, digits = 1): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  const rounded = value >= 100 ? Math.round(value) : Number(value.toFixed(digits))
  return `${rounded} ${units[unit]}`
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—'
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

export function sizeDelta(before: number, after: number): string {
  if (!before || !after) return ''
  const change = ((after - before) / before) * 100
  const sign = change > 0 ? '+' : ''
  return `${sign}${change.toFixed(0)}%`
}

const EXTENSION_ALIASES: Record<string, string> = {
  jpeg: 'jpg',
  jpe: 'jpg',
  tif: 'tiff',
  heif: 'heic',
  yml: 'yaml',
  htm: 'html',
  markdown: 'md',
  mdown: 'md',
  tgz: 'targz',
  gz: 'targz',
  text: 'txt',
  odg: 'odp',
  key: 'pptx',
  b64: 'base64',
}

/** Longest-extension-first lookup so "archive.tar.gz" resolves to targz. */
export function formatFromFileName(name: string): string | null {
  const lower = name.toLowerCase()
  const candidates = [...FORMATS.map((f) => f.ext), ...Object.keys(EXTENSION_ALIASES)].sort(
    (a, b) => b.length - a.length,
  )
  for (const ext of candidates) {
    if (lower.endsWith('.' + ext)) {
      const normalized = EXTENSION_ALIASES[ext] ?? ext
      // Only ids the registry knows about can start a conversion.
      if (FORMATS.some((spec) => spec.id === normalized)) return normalized
    }
  }
  return null
}

export function sanitizeFileName(name: string): string {
  return (
    name
      .replace(/[\\u0000-\\u001f\\u007f]/g, '')
      .replace(/[\\\\/]+/g, '-')
      .replace(/\\.{2,}/g, '.')
      .replace(/^[.\\s]+/, '')
      .slice(0, 180) || 'untitled'
  )
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = sanitizeFileName(name)
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function isTextual(mime: string, name: string): boolean {
  if (mime.startsWith('text/')) return true
  if (/(json|xml|yaml|toml|javascript|x-sh|svg)/i.test(mime)) return true
  return /\\.(txt|md|html|csv|tsv|json|ya?ml|xml|toml|env|svg|log)$/i.test(name)
}

export function makeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `job-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}