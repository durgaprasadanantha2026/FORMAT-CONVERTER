/**
 * Magic-byte verification. Extensions are never trusted: a file that claims to be
 * a PNG but starts with an executable header is rejected before any converter runs.
 */

export interface SniffResult {
  /** Detected family, e.g. "png", "zip", "pdf", or null when there is no signature. */
  kind: string | null
  executable: string | null
  text: boolean
}

const EXECUTABLE_SIGNATURES: { label: string; bytes: number[]; offset?: number }[] = [
  { label: 'Windows executable (PE)', bytes: [0x4d, 0x5a] },
  { label: 'ELF binary', bytes: [0x7f, 0x45, 0x4c, 0x46] },
  { label: 'Mach-O binary', bytes: [0xfe, 0xed, 0xfa, 0xce] },
  { label: 'Mach-O binary', bytes: [0xce, 0xfa, 0xed, 0xfe] },
  { label: 'Mach-O binary', bytes: [0xfe, 0xed, 0xfa, 0xcf] },
  { label: 'Mach-O universal binary', bytes: [0xca, 0xfe, 0xba, 0xbe] },
  { label: 'Java class', bytes: [0xca, 0xfe, 0xba, 0xbe] },
  { label: 'Windows shortcut', bytes: [0x4c, 0x00, 0x00, 0x00, 0x01, 0x14, 0x02, 0x00] },
]

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[offset + i] !== signature[i]) return false
  }
  return true
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...Array.from(bytes.slice(start, end)))
}

const TEXTUAL_KINDS = new Set([
  'json',
  'xml',
  'yaml',
  'toml',
  'text',
  'csv',
  'env',
  'md',
  'html',
  'svg',
  'base64',
])

export function sniff(bytes: Uint8Array): SniffResult {
  const executable =
    EXECUTABLE_SIGNATURES.find((sig) => startsWith(bytes, sig.bytes, sig.offset ?? 0))?.label ?? null
  if (executable) return { kind: null, executable, text: false }

  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { kind: 'png', executable: null, text: false }
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { kind: 'jpg', executable: null, text: false }
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return { kind: 'gif', executable: null, text: false }
  if (startsWith(bytes, [0x42, 0x4d])) return { kind: 'bmp', executable: null, text: false }
  if (startsWith(bytes, [0x00, 0x00, 0x01, 0x00])) return { kind: 'ico', executable: null, text: false }
  if (startsWith(bytes, [0x49, 0x49, 0x2a, 0x00]) || startsWith(bytes, [0x4d, 0x4d, 0x00, 0x2a])) {
    return { kind: 'tiff', executable: null, text: false }
  }
  if (ascii(bytes, 0, 4) === 'RIFF') {
    const subtype = ascii(bytes, 8, 12)
    if (subtype === 'WEBP') return { kind: 'webp', executable: null, text: false }
    if (subtype === 'WAVE') return { kind: 'wav', executable: null, text: false }
    if (subtype === 'AVI ') return { kind: 'avi', executable: null, text: false }
  }
  if (ascii(bytes, 4, 8) === 'ftyp') {
    const brand = ascii(bytes, 8, 12)
    if (['avif', 'avis'].includes(brand)) return { kind: 'avif', executable: null, text: false }
    if (['heic', 'heix', 'hevc', 'mif1', 'msf1'].includes(brand)) {
      return { kind: 'heic', executable: null, text: false }
    }
    if (['qt  '].includes(brand)) return { kind: 'mov', executable: null, text: false }
    if (['M4A ', 'M4B '].includes(brand)) return { kind: 'm4a', executable: null, text: false }
    return { kind: 'mp4', executable: null, text: false }
  }
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return { kind: 'pdf', executable: null, text: false }
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || startsWith(bytes, [0x50, 0x4b, 0x05, 0x06])) {
    return { kind: 'zip', executable: null, text: false }
  }
  if (startsWith(bytes, [0x1f, 0x8b])) return { kind: 'targz', executable: null, text: false }
  if (startsWith(bytes, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) {
    return { kind: '7z', executable: null, text: false }
  }
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    return { kind: 'ole', executable: null, text: false }
  }
  if (ascii(bytes, 0, 4) === 'fLaC') return { kind: 'flac', executable: null, text: false }
  if (ascii(bytes, 0, 4) === 'OggS') return { kind: 'ogg', executable: null, text: false }
  if (ascii(bytes, 0, 4) === 'FORM') return { kind: 'aiff', executable: null, text: false }
  if (ascii(bytes, 0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) {
    return { kind: 'mp3', executable: null, text: false }
  }
  if (startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return { kind: 'mkv', executable: null, text: false }
  if (ascii(bytes, 0, 3) === 'FLV') return { kind: 'flv', executable: null, text: false }
  if (startsWith(bytes, [0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11])) {
    return { kind: 'wma', executable: null, text: false }
  }

  // No binary signature: decide between text and an unknown binary blob.
  const sample = bytes.slice(0, 2048)
  let control = 0
  for (const byte of sample) {
    if (byte === 0) return { kind: null, executable: null, text: false }
    if (byte < 9 || (byte > 13 && byte < 32)) control += 1
  }
  const textual = sample.length > 0 && control / sample.length < 0.02
  if (!textual) return { kind: null, executable: null, text: false }

  const head = new TextDecoder('utf-8', { fatal: false })
    .decode(sample)
    .replace(/^\uFEFF/, '')
    .trimStart()
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) {
    return { kind: 'svg', executable: null, text: true }
  }
  if (head.startsWith('<?xml')) return { kind: 'xml', executable: null, text: true }
  if (head.startsWith('<')) return { kind: 'html', executable: null, text: true }
  if (head.startsWith('{') || head.startsWith('[')) return { kind: 'json', executable: null, text: true }
  if (head.startsWith('---')) return { kind: 'yaml', executable: null, text: true }
  if (/^[A-Za-z0-9_.[\]-]+\s*=/.test(head)) return { kind: 'env', executable: null, text: true }
  if (head.includes('\t') && (head.includes('\n') || head.includes('\r'))) {
    return { kind: 'tsv', executable: null, text: true }
  }
  if (head.includes(',') && (head.includes('\n') || head.includes('\r'))) {
    return { kind: 'csv', executable: null, text: true }
  }

  return { kind: 'text', executable: null, text: true }
}

