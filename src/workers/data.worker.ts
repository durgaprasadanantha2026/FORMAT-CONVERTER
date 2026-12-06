import yaml from 'js-yaml'
import Papa from 'papaparse'
import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser'
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml'
import type { DataOptions } from '../lib/types'

/**
 * Structured-data worker. Parsing, validation and re-serialisation of JSON,
 * YAML, XML, CSV, TSV, TOML, ENV and Base64 stay off the UI thread.
 */

interface WorkerRequest {
  from: string
  to: string
  bytes: ArrayBuffer
  options: DataOptions
}

const ctx = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null
  postMessage: (message: unknown, transfer?: Transferable[]) => void
}

const decoder = new TextDecoder('utf-8', { fatal: false })
const encoder = new TextEncoder()

function fail(message: string): never {
  ctx.postMessage({ type: 'error', message })
  throw new Error(message)
}

function report(value: number) {
  ctx.postMessage({ type: 'progress', value })
}

function textOf(bytes: ArrayBuffer): string {
  return decoder.decode(bytes).replace(/^\uFEFF/, '')
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function detectDelimiter(text: string, fallback: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const tabs = (firstLine.match(/\t/g) ?? []).length
  const commas = (firstLine.match(/,/g) ?? []).length
  const semicolons = (firstLine.match(/;/g) ?? []).length
  if (tabs > commas && tabs > semicolons) return '\t'
  if (semicolons > commas) return ';'
  return fallback
}

function parseDelimited(text: string, delimiter: string): unknown {
  const result = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    delimiter: detectDelimiter(text, delimiter),
    transformHeader: (header) => header.trim(),
  })
  if (result.errors.length > 0) {
    const first = result.errors[0]
    fail(`Delimited text could not be parsed${first.row !== undefined ? ` near row ${first.row + 1}` : ''}: ${first.message}`)
  }
  return result.data
}

export function parseEnv(text: string): Record<string, string> {
  const output: Record<string, string> = {}
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const unexported = line.startsWith('export ') ? line.slice(7).trim() : line
    const equals = unexported.indexOf('=')
    if (equals <= 0) continue
    const key = unexported.slice(0, equals).trim()
    let value = unexported.slice(equals + 1).trim()
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
      // Double quotes were written with JSON escaping, so read them back the same way.
      try {
        const parsed = JSON.parse(value) as unknown
        value = typeof parsed === 'string' ? parsed : value.slice(1, -1)
      } catch {
        value = value.slice(1, -1)
      }
    } else if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1)
    }
    output[key] = value
  }
  return output
}

function parseXml(text: string): unknown {
  const validation = XMLValidator.validate(text, { allowBooleanAttributes: true })
  if (validation !== true) {
    fail(`XML is not well formed: ${validation.err.msg} (line ${validation.err.line}).`)
  }
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    parseTagValue: false,
    parseAttributeValue: false,
    trimValues: true,
    ignoreDeclaration: true,
    ignorePiTags: true,
    allowBooleanAttributes: true,
  })
  const parsed = parser.parse(text) as Record<string, unknown>
  const keys = Object.keys(parsed)
  if (keys.length === 1) return { [keys[0]]: parsed[keys[0]] }
  return parsed
}

function parseInput(from: string, text: string): unknown {
  switch (from) {
    case 'json': {
      try {
        return JSON.parse(text)
      } catch (error) {
        fail(`JSON is invalid: ${(error as Error).message}`)
      }
      break
    }
    case 'yaml': {
      try {
        const value = yaml.load(text)
        return value ?? null
      } catch (error) {
        fail(`YAML is invalid: ${(error as Error).message}`)
      }
      break
    }
    case 'xml':
      return parseXml(text)
    case 'csv':
      return parseDelimited(text, ',')
    case 'tsv':
      return parseDelimited(text, '\t')
    case 'toml': {
      try {
        return parseToml(text)
      } catch (error) {
        fail(`TOML is invalid: ${(error as Error).message}`)
      }
      break
    }
    case 'env':
      return parseEnv(text)
    case 'base64': {
      const compact = text.replace(/\s+/g, '')
      try {
        const binary = atob(compact)
        const bytes = new Uint8Array(binary.length)
        for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
        return { __decodedText: decoder.decode(bytes) }
      } catch {
        fail('That Base64 payload is not valid.')
      }
      break
    }
    default:
      return text
  }
}

function recordsFrom(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) {
    return value.map((row) => (isPlainObject(row) ? row : { value: row }))
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value)
    if (keys.length === 1 && Array.isArray(value[keys[0]])) {
      return recordsFrom(value[keys[0]])
    }
    return [value]
  }
  return [{ value }]
}

function flattenCell(value: unknown): string | number | boolean {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number' || typeof value === 'boolean') return value
  if (typeof value === 'string') return value
  return JSON.stringify(value)
}

function flattenRecords(records: Record<string, unknown>[]): Record<string, string | number | boolean>[] {
  return records.map((record) => {
    const flat: Record<string, string | number | boolean> = {}
    for (const [key, value] of Object.entries(record)) {
      flat[key] = flattenCell(value)
    }
    return flat
  })
}

