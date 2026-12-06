#!/usr/bin/env node
/**
 * OmniConvert local offline engine.
 *
 * A deliberately small HTTP service on 127.0.0.1. It shells out to LibreOffice,
 * FFmpeg, 7-Zip and ImageMagick with argument arrays (never a shell string),
 * keeps every job inside its own temp directory, and deletes that directory as
 * soon as the result has been read. No outbound requests are made.
 */
import http from 'node:http'
import { spawn, spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const VERSION = '1.0.0'
const HOST = process.env.OMNICONVERT_HOST ?? '127.0.0.1'
const requestedPort = Number.parseInt(process.env.OMNICONVERT_PORT || process.env.PORT || '8787', 10)
const PORT = Number.isInteger(requestedPort) && requestedPort > 0 && requestedPort < 65536 ? requestedPort : 8787
const MAX_INPUT_BYTES = 220 * 1024 * 1024
const MAX_OUTPUT_BYTES = 500 * 1024 * 1024
const JOB_TIMEOUT_MS = 180_000
const TEMP_ROOT = path.join(os.tmpdir(), 'omniconvert-jobs')
const ALLOWED_ORIGINS = new Set(
  (process.env.OMNICONVERT_ALLOWED_ORIGINS ??
    'http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:4173,http://localhost:4173')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
)

const FORMATS = {
  pdf: { ext: 'pdf', mime: 'application/pdf' },
  docx: {
    ext: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  doc: { ext: 'doc', mime: 'application/msword' },
  odt: { ext: 'odt', mime: 'application/vnd.oasis.opendocument.text' },
  rtf: { ext: 'rtf', mime: 'application/rtf' },
  txt: { ext: 'txt', mime: 'text/plain; charset=utf-8' },
  md: { ext: 'md', mime: 'text/markdown; charset=utf-8' },
  html: { ext: 'html', mime: 'text/html; charset=utf-8' },
  epub: { ext: 'epub', mime: 'application/epub+zip' },
  xlsx: {
    ext: 'xlsx',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  xls: { ext: 'xls', mime: 'application/vnd.ms-excel' },
  ods: { ext: 'ods', mime: 'application/vnd.oasis.opendocument.spreadsheet' },
  csv: { ext: 'csv', mime: 'text/csv; charset=utf-8' },
  tsv: { ext: 'tsv', mime: 'text/tab-separated-values; charset=utf-8' },
  pptx: {
    ext: 'pptx',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  ppt: { ext: 'ppt', mime: 'application/vnd.ms-powerpoint' },
  odp: { ext: 'odp', mime: 'application/vnd.oasis.opendocument.presentation' },
  png: { ext: 'png', mime: 'image/png' },
  jpg: { ext: 'jpg', mime: 'image/jpeg' },
  webp: { ext: 'webp', mime: 'image/webp' },
  avif: { ext: 'avif', mime: 'image/avif' },
  gif: { ext: 'gif', mime: 'image/gif' },
  bmp: { ext: 'bmp', mime: 'image/bmp' },
  tiff: { ext: 'tiff', mime: 'image/tiff' },
  ico: { ext: 'ico', mime: 'image/x-icon' },
  svg: { ext: 'svg', mime: 'image/svg+xml' },
  heic: { ext: 'heic', mime: 'image/heic' },
  mp3: { ext: 'mp3', mime: 'audio/mpeg' },
  wav: { ext: 'wav', mime: 'audio/wav' },
  flac: { ext: 'flac', mime: 'audio/flac' },
  aac: { ext: 'aac', mime: 'audio/aac' },
  m4a: { ext: 'm4a', mime: 'audio/mp4' },
  ogg: { ext: 'ogg', mime: 'audio/ogg' },
  opus: { ext: 'opus', mime: 'audio/opus' },
  wma: { ext: 'wma', mime: 'audio/x-ms-wma' },
  aiff: { ext: 'aiff', mime: 'audio/aiff' },
  mp4: { ext: 'mp4', mime: 'video/mp4' },
  webm: { ext: 'webm', mime: 'video/webm' },
  mkv: { ext: 'mkv', mime: 'video/x-matroska' },
  mov: { ext: 'mov', mime: 'video/quicktime' },
  avi: { ext: 'avi', mime: 'video/x-msvideo' },
  flv: { ext: 'flv', mime: 'video/x-flv' },
  zip: { ext: 'zip', mime: 'application/zip' },
  tar: { ext: 'tar', mime: 'application/x-tar' },
  targz: { ext: 'tar.gz', mime: 'application/gzip' },
  '7z': { ext: '7z', mime: 'application/x-7z-compressed' },
  json: { ext: 'json', mime: 'application/json' },
  yaml: { ext: 'yaml', mime: 'application/yaml' },
  xml: { ext: 'xml', mime: 'application/xml' },
  toml: { ext: 'toml', mime: 'application/toml' },
  env: { ext: 'env', mime: 'text/plain; charset=utf-8' },
  base64: { ext: 'txt', mime: 'text/plain; charset=utf-8' },
}

const ZIP_CONTAINERS = new Set(['docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'epub', 'zip'])
const OLE_CONTAINERS = new Set(['doc', 'xls', 'ppt'])
const TEXT_FORMATS = new Set(['txt', 'md', 'html', 'csv', 'tsv', 'json', 'yaml', 'xml', 'toml', 'env', 'svg'])
const AUDIO_FORMATS = new Set(['mp3', 'wav', 'flac', 'aac', 'm4a', 'ogg', 'opus', 'wma', 'aiff'])
const VIDEO_FORMATS = new Set(['mp4', 'webm', 'mkv', 'mov', 'avi', 'flv'])
const LO_FROM = new Set(['docx', 'doc', 'odt', 'rtf', 'pdf', 'epub', 'html'])
const SLIDE_FORMATS = new Set(['pptx', 'ppt', 'odp'])

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// ── Tool discovery ───────────────────────────────────────────────────────────
function probe(candidates, args, marker) {
  for (const command of candidates) {
    const result = spawnSync(command, args, { timeout: 6000, windowsHide: true, encoding: 'utf8' })
    if (result.error) continue
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.toLowerCase()
    if (!output.includes(marker)) continue
    return command
  }
  return null
}

const tools = {
  soffice: probe(['soffice', 'libreoffice'], ['--version'], 'libreoffice'),
  ffmpeg: probe(['ffmpeg'], ['-version'], 'ffmpeg version'),
  sevenZip: probe(['7z', '7za', '7zz'], ['i'], '7-zip'),
  magick: probe(['magick'], ['-version'], 'imagemagick'),
  pdftoppm: probe(['pdftoppm'], ['-v'], 'pdftoppm'),
  pdftotext: probe(['pdftotext'], ['-v'], 'pdftotext'),
}

// ── Magic bytes ──────────────────────────────────────────────────────────────
const SIGNATURES = [
  { kind: 'png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { kind: 'jpg', bytes: [0xff, 0xd8, 0xff] },
  { kind: 'gif', bytes: [0x47, 0x49, 0x46, 0x38] },
  { kind: 'bmp', bytes: [0x42, 0x4d] },
  { kind: 'ico', bytes: [0x00, 0x00, 0x01, 0x00] },
  { kind: 'tiff', bytes: [0x49, 0x49, 0x2a, 0x00] },
  { kind: 'tiff', bytes: [0x4d, 0x4d, 0x00, 0x2a] },
  { kind: 'pdf', bytes: [0x25, 0x50, 0x44, 0x46] },
  { kind: 'zip', bytes: [0x50, 0x4b, 0x03, 0x04] },
  { kind: 'zip', bytes: [0x50, 0x4b, 0x05, 0x06] },
  { kind: 'targz', bytes: [0x1f, 0x8b] },
  { kind: '7z', bytes: [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c] },
  { kind: 'ole', bytes: [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] },
  { kind: 'flac', bytes: [0x66, 0x4c, 0x61, 0x43] },
  { kind: 'ogg', bytes: [0x4f, 0x67, 0x67, 0x53] },
  { kind: 'aiff', bytes: [0x46, 0x4f, 0x52, 0x4d] },
  { kind: 'mkv', bytes: [0x1a, 0x45, 0xdf, 0xa3] },
  { kind: 'flv', bytes: [0x46, 0x4c, 0x56] },
  { kind: 'wma', bytes: [0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11] },
]

const EXECUTABLE_SIGNATURES = [
  { label: 'Windows executable', bytes: [0x4d, 0x5a] },
  { label: 'ELF binary', bytes: [0x7f, 0x45, 0x4c, 0x46] },
  { label: 'Mach-O binary', bytes: [0xfe, 0xed, 0xfa, 0xce] },
  { label: 'Mach-O binary', bytes: [0xce, 0xfa, 0xed, 0xfe] },
  { label: 'Mach-O binary', bytes: [0xca, 0xfe, 0xba, 0xbe] },
]

function startsWith(buffer, signature) {
  if (buffer.length < signature.length) return false
  return signature.every((byte, index) => buffer[index] === byte)
}

function sniff(buffer) {
  for (const signature of EXECUTABLE_SIGNATURES) {
    if (startsWith(buffer, signature.bytes)) {
      return { kind: null, executable: signature.label, text: false }
    }
  }
  if (buffer.length >= 2 && buffer[0] === 0x23 && buffer[1] === 0x21) {
    return { kind: null, executable: 'script with a shebang', text: true }
  }
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF') {
    const subtype = buffer.subarray(8, 12).toString('ascii')
    if (subtype === 'WEBP') return { kind: 'webp', executable: null, text: false }
    if (subtype === 'WAVE') return { kind: 'wav', executable: null, text: false }
    if (subtype === 'AVI ') return { kind: 'avi', executable: null, text: false }
  }
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii')
    if (brand === 'avif' || brand === 'avis') return { kind: 'avif', executable: null, text: false }
    if (['heic', 'heix', 'hevc', 'mif1', 'msf1'].includes(brand)) {
      return { kind: 'heic', executable: null, text: false }
    }
    if (brand === 'M4A ') return { kind: 'm4a', executable: null, text: false }
    if (brand === 'qt  ') return { kind: 'mov', executable: null, text: false }
    return { kind: 'mp4', executable: null, text: false }
  }
  if (buffer.length >= 3 && buffer.subarray(0, 3).toString('ascii') === 'ID3') {
    return { kind: 'mp3', executable: null, text: false }
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) {
    return { kind: 'mp3', executable: null, text: false }
  }
  for (const signature of SIGNATURES) {
    if (startsWith(buffer, signature.bytes)) {
      return { kind: signature.kind, executable: null, text: false }
    }
  }
  let control = 0
  const sample = buffer.subarray(0, 2048)
  for (const byte of sample) {
    if (byte === 0) return { kind: null, executable: null, text: false }
    if (byte < 9 || (byte > 13 && byte < 32)) control += 1
  }
  return {
    kind: null,
    executable: null,
    text: sample.length > 0 && control / sample.length < 0.02,
  }
}

function verifySource(from, buffer) {
  const result = sniff(buffer)
  if (result.executable) {
    throw new HttpError(415, `${result.executable} detected. Uploads are limited to document, media and data formats.`)
  }
  if (ZIP_CONTAINERS.has(from) && result.kind !== 'zip') {
    throw new HttpError(415, `The file is not a ZIP-based ${from.toUpperCase()} container.`)
  }
  if (OLE_CONTAINERS.has(from) && result.kind !== 'ole') {
    throw new HttpError(415, `The file is not a legacy Office ${from.toUpperCase()} container.`)
  }
  if (from === 'targz' && result.kind !== 'targz') {
    throw new HttpError(415, 'The file is not gzip-compressed TAR data.')
  }
  if (from === '7z' && result.kind !== '7z') {
    throw new HttpError(415, 'The file is not a 7-Zip archive.')
  }
  if (TEXT_FORMATS.has(from) && !result.text) {
    throw new HttpError(415, `The file does not contain ${from.toUpperCase()} text.`)
  }
  if (!TEXT_FORMATS.has(from) && !ZIP_CONTAINERS.has(from) && !OLE_CONTAINERS.has(from)) {
    if (from === 'tar') return
    if (from === 'heic' && result.kind === 'heic') return
    if (result.kind && result.kind !== from) {
      throw new HttpError(
        415,
        `The file content is ${result.kind.toUpperCase()}, which does not match the declared ${from.toUpperCase()}.`,
      )
    }
    if (!result.kind) {
      throw new HttpError(415, `No ${from.toUpperCase()} signature was found in the file.`)
    }
  }
}

// ── Process helpers ──────────────────────────────────────────────────────────
function run(command, args, { cwd, timeoutMs = JOB_TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new HttpError(504, `${path.basename(command)} exceeded the ${Math.round(timeoutMs / 1000)}s job limit.`))
    }, timeoutMs)

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString()
      if (stdout.length > 2_000_000) stdout = stdout.slice(-1_000_000)
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString()
      if (stderr.length > 200_000) stderr = stderr.slice(-100_000)
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(new HttpError(500, `${path.basename(command)} could not be started: ${error.message}`))
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) {
        resolve({ stdout, stderr })
        return
      }
      const detail = stderr.trim().split('\n').filter(Boolean).slice(-3).join(' ')
      reject(
        new HttpError(
          500,
          `${path.basename(command)} exited with code ${code}.${detail ? ` ${detail.slice(0, 400)}` : ''}`,
        ),
      )
    })
  })
}

