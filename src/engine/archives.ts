import JSZip from 'jszip'

/** Archive repacking in the browser: ZIP, TAR and TAR.GZ. */

const MAX_TOTAL_BYTES = 512 * 1024 * 1024
const MAX_ENTRIES = 2000
const MAX_RATIO = 200

export interface ArchiveEntry {
  name: string
  bytes: Uint8Array
}

function safeName(name: string): string {
  return name.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\.\.(\/|$)/g, '')
}

async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser has no gzip support. Use a current Chrome, Edge or Firefox.')
  }
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

async function gzip(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') {
    throw new Error('This browser has no gzip support. Use a current Chrome, Edge or Firefox.')
  }
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

function readString(bytes: Uint8Array, offset: number, length: number): string {
  return new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.slice(offset, offset + length))
    .replace(/\0+$/, '')
}

function parseOctal(bytes: Uint8Array, offset: number, length: number): number {
  const raw = readString(bytes, offset, length).trim()
  if (!raw) return 0
  const value = Number.parseInt(raw, 8)
  return Number.isFinite(value) ? value : 0
}

export function readTar(bytes: Uint8Array): ArchiveEntry[] {
  const entries: ArchiveEntry[] = []
  let offset = 0
  let total = 0

  while (offset + 512 <= bytes.length) {
    const header = bytes.slice(offset, offset + 512)
    if (header.every((byte) => byte === 0)) break

    const name = readString(header, 0, 100)
    const prefix = readString(header, 345, 155)
    const size = parseOctal(header, 124, 12)
    const typeflag = String.fromCharCode(header[156] || 0x30)
    const fullName = safeName(prefix ? `${prefix}/${name}` : name)

    if (entries.length >= MAX_ENTRIES) {
      throw new Error('This archive has too many entries for an in-browser conversion.')
    }

    const dataStart = offset + 512
    const dataEnd = dataStart + size
    if (dataEnd > bytes.length) {
      throw new Error('The TAR archive is truncated or corrupt.')
    }

    if (typeflag === '0' || typeflag === '\0' || typeflag === '7') {
      total += size
      if (total > MAX_TOTAL_BYTES) throw new Error('The archive expands beyond the 512 MB safety limit.')
      entries.push({ name: fullName, bytes: bytes.slice(dataStart, dataEnd) })
    }

    offset = dataStart + Math.ceil(size / 512) * 512
  }

  if (entries.length === 0) throw new Error('No files were found inside that TAR archive.')
  return entries
}

function writeString(target: Uint8Array, offset: number, value: string, length: number): void {
  const encoded = new TextEncoder().encode(value)
  target.set(encoded.slice(0, length), offset)
}

export function writeTar(entries: ArchiveEntry[]): Uint8Array {
  const blocks: Uint8Array[] = []
  let totalSize = 0

  for (const entry of entries) {
    const name = safeName(entry.name)
    const header = new Uint8Array(512)
    if (name.length > 100) {
      const slash = name.lastIndexOf('/', 155)
      if (slash > 0) {
        writeString(header, 0, name.slice(slash + 1), 100)
        writeString(header, 345, name.slice(0, slash), 155)
      } else {
        writeString(header, 0, name.slice(0, 100), 100)
      }
    } else {
      writeString(header, 0, name, 100)
    }
    writeString(header, 100, '0000644\0', 8)
    writeString(header, 108, '0000000\0', 8)
    writeString(header, 116, '0000000\0', 8)
    writeString(header, 124, `${entry.bytes.length.toString(8).padStart(11, '0')}\0`, 12)
    writeString(header, 136, `${Math.floor(Date.now() / 1000).toString(8).padStart(11, '0')}\0`, 12)
    writeString(header, 148, '        ', 8)
    header[156] = 0x30
    writeString(header, 257, 'ustar\u000000', 8)

    let checksum = 0
    for (const byte of header) checksum += byte
    writeString(header, 148, `${checksum.toString(8).padStart(6, '0')}\0 `, 8)

    blocks.push(header, entry.bytes)
    const padding = (512 - (entry.bytes.length % 512)) % 512
    if (padding > 0) blocks.push(new Uint8Array(padding))

    totalSize += 512 + entry.bytes.length + padding
    if (totalSize > MAX_TOTAL_BYTES) throw new Error('The archive would exceed the 512 MB safety limit.')
  }

  blocks.push(new Uint8Array(1024))
  const output = new Uint8Array(blocks.reduce((sum, block) => sum + block.length, 0))
  let cursor = 0
  for (const block of blocks) {
    output.set(block, cursor)
    cursor += block.length
  }
  return output
}

export async function readZip(bytes: Uint8Array): Promise<ArchiveEntry[]> {
  let archive: JSZip
  try {
    archive = await JSZip.loadAsync(bytes)
  } catch {
    throw new Error('That ZIP container could not be read. It may be corrupt or encrypted.')
  }
  const names = Object.keys(archive.files).filter((name) => !archive.files[name].dir)
  if (names.length > MAX_ENTRIES) {
    throw new Error('This archive has too many entries for an in-browser conversion.')
  }
  let total = 0
  const entries: ArchiveEntry[] = []
  for (const name of names) {
    const file = archive.files[name]
    const probe = file as unknown as { _data?: { uncompressedSize?: number } }
    const declared = probe._data?.uncompressedSize ?? 0
    const content = await file.async('uint8array')
    total += content.length
    if (total > MAX_TOTAL_BYTES) throw new Error('The archive expands beyond the 512 MB safety limit.')
    if (declared > 0 && content.length / Math.max(1, declared) > MAX_RATIO) {
      throw new Error('Compression ratio looks like a zip bomb, so the archive was refused.')
    }
    entries.push({ name: safeName(name), bytes: content })
  }
  if (entries.length === 0) throw new Error('No files were found inside that archive.')
  return entries
}

export async function writeZip(entries: ArchiveEntry[]): Promise<Uint8Array> {
  const archive = new JSZip()
  for (const entry of entries) {
    archive.file(safeName(entry.name), entry.bytes)
  }
  return archive.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } })
}

export async function readEntries(format: string, bytes: Uint8Array): Promise<ArchiveEntry[]> {
  if (format === 'zip') return readZip(bytes)
  if (format === 'tar') return readTar(bytes)
  if (format === 'targz') return readTar(await gunzip(bytes))
  throw new Error(`${format.toUpperCase()} archives are not readable in the browser.`)
}

export async function writeEntries(
  format: string,
  entries: ArchiveEntry[],
): Promise<{ bytes: Uint8Array; mime: string }> {
  if (format === 'zip') {
    return { bytes: await writeZip(entries), mime: 'application/zip' }
  }
  if (format === 'tar') {
    return { bytes: writeTar(entries), mime: 'application/x-tar' }
  }
  if (format === 'targz') {
    return { bytes: await gzip(writeTar(entries)), mime: 'application/gzip' }
  }
  throw new Error(`${format.toUpperCase()} archives are not writable in the browser.`)
}