function toDelimited(value: unknown, delimiter: string): string {
  const records = flattenRecords(recordsFrom(value))
  if (records.length === 0) return ''
  const fields = Array.from(new Set(records.flatMap((record) => Object.keys(record))))
  return Papa.unparse(records, { delimiter, newline: '\n', columns: fields })
}

function xmlSafeKey(key: string): string {
  return key.replace(/[^\w.-]/g, '_').replace(/^(\d)/, '_$1')
}

function toXml(value: unknown, indent: number): string {
  const builder = new XMLBuilder({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    format: indent > 0,
    indentBy: ' '.repeat(indent || 2),
    suppressEmptyNode: true,
    suppressBooleanAttributes: false,
  })
  const payload =
    isPlainObject(value) && Object.keys(value).length === 1
      ? value
      : { root: Array.isArray(value) ? { item: value } : value }
  const safe = JSON.parse(
    JSON.stringify(payload, (_key, item) => {
      if (!isPlainObject(item)) return item
      const next: Record<string, unknown> = {}
      for (const [key, nested] of Object.entries(item)) {
        next[key.startsWith('@_') ? key : xmlSafeKey(key)] = nested
      }
      return next
    }),
  )
  return `<?xml version="1.0" encoding="UTF-8"?>\n${builder.build(safe)}`
}

/** Nested keys become NESTED_KEY names, so no value is ever dropped. */
function envKeyOf(path: string[]): string {
  const key = path
    .map((segment) => segment.toUpperCase().replace(/[^\w]/g, '_'))
    .filter(Boolean)
    .join('_')
  return key || 'VALUE'
}

function toEnv(value: unknown): string {
  const lines: string[] = []
  const walk = (node: unknown, path: string[]) => {
    if (Array.isArray(node)) {
      if (node.length === 0) {
        if (path.length) lines.push(`${envKeyOf(path)}=`)
        return
      }
      node.forEach((item, index) => walk(item, [...path, String(index)]))
      return
    }
    if (isPlainObject(node)) {
      const entries = Object.entries(node)
      if (entries.length === 0) {
        if (path.length) lines.push(`${envKeyOf(path)}=`)
        return
      }
      for (const [key, nested] of entries) walk(nested, [...path, key])
      return
    }
    const text = node === null || node === undefined ? '' : String(node)
    const needsQuotes = /[\s#"'=]/.test(text)
    lines.push(`${envKeyOf(path)}=${needsQuotes ? JSON.stringify(text) : text}`)
  }
  walk(value, [])
  return `${lines.join('\n')}\n`
}

function serialise(to: string, value: unknown, options: DataOptions): string {
  const indent = options.indent
  switch (to) {
    case 'json':
      return `${JSON.stringify(value, null, indent === 0 ? undefined : indent)}\n`
    case 'yaml':
      return yaml.dump(value, {
        indent: indent === 0 ? 2 : indent,
        lineWidth: -1,
        noRefs: true,
        sortKeys: false,
      })
    case 'xml':
      return `${toXml(value, indent === 0 ? 0 : indent)}\n`
    case 'csv':
      return `${toDelimited(value, ',')}\n`
    case 'tsv':
      return `${toDelimited(value, '\t')}\n`
    case 'toml': {
      const payload = Array.isArray(value) ? { records: value } : value
      if (!isPlainObject(payload)) fail('TOML needs an object at the top level; this document is not one.')
      try {
        return `${stringifyToml(payload)}\n`
      } catch (error) {
        fail(`This structure cannot be represented in TOML: ${(error as Error).message}`)
      }
      break
    }
    case 'env':
      return toEnv(value)
    default:
      return `${typeof value === 'string' ? value : JSON.stringify(value, null, 2)}\n`
  }
}

ctx.onmessage = (event) => {
  const { from, to, bytes, options } = event.data
  try {
    report(15)
    const text = textOf(bytes)
    const parsed = parseInput(from, text)
    report(55)

    let output: string
    if (from === 'base64' && isPlainObject(parsed) && typeof parsed.__decodedText === 'string') {
      const decoded = parsed.__decodedText
      let value: unknown = decoded
      try {
        value = JSON.parse(decoded)
      } catch {
        value = decoded
      }
      if (to === 'txt') {
        output = decoded
      } else if (to === 'json' && typeof value === 'string') {
        fail('The decoded text is not JSON, so it cannot be written as a JSON document. Convert it to TXT instead.')
      } else {
        output = serialise(to, value, options)
      }
    } else {
      output = serialise(to, parsed, options)
    }

    report(92)
    const buffer = encoder.encode(output).buffer
    report(100)
    ctx.postMessage(
      { type: 'done', buffer, mime: to === 'json' ? 'application/json' : 'text/plain' },
      [buffer],
    )
  } catch (error) {
    ctx.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : 'Data conversion failed.',
    })
  }
}
