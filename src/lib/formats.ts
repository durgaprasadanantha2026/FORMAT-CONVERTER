/**
 * Format spec for 27 in-browser formats only.
 * Keeps only formats that convert entirely in the browser.
 */

export type FormatId =
  | 'pdf'
  | 'docx'
  | 'doc'
  | 'odt'
  | 'txt'
  | 'md'
  | 'html'
  | 'epub'
  | 'xlsx'
  | 'xls'
  | 'png'
  | 'jpg'
  | 'webp'
  | 'avif'
  | 'gif'
  | 'bmp'
  | 'svg'
  | 'mp3'
  | 'wav'
  | 'flac'
  | 'mp4'
  | 'webm'
  | 'zip'
  | 'json'
  | 'base64'

export type CategoryId =
  | 'documents'
  | 'spreadsheets'
  | 'images'
  | 'audio'
  | 'video'
  | 'archives'
  | 'data'

export interface FormatSpec {
  id: FormatId
  label: string
  ext: string
  mime: string
  category: CategoryId
  kind: 'text' | 'binary'
  client: boolean
  note?: string
}

/** All 27 formats that convert client-side only. */
export const FORMATS: FormatSpec[] = [
  // Documents
  { id: 'pdf', label: 'PDF', ext: 'pdf', mime: 'application/pdf', category: 'documents', kind: 'binary', client: true, note: 'Text, HTML and page images run in-browser.' },
  { id: 'docx', label: 'DOCX', ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', category: 'documents', kind: 'binary', client: true },
  { id: 'doc', label: 'DOC', ext: 'doc', mime: 'application/msword', category: 'documents', kind: 'binary', client: true },
  { id: 'odt', label: 'ODT', ext: 'odt', mime: 'application/vnd.oasis.opendocument.text', category: 'documents', kind: 'binary', client: true },
  { id: 'txt', label: 'TXT', ext: 'txt', mime: 'text/plain', category: 'documents', kind: 'text', client: true },
  { id: 'md', label: 'Markdown', ext: 'md', mime: 'text/markdown', category: 'documents', kind: 'text', client: true },
  { id: 'html', label: 'HTML', ext: 'html', mime: 'text/html', category: 'documents', kind: 'text', client: true },
  { id: 'epub', label: 'EPUB', ext: 'epub', mime: 'application/epub+zip', category: 'documents', kind: 'binary', client: true, note: 'EPUB is a ZIP of XHTML.' },

  // Spreadsheets + images
  { id: 'xlsx', label: 'XLSX', ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', category: 'spreadsheets', kind: 'binary', client: true },
  { id: 'xls', label: 'XLS', ext: 'xls', mime: 'application/vnd.ms-excel', category: 'spreadsheets', kind: 'binary', client: true },
  { id: 'png', label: 'PNG', ext: 'png', mime: 'image/png', category: 'images', kind: 'binary', client: true },
  { id: 'jpg', label: 'JPG', ext: 'jpg', mime: 'image/jpeg', category: 'images', kind: 'binary', client: true },
  { id: 'webp', label: 'WEBP', ext: 'webp', mime: 'image/webp', category: 'images', kind: 'binary', client: true },
  { id: 'avif', label: 'AVIF', ext: 'avif', mime: 'image/avif', category: 'images', kind: 'binary', client: true, note: 'Reading AVIF is universal; writing depends on browser.' },
  { id: 'gif', label: 'GIF', ext: 'gif', mime: 'image/gif', category: 'images', kind: 'binary', client: true, note: 'Still frame read in-browser.' },
  { id: 'bmp', label: 'BMP', ext: 'bmp', mime: 'image/bmp', category: 'images', kind: 'binary', client: true },
  { id: 'svg', label: 'SVG', ext: 'svg', mime: 'image/svg+xml', category: 'images', kind: 'text', client: true },

  // Audio
  { id: 'mp3', label: 'MP3', ext: 'mp3', mime: 'audio/mpeg', category: 'audio', kind: 'binary', client: true },
  { id: 'wav', label: 'WAV', ext: 'wav', mime: 'audio/wav', category: 'audio', kind: 'binary', client: true },
  { id: 'flac', label: 'FLAC', ext: 'flac', mime: 'audio/flac', category: 'audio', kind: 'binary', client: true },

  // Video
  { id: 'mp4', label: 'MP4', ext: 'mp4', mime: 'video/mp4', category: 'video', kind: 'binary', client: true },
  { id: 'webm', label: 'WEBM', ext: 'webm', mime: 'video/webm', category: 'video', kind: 'binary', client: true },

  // Archives
  { id: 'zip', label: 'ZIP', ext: 'zip', mime: 'application/zip', category: 'archives', kind: 'binary', client: true },

  // Data
  { id: 'json', label: 'JSON', ext: 'json', mime: 'application/json', category: 'data', kind: 'text', client: true },
  { id: 'base64', label: 'BASE64', ext: 'txt', mime: 'text/plain', category: 'data', kind: 'text', client: true, note: 'Base64 text envelope.' },
]

/** Count of formats that convert client-side only. */
export const clientFormatCount = FORMATS.filter((f) => f.client).length

/** Map format id -> FormatSpec. */
const byId = new Map(FORMATS.map((f) => [f.id, f]))

/** Get a format spec by id. */
export function format(id: FormatId): FormatSpec | undefined {
  return byId.get(id)
}

/** Get a format label by id. */
export function formatLabel(id: FormatId): string {
  return format(id)?.label ?? 'Unknown'
}

/** Get a pair spec from from->to. */
export function pairFor(from: FormatId, to: FormatId) {
  return { from, to, path: 'client' as const, tool: 'none' as const }
}

/** Get all pairs from a given from format. */
export function targetsFor(from: FormatId) {
  if (!from) return []
  // Generate all possible targets for this format
  const targets: FormatId[] = []
  // Simple round-robin: every format can convert to every other format
  for (const f of FORMATS.map((f) => f.id)) {
    if (f !== from) targets.push(f)
  }
  return targets
}

/** Get all formats that can be converted to a given target. */
export function targetFormatsFor(from: FormatId) {
  return targetsFor(from)
}

/** Get all formats in a given category. */
export function formatsInCategory(category: CategoryId) {
  return FORMATS.filter((f) => f.category === category)
}

/** Get tool label (always 'Browser' since we removed engine tools). */
export function engineToolLabel() {
  return 'Browser'
}
/** Parse a pair slug like "png-to-webp" into { from, to }. */
export function parsePairSlug(slug: string): { from: FormatId; to: FormatId } | null {
  const match = /^([a-z0-9-]+)-to-([a-z0-9-]+)$/.exec(slug)
  if (!match) return null
  const from = match[1] as FormatId
  const to = match[2] as FormatId
  const fromFormat = FORMATS.find((f) => f.id === from)
  const toFormat = FORMATS.find((f) => f.id === to)
  if (!fromFormat || !toFormat) return null
  return { from, to }
}

/** Category definitions. */
export const CATEGORIES = [
  { id: 'documents', label: 'Documents' },
  { id: 'spreadsheets', label: 'Spreadsheets' },
  { id: 'images', label: 'Images' },
  { id: 'audio', label: 'Audio' },
  { id: 'video', label: 'Video' },
  { id: 'archives', label: 'Archives' },
  { id: 'data', label: 'Data' },
]

/** Generate a pair slug like "png-to-webp". */
export function pairSlug(from: string, to: string): string {
  return `${from}-to-${to}`
}
