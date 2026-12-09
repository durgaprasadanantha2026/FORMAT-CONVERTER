/**
 * Format registry for the browser-only build.
 *
 * Every format keeps a short note so the catalogue never renders a bare dash,
 * and `ROUTES` lists the conversions this build can actually finish in-tab.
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
  | 'bin'
  | 'zip'
  | 'json'
  | 'yaml'
  | 'csv'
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
  note: string
}

const DORMANT = 'No in-browser route in this build — it needs a native codec.'

/** All 27 catalogue formats. */
export const FORMATS: FormatSpec[] = [
  // Documents
  {
    id: 'pdf',
    label: 'PDF',
    ext: 'pdf',
    mime: 'application/pdf',
    category: 'documents',
    kind: 'binary',
    client: true,
    note: 'Text, HTML and page images are rendered in-browser.',
  },
  {
    id: 'docx',
    label: 'DOCX',
    ext: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    category: 'documents',
    kind: 'binary',
    client: false,
    note: DORMANT,
  },
  {
    id: 'doc',
    label: 'DOC',
    ext: 'doc',
    mime: 'application/msword',
    category: 'documents',
    kind: 'binary',
    client: false,
    note: DORMANT,
  },
  {
    id: 'odt',
    label: 'ODT',
    ext: 'odt',
    mime: 'application/vnd.oasis.opendocument.text',
    category: 'documents',
    kind: 'binary',
    client: false,
    note: DORMANT,
  },
  {
    id: 'txt',
    label: 'TXT',
    ext: 'txt',
    mime: 'text/plain',
    category: 'documents',
    kind: 'text',
    client: true,
    note: 'Plain text, written out as HTML or Markdown.',
  },
  {
    id: 'md',
    label: 'Markdown',
    ext: 'md',
    mime: 'text/markdown',
    category: 'documents',
    kind: 'text',
    client: true,
    note: 'Markdown rendered to HTML, or flattened to text.',
  },
  {
    id: 'html',
    label: 'HTML',
    ext: 'html',
    mime: 'text/html',
    category: 'documents',
    kind: 'text',
    client: true,
    note: 'HTML converted to Markdown or readable text.',
  },
  {
    id: 'epub',
    label: 'EPUB',
    ext: 'epub',
    mime: 'application/epub+zip',
    category: 'documents',
    kind: 'binary',
    client: true,
    note: 'An EPUB is a ZIP of XHTML; chapters extract to text or HTML.',
  },

  // Spreadsheets
  {
    id: 'xlsx',
    label: 'XLSX',
    ext: 'xlsx',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    category: 'spreadsheets',
    kind: 'binary',
    client: true,
    note: 'Every sheet flattens to CSV, TSV or JSON.',
  },
  {
    id: 'xls',
    label: 'XLS',
    ext: 'xls',
    mime: 'application/vnd.ms-excel',
    category: 'spreadsheets',
    kind: 'binary',
    client: true,
    note: 'Legacy workbooks read in-browser, then written as CSV, TSV or JSON.',
  },

  // Images
  {
    id: 'png',
    label: 'PNG',
    ext: 'png',
    mime: 'image/png',
    category: 'images',
    kind: 'binary',
    client: true,
    note: 'Re-encoded with canvas to JPG, WEBP, AVIF or PDF.',
  },
  {
    id: 'jpg',
    label: 'JPG',
    ext: 'jpg',
    mime: 'image/jpeg',
    category: 'images',
    kind: 'binary',
    client: true,
    note: 'Re-encoded to PNG, WEBP, AVIF or a single-page PDF.',
  },
  {
    id: 'webp',
    label: 'WEBP',
    ext: 'webp',
    mime: 'image/webp',
    category: 'images',
    kind: 'binary',
    client: true,
    note: 'Decoded natively and re-encoded to PNG, JPG, AVIF or PDF.',
  },
  {
    id: 'avif',
    label: 'AVIF',
    ext: 'avif',
    mime: 'image/avif',
    category: 'images',
    kind: 'binary',
    client: true,
    note: 'Reading is universal; writing is offered only when the browser can encode it.',
  },
  {
    id: 'gif',
    label: 'GIF',
    ext: 'gif',
    mime: 'image/gif',
    category: 'images',
    kind: 'binary',
    client: true,
    note: 'The first frame is read in-browser and written as PNG, JPG, WEBP or PDF.',
  },
  {
    id: 'bmp',
    label: 'BMP',
    ext: 'bmp',
    mime: 'image/bmp',
    category: 'images',
    kind: 'binary',
    client: true,
    note: 'Read by canvas, then re-encoded to PNG, JPG, WEBP or PDF.',
  },
  {
    id: 'svg',
    label: 'SVG',
    ext: 'svg',
    mime: 'image/svg+xml',
    category: 'images',
    kind: 'text',
    client: true,
    note: 'Rasterised at 2× and re-encoded to PNG, JPG, WEBP or PDF.',
  },

  // Audio
  {
    id: 'mp3',
    label: 'MP3',
    ext: 'mp3',
    mime: 'audio/mpeg',
    category: 'audio',
    kind: 'binary',
    client: false,
    note: DORMANT,
  },
  {
    id: 'wav',
    label: 'WAV',
    ext: 'wav',
    mime: 'audio/wav',
    category: 'audio',
    kind: 'binary',
    client: false,
    note: DORMANT,
  },
  {
    id: 'flac',
    label: 'FLAC',
    ext: 'flac',
    mime: 'audio/flac',
    category: 'audio',
    kind: 'binary',
    client: false,
    note: DORMANT,
  },

  // Video
  {
    id: 'mp4',
    label: 'MP4',
    ext: 'mp4',
    mime: 'video/mp4',
    category: 'video',
    kind: 'binary',
    client: false,
    note: DORMANT,
  },
  {
    id: 'webm',
    label: 'WEBM',
    ext: 'webm',
    mime: 'video/webm',
    category: 'video',
    kind: 'binary',
    client: false,
    note: DORMANT,
  },

  // Archives
  {
    id: 'bin',
    label: 'BIN',
    ext: 'bin',
    mime: 'application/octet-stream',
    category: 'archives',
    kind: 'binary',
    client: true,
    note: 'Raw binary wrapped into a ZIP container, or written out as base64 text.',
  },
  {
    id: 'zip',
    label: 'ZIP',
    ext: 'zip',
    mime: 'application/zip',
    category: 'archives',
    kind: 'binary',
    client: false,
    note: 'Written from BIN files in-browser; opening an existing ZIP still needs a native tool.',
  },

  // Data
  {
    id: 'json',
    label: 'JSON',
    ext: 'json',
    mime: 'application/json',
    category: 'data',
    kind: 'text',
    client: true,
    note: 'Re-serialised to YAML, XML, TOML, ENV, CSV or TSV.',
  },
  {
    id: 'yaml',
    label: 'YAML',
    ext: 'yaml',
    mime: 'application/x-yaml',
    category: 'data',
    kind: 'text',
    client: true,
    note: 'Parsed and rewritten as JSON, XML, TOML, ENV, CSV or TSV.',
  },
  {
    id: 'csv',
    label: 'CSV',
    ext: 'csv',
    mime: 'text/csv',
    category: 'data',
    kind: 'text',
    client: true,
    note: 'Comma-separated rows to XLSX, TSV, JSON, YAML, XML, TOML or ENV.',
  },
  {
    id: 'base64',
    label: 'BASE64',
    ext: 'base64',
    mime: 'text/plain',
    category: 'data',
    kind: 'text',
    client: true,
    note: 'Wrap any file as base64 text, or open a .base64 or .b64 file and decode it back to text.',
  },
]