function sanitizeBaseName(name) {
  const base = String(name ?? 'file')
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    .replace(/\.\./g, '.')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[/\\:*?"<>|]/g, '-')
    .trim()
  const withoutExtension = base.replace(/\.[^.]+$/, '')
  return (withoutExtension || 'file').slice(0, 80)
}

function asciiName(name) {
  return name.replace(/[^\x20-\x7e]/g, '_')
}

function ensureInside(root, candidate) {
  const resolvedRoot = path.resolve(root)
  const resolved = path.resolve(candidate)
  if (resolved !== resolvedRoot && !resolved.startsWith(resolvedRoot + path.sep)) {
    throw new HttpError(400, 'The requested path is outside the job directory.')
  }
  return resolved
}

async function findOutput(directory, extension) {
  const files = await fs.readdir(directory)
  const match = files.find((file) => file.toLowerCase().endsWith(`.${extension}`))
  if (!match) {
    throw new HttpError(500, `The converter did not produce a .${extension} file.`)
  }
  return path.join(directory, match)
}

// ── LibreOffice ──────────────────────────────────────────────────────────────
function loFilter(from, to) {
  switch (to) {
    case 'pdf':
      if (SLIDE_FORMATS.has(from)) return 'pdf:impress_pdf_Export'
      if (from === 'xlsx' || from === 'xls' || from === 'ods') return 'pdf:calc_pdf_Export'
      return 'pdf:writer_pdf_Export'
    case 'docx':
      return 'docx:MS Word 2007 XML'
    case 'txt':
      return 'txt:Text (encoded):UTF8'
    case 'html':
      return 'html:HTML (StarWriter)'
    case 'epub':
      return 'epub:EPUB'
    default:
      return to
  }
}

async function libreOfficeConvert({ inputPath, from, to, jobDir, infilter }) {
  if (!tools.soffice) {
    throw new HttpError(501, 'LibreOffice was not found on this machine, so this conversion cannot run.')
  }
  const outDir = path.join(jobDir, 'lo-out')
  await fs.mkdir(outDir, { recursive: true })
  const args = [
    '--headless',
    '--norestore',
    '--nolockcheck',
    '--nodefault',
    '--nofirststartwizard',
    `-env:UserInstallation=${pathToFileURL(path.join(jobDir, 'lo-profile')).href}`,
  ]
  if (infilter) args.push(`--infilter=${infilter}`)
  args.push('--convert-to', loFilter(from, to), '--outdir', outDir, inputPath)

  await run(tools.soffice, args)
  return findOutput(outDir, FORMATS[to].ext)
}

// ── Small text/document writers (no dependencies) ────────────────────────────
function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function inlineMarkdown(text) {
  return text
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
}

function markdownToHtml(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const out = []
  let paragraph = []
  let list = null
  let fence = null

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      out.push(`<p>${inlineMarkdown(paragraph.join(' '))}</p>`)
      paragraph = []
    }
  }
  const closeList = () => {
    if (list) {
      out.push(`</${list}>`)
      list = null
    }
  }

  for (const raw of lines) {
    const line = raw.replace(/\t/g, '    ')
    if (fence) {
      if (line.trim().startsWith('```')) {
        out.push(`<pre><code>${escapeXml(fence.lines.join('\n'))}</code></pre>`)
        fence = null
      } else {
        fence.lines.push(raw)
      }
      continue
    }
    if (line.trim().startsWith('```')) {
      flushParagraph()
      closeList()
      fence = { lines: [] }
      continue
    }
    if (!line.trim()) {
      flushParagraph()
      closeList()
      continue
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      flushParagraph()
      closeList()
      const level = heading[1].length
      out.push(`<h${level}>${inlineMarkdown(escapeXml(heading[2].trim()))}</h${level}>`)
      continue
    }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      flushParagraph()
      closeList()
      out.push('<hr />')
      continue
    }
    const bullet = /^\s*[-*+]\s+(.*)$/.exec(line)
    if (bullet) {
      flushParagraph()
      if (list !== 'ul') {
        closeList()
        out.push('<ul>')
        list = 'ul'
      }
      out.push(`<li>${inlineMarkdown(escapeXml(bullet[1]))}</li>`)
      continue
    }
    const ordered = /^\s*\d+\.\s+(.*)$/.exec(line)
    if (ordered) {
      flushParagraph()
      if (list !== 'ol') {
        closeList()
        out.push('<ol>')
        list = 'ol'
      }
      out.push(`<li>${inlineMarkdown(escapeXml(ordered[1]))}</li>`)
      continue
    }
    if (line.trim().startsWith('>')) {
      flushParagraph()
      closeList()
      out.push(`<blockquote><p>${inlineMarkdown(escapeXml(line.trim().replace(/^>\s?/, '')))}</p></blockquote>`)
      continue
    }
    paragraph.push(escapeXml(line.trim()))
  }
  if (fence) out.push(`<pre><code>${escapeXml(fence.lines.join('\n'))}</code></pre>`)
  flushParagraph()
  closeList()

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><title>Converted document</title>
<style>body{margin:2.5cm;font:11pt/1.5 Georgia,serif;color:#111}h1,h2,h3{font-family:Arial,sans-serif}pre{background:#f4f5f7;padding:10px;font-size:9.5pt;white-space:pre-wrap}code{font-family:Consolas,monospace}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:12px;color:#444}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 6px}</style>
</head><body>
${out.join('\n')}
</body></html>
`
}

function htmlToMarkdown(html) {
  const body = html
    .replace(/<head[\s\S]*?<\/head>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
  const text = body
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n# $1\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n')
    .replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, '\n#### $1\n')
    .replace(/<h5[^>]*>([\s\S]*?)<\/h5>/gi, '\n##### $1\n')
    .replace(/<h6[^>]*>([\s\S]*?)<\/h6>/gi, '\n###### $1\n')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, '\n> $1\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return `${text}\n`
}

function paragraphsOf(text) {
  return String(text)
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
}

// ── ZIP writer (STORE) used for generated DOCX/EPUB and slide bundles ─────────
const CRC_TABLE = (() => {
  const table = new Int32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    table[index] = value
  }
  return table
})()

function crc32(buffer) {
  let crc = -1
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ -1) >>> 0
}

function buildZip(entries) {
  const local = []
  const central = []
  let offset = 0

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8')
    const data = entry.data
    const crc = crc32(data)
    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4)
    localHeader.writeUInt16LE(0x0800, 6)
    localHeader.writeUInt16LE(0, 8)
    localHeader.writeUInt16LE(0, 10)
    localHeader.writeUInt16LE(0, 12)
    localHeader.writeUInt32LE(crc, 14)
    localHeader.writeUInt32LE(data.length, 18)
    localHeader.writeUInt32LE(data.length, 22)
    localHeader.writeUInt16LE(name.length, 26)
    localHeader.writeUInt16LE(0, 28)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4)
    centralHeader.writeUInt16LE(20, 6)
    centralHeader.writeUInt16LE(0x0800, 8)
    centralHeader.writeUInt16LE(0, 10)
    centralHeader.writeUInt16LE(0, 12)
    centralHeader.writeUInt16LE(0, 14)
    centralHeader.writeUInt32LE(crc, 16)
    centralHeader.writeUInt32LE(data.length, 20)
    centralHeader.writeUInt32LE(data.length, 24)
    centralHeader.writeUInt16LE(name.length, 28)
    centralHeader.writeUInt32LE(offset, 42)

    local.push(localHeader, name, data)
    central.push(centralHeader, name)
    offset += localHeader.length + name.length + data.length
  }

  const centralSize = central.reduce((sum, chunk) => sum + chunk.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)

  return Buffer.concat([...local, ...central, end])
}

function buildDocx(text) {
  const paragraphs = paragraphsOf(text)
    .map(
      (block) =>
        `<w:p><w:pPr><w:spacing w:after="160"/></w:pPr>${block
          .split('\n')
          .map((line) => `<w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r>`)
          .join('<w:br/>')}</w:p>`,
    )
    .join('')
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`

  return buildZip([
    {
      name: '[Content_Types].xml',
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
      ),
    },
    {
      name: '_rels/.rels',
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
      ),
    },
    { name: 'word/document.xml', data: Buffer.from(document) },
  ])
}