export function isTextualKind(kind: string | null): boolean {
  return kind !== null && TEXTUAL_KINDS.has(kind)
}

export interface VerifyOutcome {
  ok: boolean
  reason?: string
  sniffed: SniffResult
}

const ARCHIVE_CONTAINER_TARGETS = new Set(['docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'epub', 'zip'])
const OLE_TARGETS = new Set(['doc', 'xls', 'ppt'])

/**
 * Confirms that the declared format matches the bytes we actually received.
 * Container formats (DOCX/XLSX/PPTX/ODT/ODS/ODP/EPUB) are all ZIP-based.
 */
export function verifyFile(declared: string | null, bytes: Uint8Array): VerifyOutcome {
  const sniffed = sniff(bytes)
  if (sniffed.executable) {
    return {
      ok: false,
      reason: `${sniffed.executable} detected. Executables and scripts are refused by design.`,
      sniffed,
    }
  }
  if (!declared) return { ok: false, reason: 'Unknown file type.', sniffed }

  const kind = sniffed.kind
  if (ARCHIVE_CONTAINER_TARGETS.has(declared)) {
    if (kind === 'zip') return { ok: true, sniffed }
    const expected = declared === 'zip' ? 'a ZIP archive' : `a ZIP-based ${declared.toUpperCase()} container`
    return { ok: false, reason: `Expected ${expected}, found ${kind ?? 'unrecognised data'}.`, sniffed }
  }
  if (OLE_TARGETS.has(declared)) {
    if (kind === 'ole') return { ok: true, sniffed }
    return { ok: false, reason: `Expected a legacy Office container for ${declared.toUpperCase()}, found ${kind ?? 'unknown data'}.`, sniffed }
  }
  // BIN is a raw container: any non-executable payload is accepted as-is.
  if (declared === 'bin') return { ok: true, sniffed }
  if (declared === 'tar') {
    if (kind === 'targz' || kind === null) return { ok: true, sniffed }
    return { ok: false, reason: 'That does not look like a TAR archive.', sniffed }
  }
  if (declared === 'targz') {
    if (kind === 'targz') return { ok: true, sniffed }
    return { ok: false, reason: 'Expected gzip-compressed data for TAR.GZ.', sniffed }
  }
  if (declared === 'txt' || declared === 'md' || declared === 'base64') {
    if (!sniffed.text) return { ok: false, reason: 'That file contains binary data, not text.', sniffed }
    return { ok: true, sniffed }
  }
  if (declared === 'svg') {
    if (kind === 'svg' || (sniffed.text && kind === 'xml')) return { ok: true, sniffed }
    if (sniffed.text) return { ok: true, sniffed }
    return { ok: false, reason: 'Expected SVG markup.', sniffed }
  }
  if (declared === 'csv' || declared === 'tsv' || declared === 'env') {
    if (!sniffed.text) return { ok: false, reason: 'That file contains binary data, not delimited text.', sniffed }
    return { ok: true, sniffed }
  }
  if (declared === 'yaml' || declared === 'toml' || declared === 'json' || declared === 'xml' || declared === 'html') {
    if (!sniffed.text) return { ok: false, reason: 'That file is not text, so it cannot be parsed as markup.', sniffed }
    return { ok: true, sniffed }
  }

  if (kind === declared) return { ok: true, sniffed }
  if (kind === null) {
    return { ok: true, sniffed }
  }
  return {
    ok: false,
    reason: `Content is ${kind.toUpperCase()}, but the file is named as ${declared.toUpperCase()}. Rename it or convert from the real type.`,
    sniffed,
  }
}