const IMAGE_SOURCES: FormatId[] = ['png', 'jpg', 'webp', 'avif', 'gif', 'bmp', 'svg']
const IMAGE_TARGETS: FormatId[] = ['png', 'jpg', 'webp', 'avif', 'pdf']

/** Conversions this build can finish without a native tool. */
const ROUTES: Partial<Record<FormatId, FormatId[]>> = {
  pdf: ['txt', 'html', 'png', 'jpg'],
  txt: ['md', 'html'],
  md: ['html', 'txt'],
  html: ['md', 'txt'],
  epub: ['txt', 'html'],
  xlsx: ['csv', 'json'],
  xls: ['csv', 'json'],
  csv: ['xlsx', 'json', 'yaml'],
  json: ['yaml', 'csv'],
  yaml: ['json', 'csv'],
  base64: ['txt', 'json', 'yaml', 'csv'],
  bin: ['zip', 'base64'],
}

for (const id of IMAGE_SOURCES) {
  ROUTES[id] = IMAGE_TARGETS.filter((target) => target !== id)
}

/** Map format id -> FormatSpec. */
const byId = new Map(FORMATS.map((format) => [format.id, format]))

/** Get a format spec by id. */
export function format(id: FormatId): FormatSpec | undefined {
  return byId.get(id)
}