function buildEpub(text, title) {
  const paragraphs = paragraphsOf(text)
    .map((block) => `<p>${escapeXml(block).replace(/\n/g, '<br/>')}</p>`)
    .join('\n')
  const chapter = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="en"><head><meta charset="utf-8"/><title>${escapeXml(title)}</title>
<style>body{font-family:Georgia,serif;line-height:1.6;margin:1.2em}p{margin:0 0 0.9em}</style>
</head><body><h1>${escapeXml(title)}</h1>${paragraphs}</body></html>`

  const nav = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en"><head><meta charset="utf-8"/><title>Contents</title></head>
<body><nav epub:type="toc"><h1>Contents</h1><ol><li><a href="text.xhtml">${escapeXml(title)}</a></li></ol></nav></body></html>`

  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="pub-id">urn:uuid:${randomUUID()}</dc:identifier>
<dc:title>${escapeXml(title)}</dc:title>
<dc:language>en</dc:language>
<meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="text" href="text.xhtml" media-type="application/xhtml+xml"/>
</manifest>
<spine><itemref idref="text"/></spine>
</package>`

  return buildZip([
    { name: 'mimetype', data: Buffer.from('application/epub+zip') },
    {
      name: 'META-INF/container.xml',
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
      ),
    },
    { name: 'OEBPS/content.opf', data: Buffer.from(opf) },
    { name: 'OEBPS/nav.xhtml', data: Buffer.from(nav) },
    { name: 'OEBPS/text.xhtml', data: Buffer.from(chapter) },
  ])
}

async function writeOutput(jobDir, extension, data) {
  const outputPath = path.join(jobDir, `output.${extension}`)
  await fs.writeFile(outputPath, data)
  return outputPath
}

async function pdfText(inputPath, jobDir) {
  if (tools.pdftotext) {
    const { stdout } = await run(tools.pdftotext, ['-layout', inputPath, '-'])
    return stdout
  }
  if (tools.soffice) {
    const txtPath = await libreOfficeConvert({
      inputPath,
      from: 'pdf',
      to: 'txt',
      jobDir,
      infilter: 'writer_pdf_import',
    })
    return fs.readFile(txtPath, 'utf8')
  }
  throw new HttpError(
    501,
    'Reading text from a PDF needs pdftotext (Poppler) or LibreOffice on this machine.',
  )
}

async function convertPdfToOffice(inputPath, target, jobDir, baseName) {
  try {
    return await libreOfficeConvert({
      inputPath,
      from: 'pdf',
      to: target,
      jobDir,
      infilter: 'writer_pdf_import',
    })
  } catch (error) {
    if (!(error instanceof HttpError) || error.status === 504) throw error
    const text = await pdfText(inputPath, jobDir)
    const data = target === 'epub' ? buildEpub(text, baseName) : buildDocx(text)
    return writeOutput(jobDir, FORMATS[target].ext, data)
  }
}

// ── Media ────────────────────────────────────────────────────────────────────
const AUDIO_CODECS = {
  mp3: 'libmp3lame',
  wav: 'pcm_s16le',
  flac: 'flac',
  aac: 'aac',
  m4a: 'aac',
  ogg: 'libvorbis',
  opus: 'libopus',
  wma: 'wmav2',
  aiff: 'pcm_s16be',
}

const LOSSY_AUDIO = new Set(['mp3', 'aac', 'm4a', 'ogg', 'opus', 'wma'])

const VIDEO_PRESETS = {
  fast: { preset: 'veryfast', crf: '28' },
  balanced: { preset: 'medium', crf: '23' },
  quality: { preset: 'slow', crf: '18' },
}

function audioArgs(inputPath, target, options, outputPath) {
  const codec = AUDIO_CODECS[target]
  if (!codec) throw new HttpError(501, `No audio encoder is configured for ${target.toUpperCase()}.`)
  const bitrate = [128, 192, 256, 320].includes(Number(options?.bitrate)) ? Number(options.bitrate) : 192
  const sampleRate = [44100, 48000].includes(Number(options?.sampleRate)) ? Number(options.sampleRate) : 44100
  const channels = options?.channels === 'mono' ? '1' : '2'
  const args = ['-y', '-i', inputPath, '-vn', '-c:a', codec]
  if (LOSSY_AUDIO.has(target)) args.push('-b:a', `${bitrate}k`)
  args.push('-ar', String(sampleRate), '-ac', channels, outputPath)
  return args
}

function videoScaleFilter(resolution) {
  if (resolution === '1080p') return 'scale=-2:1080'
  if (resolution === '720p') return 'scale=-2:720'
  if (resolution === '480p') return 'scale=-2:480'
  return null
}

function videoArgs(inputPath, target, options, outputPath) {
  const preset = VIDEO_PRESETS[options?.preset] ?? VIDEO_PRESETS.balanced
  const scale = videoScaleFilter(options?.resolution)
  const args = ['-y', '-i', inputPath]

  if (target === 'gif') {
    const fps = [10, 15, 24].includes(Number(options?.gifFps)) ? Number(options.gifFps) : 15
    const width = [320, 480, 720].includes(Number(options?.gifWidth)) ? Number(options.gifWidth) : 480
    args.push(
      '-filter_complex',
      `[0:v] fps=${fps},scale=${width}:-1:flags=lanczos,split [a][b];[a] palettegen [p];[b][p] paletteuse`,
      '-loop',
      '0',
      outputPath,
    )
    return args
  }

  if (target === 'webm') {
    if (scale) args.push('-vf', scale)
    args.push('-c:v', 'libvpx-vp9', '-crf', preset.crf, '-b:v', '0', '-row-mt', '1')
    args.push('-c:a', 'libopus', '-b:a', '128k', outputPath)
    return args
  }

  if (scale) args.push('-vf', scale)
  args.push('-c:v', 'libx264', '-preset', preset.preset, '-crf', preset.crf, '-pix_fmt', 'yuv420p')
  args.push('-c:a', 'aac', '-b:a', '192k')
  if (target === 'mp4') args.push('-movflags', '+faststart')
  args.push(outputPath)
  return args
}

// ── Images ───────────────────────────────────────────────────────────────────
async function convertNativeImage(inputPath, from, target, jobDir, options) {
  const outputPath = path.join(jobDir, `output.${FORMATS[target].ext}`)
  const quality = Math.min(100, Math.max(10, Number(options?.quality) || 90))

  if (tools.magick) {
    const args = [inputPath, '-auto-orient']
    if (target === 'ico') args.push('-define', 'icon:auto-resize=256,128,64,48,32,16')
    if (target === 'jpg' || target === 'webp' || target === 'avif') args.push('-quality', String(quality))
    args.push(outputPath)
    await run(tools.magick, args)
    return outputPath
  }

  if (tools.ffmpeg && target !== 'ico') {
    const args = ['-y', '-i', inputPath]
    if (target === 'avif') args.push('-c:v', 'libaom-av1', '-still-picture', '1', '-crf', '28')
    if (target === 'webp') args.push('-quality', String(quality))
    args.push(outputPath)
    await run(tools.ffmpeg, args)
    return outputPath
  }

  throw new HttpError(
    501,
    `Converting ${from.toUpperCase()} to ${target.toUpperCase()} needs ImageMagick${
      target === 'ico' ? '' : ' or an FFmpeg build with that codec'
    }.`,
  )
}

// ── Archives ─────────────────────────────────────────────────────────────────
async function convertArchive(inputPath, from, target, jobDir) {
  if (!tools.sevenZip) {
    throw new HttpError(501, '7-Zip was not found on this machine, so archives cannot be repacked.')
  }
  const extractDir = path.join(jobDir, 'extract')
  await fs.mkdir(extractDir, { recursive: true })
  await run(tools.sevenZip, ['x', '-y', `-o${extractDir}`, inputPath])

  const extension = FORMATS[target].ext
  const outputPath = path.join(jobDir, `output.${extension}`)

  if (target === 'targz') {
    const tarPath = path.join(jobDir, 'bundle.tar')
    await run(tools.sevenZip, ['a', '-ttar', tarPath, '.'], { cwd: extractDir })
    await run(tools.sevenZip, ['a', '-tgzip', outputPath, tarPath])
    return outputPath
  }

  const type = target === 'zip' ? 'zip' : target === 'tar' ? 'tar' : '7z'
  await run(tools.sevenZip, ['a', `-t${type}`, outputPath, '.'], { cwd: extractDir })
  return outputPath
}

// ── Routing ──────────────────────────────────────────────────────────────────
async function convertJob({ from, to, inputPath, jobDir, options, baseName }) {
  if (from === 'pdf' && (to === 'docx' || to === 'epub')) {
    const pdfPath = await convertPdfToOffice(inputPath, to, jobDir, baseName)
    return { path: pdfPath, note: 'Text was reflowed from the PDF.' }
  }

  if (LO_FROM.has(from) && ['pdf', 'txt', 'html', 'docx', 'epub'].includes(to)) {
    return { path: await libreOfficeConvert({ inputPath, from, to, jobDir }) }
  }

  if (from === 'docx' && to === 'md') {
    const htmlPath = await libreOfficeConvert({ inputPath, from, to: 'html', jobDir })
    const markdown = htmlToMarkdown(await fs.readFile(htmlPath, 'utf8'))
    return { path: await writeOutput(jobDir, 'md', Buffer.from(markdown)) }
  }

  if (from === 'md' && (to === 'pdf' || to === 'docx')) {
    const htmlPath = path.join(jobDir, 'input.html')
    await fs.writeFile(htmlPath, markdownToHtml(await fs.readFile(inputPath, 'utf8')))
    return { path: await libreOfficeConvert({ inputPath: htmlPath, from: 'html', to, jobDir }) }
  }

  if ((from === 'xlsx' || from === 'ods' || from === 'xls') && to === 'pdf') {
    return { path: await libreOfficeConvert({ inputPath, from, to, jobDir }) }
  }

  if (SLIDE_FORMATS.has(from)) {
    const pdfPath = await libreOfficeConvert({ inputPath, from, to: 'pdf', jobDir })
    if (to === 'pdf') return { path: pdfPath }
    if (to === 'png' || to === 'jpg') {
      if (!tools.pdftoppm) {
        throw new HttpError(
          501,
          'Rendering slides to images needs pdftoppm (Poppler) alongside LibreOffice.',
        )
      }
      const prefix = path.join(jobDir, 'slide')
      const args = ['-r', '120', to === 'png' ? '-png' : '-jpeg', pdfPath, prefix]
      await run(tools.pdftoppm, args)
      const files = (await fs.readdir(jobDir)).filter((file) => file.startsWith('slide') && file.endsWith(`.${to}`))
      if (files.length === 0) throw new HttpError(500, 'No slide images were produced.')
      const entries = []
      for (const file of files.sort()) {
        entries.push({ name: file, data: await fs.readFile(path.join(jobDir, file)) })
      }
      return { path: await writeOutput(jobDir, 'zip', buildZip(entries)) }
    }
  }

  if (AUDIO_FORMATS.has(from) && AUDIO_FORMATS.has(to)) {
    if (!tools.ffmpeg) throw new HttpError(501, 'FFmpeg was not found on this machine.')
    const outputPath = path.join(jobDir, `output.${FORMATS[to].ext}`)
    await run(tools.ffmpeg, audioArgs(inputPath, to, options?.audio, outputPath))
    return { path: outputPath }
  }

  if (VIDEO_FORMATS.has(from)) {
    if (!tools.ffmpeg) throw new HttpError(501, 'FFmpeg was not found on this machine.')
    const outputPath = path.join(jobDir, `output.${FORMATS[to].ext}`)
    if (AUDIO_FORMATS.has(to)) {
      await run(tools.ffmpeg, audioArgs(inputPath, to, options?.audio, outputPath))
      return { path: outputPath }
    }
    if (VIDEO_FORMATS.has(to) || to === 'gif') {
      await run(tools.ffmpeg, videoArgs(inputPath, to, options?.video, outputPath))
      return { path: outputPath }
    }
  }

  if ((from === 'tiff' || from === 'heic') && FORMATS[to]) {
    return { path: await convertNativeImage(inputPath, from, to, jobDir, options?.image) }
  }

  if (['zip', 'tar', 'targz', '7z'].includes(from) && ['zip', 'tar', 'targz', '7z'].includes(to)) {
    return { path: await convertArchive(inputPath, from, to, jobDir) }
  }

  throw new HttpError(400, `The engine has no route from ${from.toUpperCase()} to ${to.toUpperCase()}.`)
}

// ── HTTP plumbing ────────────────────────────────────────────────────────────
function sendJson(response, status, payload) {
  const body = Buffer.from(JSON.stringify(payload))
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length,
  })
  response.end(body)
}

function applyCors(request, response) {
  const origin = request.headers.origin
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    response.setHeader('access-control-allow-origin', origin)
    response.setHeader('vary', 'origin')
    response.setHeader('access-control-allow-methods', 'GET,POST,DELETE,OPTIONS')
    response.setHeader('access-control-allow-headers', 'content-type')
    response.setHeader('access-control-expose-headers', 'x-output-name, content-disposition')
    response.setHeader('access-control-max-age', '600')
  }
  response.setHeader('x-content-type-options', 'nosniff')
  response.setHeader('referrer-policy', 'no-referrer')
  response.setHeader('cache-control', 'no-store')
}

async function readBody(request, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new HttpError(413, `The request body exceeds the ${Math.round(limit / 1024 / 1024)} MB limit.`))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolve(Buffer.concat(chunks)))
    request.on('error', (error) => reject(error))
  })
}

async function handleConvert(request, response) {
  const started = Date.now()
  const contentType = request.headers['content-type'] ?? ''
  if (!contentType.startsWith('multipart/form-data')) {
    throw new HttpError(415, 'Send multipart/form-data with a file field.')
  }
  const body = await readBody(request, MAX_INPUT_BYTES)

  let form
  try {
    form = await new Request('http://127.0.0.1/api/local/convert', {
      method: 'POST',
      headers: { 'content-type': contentType },
      body,
    }).formData()
  } catch {
    throw new HttpError(400, 'The multipart body could not be parsed.')
  }

  const file = form.get('file')
  if (!file || typeof file.arrayBuffer !== 'function') {
    throw new HttpError(400, 'A file field is required.')
  }
  const target = String(form.get('targetFormat') ?? '').toLowerCase()
  if (!FORMATS[target]) {
    throw new HttpError(400, 'targetFormat must be a format the engine supports.')
  }

  const declared = String(form.get('sourceFormat') ?? '').toLowerCase()
  const sourceExt = FORMATS[declared]?.ext ?? null
  if (!sourceExt) {
    throw new HttpError(400, 'sourceFormat is required so the input can be verified.')
  }

  let options = {}
  try {
    const rawOptions = form.get('optionsJson')
    if (typeof rawOptions === 'string' && rawOptions.trim()) options = JSON.parse(rawOptions)
  } catch {
    throw new HttpError(400, 'optionsJson must be valid JSON.')
  }

  const bytes = Buffer.from(await file.arrayBuffer())
  if (bytes.length === 0) throw new HttpError(400, 'The uploaded file is empty.')
  verifySource(declared, bytes)

  const jobDir = path.join(TEMP_ROOT, randomUUID())
  const jobId = path.basename(jobDir)
  await fs.mkdir(jobDir, { recursive: true, mode: 0o700 })

  try {
    const inputPath = ensureInside(jobDir, path.join(jobDir, `input.${sourceExt}`))
    await fs.writeFile(inputPath, bytes)
    const baseName = sanitizeBaseName(file.name)

    const { path: outputPath, note } = await convertJob({
      from: declared,
      to: target,
      inputPath,
      jobDir,
      options,
      baseName,
    })

    ensureInside(jobDir, outputPath)
    const stats = await fs.stat(outputPath)
    if (stats.size === 0) throw new HttpError(500, 'The conversion produced an empty file.')
    if (stats.size > MAX_OUTPUT_BYTES) {
      throw new HttpError(500, 'The converted file exceeds the 500 MB response limit.')
    }

    const payload = await fs.readFile(outputPath)
    const outputName = asciiName(`${baseName}.${FORMATS[target].ext}`)

    response.writeHead(200, {
      'content-type': FORMATS[target].mime,
      'content-length': payload.length,
      'content-disposition': `attachment; filename="${outputName}"`,
      'x-output-name': outputName,
      'x-job-id': jobId,
    })
    response.end(payload)
    console.log(
      `[engine] ${declared} → ${target} · ${(bytes.length / 1024).toFixed(0)} KB → ${(
        payload.length / 1024
      ).toFixed(0)} KB · ${Date.now() - started} ms${note ? ` · ${note}` : ''}`,
    )
  } finally {
    await fs.rm(jobDir, { recursive: true, force: true }).catch(() => {})
  }
}

const server = http.createServer(async (request, response) => {
  applyCors(request, response)

  try {
    if (request.method === 'OPTIONS') {
      response.writeHead(204)
      response.end()
      return
    }

    const origin = request.headers.origin
    if (request.method !== 'GET' && origin && !ALLOWED_ORIGINS.has(origin)) {
      throw new HttpError(403, 'That origin is not allowed to use this engine.')
    }

    const url = new URL(request.url ?? '/', `http://${request.headers.host ?? '127.0.0.1'}`)

    if (request.method === 'GET' && url.pathname === '/health') {
      sendJson(response, 200, {
        status: 'ok',
        offlineMode: true,
        version: VERSION,
        capabilities: {
          libreoffice: Boolean(tools.soffice),
          ffmpeg: Boolean(tools.ffmpeg),
          sevenZip: Boolean(tools.sevenZip),
          imagemagick: Boolean(tools.magick),
          poppler: Boolean(tools.pdftoppm || tools.pdftotext),
        },
      })
      return
    }

    if (request.method === 'GET' && url.pathname === '/api/local/capabilities') {
      sendJson(response, 200, {
        tools: {
          soffice: tools.soffice,
          ffmpeg: tools.ffmpeg,
          sevenZip: tools.sevenZip,
          magick: tools.magick,
          pdftoppm: tools.pdftoppm,
          pdftotext: tools.pdftotext,
        },
      })
      return
    }

    if (request.method === 'POST' && url.pathname === '/api/local/convert') {
      await handleConvert(request, response)
      return
    }

    if (request.method === 'DELETE' && url.pathname.startsWith('/api/local/jobs/')) {
      const jobId = url.pathname.slice('/api/local/jobs/'.length)
      if (!/^[0-9a-f-]{36}$/i.test(jobId)) {
        throw new HttpError(400, 'Invalid job id.')
      }
      const jobDir = ensureInside(TEMP_ROOT, path.join(TEMP_ROOT, jobId))
      await fs.rm(jobDir, { recursive: true, force: true })
      response.writeHead(204)
      response.end()
      return
    }

    sendJson(response, 404, { error: 'Not found.' })
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500
    const message =
      error instanceof HttpError ? error.message : 'The engine failed unexpectedly while handling this job.'
    if (status === 500) console.error('[engine] error:', error)
    if (!response.headersSent) {
      sendJson(response, status, { error: message })
    } else {
      response.end()
    }
  }
})

