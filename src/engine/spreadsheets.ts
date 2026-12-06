import * as XLSX from 'xlsx'
import Papa from 'papaparse'

/** Spreadsheet conversions with SheetJS, entirely client-side. */

const MAX_ROWS = 200_000

function workbookFrom(bytes: ArrayBuffer, from: string): XLSX.WorkBook {
  if (from === 'xls' || from === 'xlsx' || from === 'ods') {
    try {
      return XLSX.read(new Uint8Array(bytes), { type: 'array', cellDates: true })
    } catch {
      throw new Error('This spreadsheet could not be read. It may be corrupt or password protected.')
    }
  }
  throw new Error(`Reading ${from.toUpperCase()} is not handled in the browser.`)
}

function sheetsOf(workbook: XLSX.WorkBook): { name: string; sheet: XLSX.WorkSheet }[] {
  const sheets = workbook.SheetNames.flatMap((name) => {
    const sheet = workbook.Sheets[name]
    return sheet ? [{ name, sheet }] : []
  })
  if (sheets.length === 0) throw new Error('The workbook has no readable sheets.')
  return sheets
}

function guardRows(sheet: XLSX.WorkSheet): void {
  const ref = sheet['!ref']
  if (!ref) return
  const range = XLSX.utils.decode_range(ref)
  if (range.e.r - range.s.r > MAX_ROWS) {
    throw new Error(`This sheet has more than ${MAX_ROWS.toLocaleString()} rows, beyond the browser limit.`)
  }
}

/**
 * Every sheet is written out. A single-sheet workbook stays a plain table; a
 * multi-sheet one keeps each sheet behind a `# name` line so no rows are lost.
 */
export function sheetToDelimited(bytes: ArrayBuffer, from: string, delimiter: string): string {
  const sheets = sheetsOf(workbookFrom(bytes, from))
  const blocks = sheets.map(({ name, sheet }) => {
    guardRows(sheet)
    const body = XLSX.utils.sheet_to_csv(sheet, { FS: delimiter, blankrows: false })
    return sheets.length === 1 ? body : `# ${name}\n${body}`
  })
  return blocks.join('\n')
}

/** One sheet becomes an array of rows, several become an object keyed by sheet name. */
export function sheetToJson(bytes: ArrayBuffer, from: string, indent: number): string {
  const sheets = sheetsOf(workbookFrom(bytes, from))
  const read = (sheet: XLSX.WorkSheet) => {
    guardRows(sheet)
    return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null, raw: false })
  }
  const payload =
    sheets.length === 1 ? read(sheets[0].sheet) : Object.fromEntries(sheets.map(({ name, sheet }) => [name, read(sheet)]))
  return `${JSON.stringify(payload, null, indent === 0 ? undefined : indent)}\n`
}

function rowsFromDelimited(bytes: ArrayBuffer, from: string): unknown[][] {
  const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  const result = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: 'greedy',
    delimiter: from === 'tsv' ? '\t' : undefined,
  })
  if (result.errors.length > 0) {
    const error = result.errors[0]
    throw new Error(`The ${from.toUpperCase()} file could not be parsed: ${error.message}`)
  }
  return result.data
}

export function delimitedToSheet(
  bytes: ArrayBuffer,
  from: string,
  to: 'xlsx' | 'ods',
): Uint8Array {
  const rows = rowsFromDelimited(bytes, from)
  if (rows.length === 0) throw new Error('The file has no rows to convert.')
  if (rows.length > MAX_ROWS) throw new Error(`The file has more than ${MAX_ROWS.toLocaleString()} rows.`)

  const sheet = XLSX.utils.aoa_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, 'Sheet1')
  const output = XLSX.write(workbook, {
    type: 'array',
    bookType: to === 'xlsx' ? 'xlsx' : 'ods',
    compression: true,
  }) as ArrayBuffer
  return new Uint8Array(output)
}