/** Get a format label by id. */
export function formatLabel(id: FormatId): string {
  return format(id)?.label ?? String(id ?? '').toUpperCase()
}

/** Every target this build can write from the given source. */
export function targetsFor(from: FormatId): FormatId[] {
  return ROUTES[from] ?? []
}

/** True when at least one in-browser conversion starts from this format. */
export function hasRoute(from: FormatId | null | undefined): boolean {
  if (!from) return false
  return targetsFor(from).length > 0
}

/** A valid pair, or null when this build has no route for it. */
export function pairFor(from: FormatId, to: FormatId) {
  if (!format(from) || !format(to)) return null
  if (!targetsFor(from).includes(to)) return null
  return { from, to, path: 'client' as const, tool: 'none' as const }
}

/** Old name kept for callers that ask for targets the other way round. */
export function targetFormatsFor(from: FormatId) {
  return targetsFor(from)
}

/** Get all formats in a given category. */
export function formatsInCategory(category: CategoryId) {
  return FORMATS.filter((item) => item.category === category)
}

/** Sources that can write this format, even when it cannot be read back. */
export function incomingFor(to: FormatId): FormatId[] {
  return FORMATS.filter((item) => targetsFor(item.id).includes(to)).map((item) => item.id)
}

/** Catalogue formats this build cannot convert at all. */
export const dormantFormats = FORMATS.filter((item) => !hasRoute(item.id))

/** How many catalogue formats actually convert inside the tab. */
export const clientFormatCount = FORMATS.filter((item) => hasRoute(item.id)).length

/** How many distinct in-browser conversion routes exist. */
export const conversionRouteCount = FORMATS.reduce((total, item) => total + targetsFor(item.id).length, 0)

/** Tool label (always Browser since the native engine is gone). */
export function engineToolLabel() {
  return 'Browser'
}

/** Parse a pair slug like "png-to-webp" into { from, to }. */
export function parsePairSlug(slug: string): { from: FormatId; to: FormatId } | null {
  const match = /^([a-z0-9-]+)-to-([a-z0-9-]+)$/.exec(slug)
  if (!match) return null
  const from = match[1] as FormatId
  const to = match[2] as FormatId
  if (!byId.has(from) || !byId.has(to)) return null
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
] as const

/** Generate a pair slug like "png-to-webp". */
export function pairSlug(from: string, to: string): string {
  return `${from}-to-${to}`
}

/** Short, hand-picked list of routes that actually work. */
export const POPULAR_PAIRS: { from: FormatId; to: FormatId }[] = [
  { from: 'pdf', to: 'txt' },
  { from: 'pdf', to: 'png' },
  { from: 'png', to: 'jpg' },
  { from: 'jpg', to: 'webp' },
  { from: 'webp', to: 'png' },
  { from: 'png', to: 'pdf' },
  { from: 'svg', to: 'png' },
  { from: 'xlsx', to: 'csv' },
  { from: 'csv', to: 'json' },
  { from: 'json', to: 'yaml' },
  { from: 'md', to: 'html' },
  { from: 'epub', to: 'txt' },
  { from: 'bin', to: 'zip' },
]