async function sweepStaleJobs() {
  try {
    const entries = await fs.readdir(TEMP_ROOT).catch(() => [])
    const cutoff = Date.now() - 2 * 60 * 60 * 1000
    for (const entry of entries) {
      const candidate = path.join(TEMP_ROOT, entry)
      const stats = await fs.stat(candidate).catch(() => null)
      if (stats && stats.isDirectory() && stats.mtimeMs < cutoff) {
        await fs.rm(candidate, { recursive: true, force: true }).catch(() => {})
      }
    }
  } catch {
    /* sweeping is best effort */
  }
}

if (Number(process.versions.node.split('.')[0]) < 20) {
  console.error('OmniConvert engine needs Node 20 or newer.')
  process.exit(1)
}

await fs.mkdir(TEMP_ROOT, { recursive: true, mode: 0o700 })
await sweepStaleJobs()

server.listen(PORT, HOST, () => {
  const address = server.address()
  const boundPort = address && typeof address === 'object' ? address.port : PORT
  console.log(`\nOmniConvert local engine ${VERSION}`)
  console.log(`  listening on http://${HOST}:${boundPort} (loopback only)`)
  console.log(`  temp root   ${TEMP_ROOT}`)
  console.log(`  LibreOffice ${tools.soffice ?? 'not found'}`)
  console.log(`  FFmpeg      ${tools.ffmpeg ?? 'not found'}`)
  console.log(`  7-Zip       ${tools.sevenZip ?? 'not found'}`)
  console.log(`  ImageMagick ${tools.magick ?? 'not found'}`)
  console.log(`  Poppler     ${tools.pdftoppm ?? tools.pdftotext ?? 'not found'}`)
  console.log('\nThis process makes no outbound connections. Press Ctrl+C to stop.\n')
})

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Set OMNICONVERT_PORT to a free port.`)
  } else {
    console.error('Engine server error:', error)
  }
  process.exit(1)
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0))
  })
}
