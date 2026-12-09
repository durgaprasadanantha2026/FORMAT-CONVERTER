import JSZip from 'jszip'
import type { ConversionOutcome, ConversionRequest, ResultFile } from '../lib/types'
import type { FormatId } from '../lib/formats'
import { outputNameFor } from '../lib/types'
import { readEntries, writeEntries } from './archives'
import {
  bodyTextOf,
  epubToHtml,
  epubToText,
  htmlToMarkdown,
  htmlToText,
  markdownToHtml,
  markdownToText,
} from './documents'
import { pagesToZip, pdfToHtml, pdfToImages, pdfToText, textBlob } from './pdf-docs'
import { delimitedToSheet, sheetToDelimited, sheetToJson } from './spreadsheets'

/** All conversions go through client-side pipelines only. */

const IMAGE_FORMATS = new Set(['png', 'jpg', 'webp', 'avif', 'gif', 'bmp', 'ico', 'svg', 'tiff', 'heic'])
const ARCHIVE_FORMATS = new Set(['zip', 'tar', 'targz', '7z'])
const SPREADSHEET_CONTAINERS = new Set(['xlsx', 'xls', 'ods'])
const DELIMITED_FORMATS = new Set(['csv', 'tsv'])
const DOCUMENT_FORMATS = new Set(['md', 'html', 'txt', 'epub'])
const DATA_FORMATS = new Set(['json', 'yaml', 'xml', 'toml', 'env', 'csv', 'tsv', 'base64'])

interface WorkerDone {
  type: 'done'
  buffer: ArrayBuffer
  mime: string
}

function baseName(name: string): string {
  return name.replace(/\\.[^.]+$/, '')
}

function runWorker<Out>(
  worker: Worker,
  message: Record<string, unknown>,
  transfer: Transferable[],
  onProgress: (value: number) => void,
  timeoutMs: number,
): Promise<Out> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      worker.terminate()
      reject(new Error('The conversion worker passed its time limit and was stopped.'))
    }, timeoutMs)

    const finish = () => {
      clearTimeout(timer)
      worker.terminate()
    }

    worker.onmessage = (event: MessageEvent<{ type: string; value?: number; buffer?: ArrayBuffer; mime?: string; message?: string }>) => {
      const data = event.data
      if (data.type === 'progress') {
        onProgress(Math.min(99, data.value ?? 0))
        return
      }
      if (data.type === 'error') {
        finish()
        reject(new Error(data.message ?? 'Conversion failed.'))
        return
      }
      if (data.type === 'done' && data.buffer) {
        finish()
        resolve(data as unknown as Out)
      }
    }

    worker.onerror = (event) => {
      finish()
      reject(new Error(event.message || 'The conversion worker stopped unexpectedly.'))
    }

    worker.postMessage(message, transfer)
  })
}

async function runImageWorker(request: ConversionRequest): Promise<ResultFile> {
  const worker = new Worker(new URL('../workers/image.worker.ts', import.meta.url), {
    type: 'module',
    name: 'omniconvert-image',
  })
  const message: Record<string, unknown> = {
    from: request.from,
    to: request.to as any,
    bytes: request.bytes,
    options: request.options.image,
  }
  const done = await runWorker<WorkerDone>(worker, message, [request.bytes], request.onProgress, request.timeoutMs)
  const name = outputNameFor(request.fileName, request.to as FormatId)
  return { blob: new Blob([done.buffer], { type: done.mime }), name, mime: done.mime }
}

async function runDataWorker(request: ConversionRequest): Promise<ResultFile> {
  const worker = new Worker(new URL('../workers/data.worker.ts', import.meta.url), {
    type: 'module',
    name: 'omniconvert-data',
  })
  const message: Record<string, unknown> = {
    from: request.from,
    to: request.to as any,
    bytes: request.bytes,
    options: request.options.data,
  }
  const done = await runWorker<WorkerDone>(worker, message, [request.bytes], request.onProgress, request.timeoutMs)
  const name = outputNameFor(request.fileName, request.to as FormatId)
  const mime = request.to === 'json' ? 'application/json' : 'text/plain'
  return { blob: new Blob([done.buffer], { type: `${mime};charset=utf-8` }), name, mime }
}

async function rasteriseSvg(bytes: ArrayBuffer, options: { width?: number; height?: number }): Promise<ArrayBuffer> {
  const blob = new Blob([bytes], { type: 'image/svg+xml' })
  const url = URL.createObjectURL(blob)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image()
      element.decoding = 'async'
      element.onload = () => resolve(element)
      element.onerror = () => reject(new Error('This SVG could not be rasterised.'))
      element.src = url
    })
    const naturalWidth = image.naturalWidth || image.width || 1024
    const naturalHeight = image.naturalHeight || image.height || 768
    const requestedWidth = options.width && options.width > 0 ? options.width : null
    const requestedHeight = options.height && options.height > 0 ? options.height : null
    const scale = Math.min(4, Math.max(2, 4096 / Math.max(naturalWidth, naturalHeight)))
    const width = requestedWidth ?? Math.max(1, Math.round(naturalWidth * scale))
    const height =
      requestedHeight ??
      (requestedWidth
        ? Math.max(1, Math.round((naturalHeight / naturalWidth) * requestedWidth))
        : Math.max(1, Math.round(naturalHeight * scale)))

    if (width * height > 16384 * 16384) {
      throw new Error('The requested SVG size exceeds the 16,384 × 16,384 pixel limit.')
    }

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('A canvas could not be created to rasterise this SVG.')
    context.drawImage(image, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('The SVG could not be rasterised.')
    return blob.arrayBuffer()
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function convertImage(request: ConversionRequest): Promise<ResultFile> {
  let bytes = request.bytes
  if (request.from === 'svg') {
    request.onProgress(4)
    bytes = await rasteriseSvg(bytes, request.options.image as { width?: number | undefined; height?: number | undefined })
    request.onProgress(25)
  }
  const workerRequest: ConversionRequest = {
    ...request,
    bytes,
    from: request.from === 'svg' ? 'png' : request.from,
  }
  return runImageWorker(workerRequest)
}

async function convertArchive(request: ConversionRequest): Promise<ResultFile> {
  request.onProgress(8)
  const entries = await readEntries(request.from, new Uint8Array(request.bytes))
  request.onProgress(55)
  const { bytes, mime } = await writeEntries(request.to, entries)
  request.onProgress(95)
  const name = outputNameFor(request.fileName, request.to as FormatId)
  request.onProgress(100)
  return { blob: new Blob([bytes as BlobPart], { type: mime }), name, mime }
}

async function convertSpreadsheet(request: ConversionRequest): Promise<ResultFile> {
  request.onProgress(20)
  const { from, to, bytes, options } = request
  let output: string | Uint8Array
  let mime: string

  if (SPREADSHEET_CONTAINERS.has(from) && DELIMITED_FORMATS.has(to)) {
    output = sheetToDelimited(bytes, from, to === 'tsv' ? '\\t' : ',')
    mime = to === 'tsv' ? 'text/tab-separated-values' : 'text/csv'
  } else if (SPREADSHEET_CONTAINERS.has(from) && to === 'json') {
    output = sheetToJson(bytes, from, options.data.indent)
    mime = 'application/json'
  } else if (DELIMITED_FORMATS.has(from) && (to === 'xlsx' || to === 'ods')) {
    request.onProgress(45)
    output = delimitedToSheet(bytes, from, to)
    mime =
      to === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'application/vnd.oasis.opendocument.spreadsheet'
  } else {
    throw new Error(`Spreadsheets convert to CSV, TSV or JSON in this build; ${to.toUpperCase()} is not available.`)
  }

  request.onProgress(95)
  const name = outputNameFor(request.fileName, to as FormatId)
  const blob =
    typeof output === 'string'
      ? new Blob([output], { type: `${mime};charset=utf-8` })
      : new Blob([output as BlobPart], { type: mime })
  request.onProgress(100)
  return { blob, name, mime }
}

async function convertPdf(request: ConversionRequest): Promise<ConversionOutcome> {
  const { from, to, bytes, fileName, options } = request
  if (from !== 'pdf') throw new Error('That is not a PDF source.')

  if (to === 'txt') {
    const text = await pdfToText(bytes, request.onProgress)
    return {
      files: [{ blob: textBlob(text, 'text/plain'), name: outputNameFor(fileName, 'txt'), mime: 'text/plain' }],
      bundled: false,
    }
  }

  if (to === 'html') {
    const html = await pdfToHtml(bytes, baseName(fileName), request.onProgress)
    return {
      files: [{ blob: textBlob(html, 'text/html'), name: outputNameFor(fileName, 'html'), mime: 'text/html' }],
      bundled: false,
    }
  }

  if (to === 'png' || to === 'jpg') {
    const pages = await pdfToImages(bytes, to, options.doc.scale, options.doc.pageRange, request.onProgress)
    if (pages.length === 1) {
      return {
        files: [{ blob: pages[0].blob, name: `${baseName(fileName)}.${to}`, mime: pages[0].blob.type }],
        bundled: false,
      }
    }
    const zip = await pagesToZip(pages, baseName(fileName), to)
    return {
      files: [{ blob: zip, name: `${baseName(fileName)}-pages.zip`, mime: 'application/zip' }],
      bundled: true,
    }
  }

  throw new Error(`PDF to ${to.toUpperCase()} is not available in this build; PDF converts to TXT, HTML, PNG or JPG.`)
}

async function convertDocument(request: ConversionRequest): Promise<ResultFile> {
  const { from, to, bytes, fileName } = request
  request.onProgress(10)
  const text = bodyTextOf(bytes)
  const stem = baseName(fileName)

  if (from === 'epub' && to === 'txt') {
    const extracted = await epubToText(new Uint8Array(bytes))
    request.onProgress(90)
    return {
      blob: textBlob(extracted, 'text/plain'),
      name: outputNameFor(fileName, 'txt'),
      mime: 'text/plain',
    }
  }

  if (from === 'epub' && to === 'html') {
    const html = await epubToHtml(new Uint8Array(bytes), stem)
    request.onProgress(90)
    return {
      blob: textBlob(html, 'text/html'),
      name: outputNameFor(fileName, 'html'),
      mime: 'text/html',
    }
  }

  if (from === 'md' && to === 'html') {
    return {
      blob: textBlob(markdownToHtml(text, stem), 'text/html'),
      name: outputNameFor(fileName, 'html'),
      mime: 'text/html',
    }
  }

  if (from === 'md' && to === 'txt') {
    return {
      blob: textBlob(`${markdownToText(text)}\\n`, 'text/plain'),
      name: outputNameFor(fileName, 'txt'),
      mime: 'text/plain',
    }
  }

  if (from === 'html' && to === 'md') {
    return {
      blob: textBlob(`${htmlToMarkdown(text)}\\n`, 'text/markdown'),
      name: outputNameFor(fileName, 'md'),
      mime: 'text/markdown',
    }
  }

  if (from === 'txt' && to === 'html') {
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${stem.replace(/[<>&]/g, '')}</title>
<style>body{margin:0 auto;max-width:46rem;padding:3rem 1.25rem 5rem;font:15px/1.7 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#1f2937;background:#ffffff;white-space:pre-wrap;}</style>
</head>
<body>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</body>
</html>`
    return {
      blob: textBlob(html, 'text/html'),
      name: outputNameFor(fileName, 'html'),
      mime: 'text/html',
    }
  }

  if (from === 'txt' && to === 'md') {
    return {
      blob: textBlob(`${text.trimEnd()}\\n`, 'text/markdown'),
      name: outputNameFor(fileName, 'md'),
      mime: 'text/markdown',
    }
  }

  if (from === 'html' && to === 'txt') {
    return {
      blob: textBlob(`${htmlToText(text)}\\n`, 'text/plain'),
      name: outputNameFor(fileName, 'txt'),
      mime: 'text/plain',
    }
  }

  throw new Error(`This build has no in-browser route from ${from.toUpperCase()} to ${to.toUpperCase()}.`)
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk))
  }
  return btoa(binary)
}

async function runPipeline(request: ConversionRequest): Promise<ConversionOutcome> {
  // All pairs are client-side only in this build.
  // No engine path needed.

  // Client-side routes
  if (request.to === 'base64') {
    request.onProgress(30)
    const encoded = encodeBase64(new Uint8Array(request.bytes))
    request.onProgress(90)
    const header = `Original: ${request.fileName}\nEncoding: base64\n\n`
    return {
      files: [
        {
          blob: textBlob(header + encoded, 'text/plain'),
          name: `${request.fileName}.base64.txt`,
          mime: 'text/plain',
        },
      ],
      bundled: false,
    }
  }

  if (request.from === 'base64') {
    return { files: [await runDataWorker(request)], bundled: false }
  }

  if (request.from === 'bin' && request.to === 'zip') {
    request.onProgress(20)
    const { bytes, mime } = await writeEntries('zip', [
      { name: `${baseName(request.fileName)}.bin`, bytes: new Uint8Array(request.bytes) },
    ])
    request.onProgress(95)
    return {
      files: [
        {
          blob: new Blob([bytes as BlobPart], { type: mime }),
          name: outputNameFor(request.fileName, 'zip'),
          mime,
        },
      ],
      bundled: false,
    }
  }

  if (ARCHIVE_FORMATS.has(request.from) || ARCHIVE_FORMATS.has(request.to as any)) {
    return { files: [await convertArchive(request)], bundled: false }
  }

  if (SPREADSHEET_CONTAINERS.has(request.from) || SPREADSHEET_CONTAINERS.has(request.to as any)) {
    return { files: [await convertSpreadsheet(request)], bundled: false }
  }

  if (request.from === 'pdf') {
    return convertPdf(request)
  }

  if (DOCUMENT_FORMATS.has(request.from)) {
    const result = await convertDocument(request)
    request.onProgress(100)
    return { files: [result], bundled: false }
  }

  if (IMAGE_FORMATS.has(request.from) || IMAGE_FORMATS.has(request.to as any)) {
    return { files: [await convertImage(request)], bundled: false }
  }

  if (DATA_FORMATS.has(request.from)) {
    return { files: [await runDataWorker(request)], bundled: false }
  }

  throw new Error(`No client pipeline handles ${request.from} → ${request.to}.`)
}

/**
 * Every pipeline is wrapped in a deadline. Worker routes already time out on
 * their own, but canvas/PDF rendering can stall (for example while the tab is
 * in the background), which used to leave the queue converting forever.
 */
export async function convertFile(request: ConversionRequest): Promise<ConversionOutcome> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      runPipeline(request),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(
            new Error(
              `This conversion passed its ${Math.round(request.timeoutMs / 1000)}-second limit and was stopped. Keep the tab visible and try again.`,
            ),
          )
        }, request.timeoutMs)
      }),
    ])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

export async function bundleResults(files: ResultFile[]): Promise<Blob> {
  const zip = new JSZip()
  const seen = new Map<string, number>()
  for (const file of files) {
    const count = seen.get(file.name) ?? 0
    seen.set(file.name, count + 1)
    const name = count === 0 ? file.name : file.name.replace(/(\.[^.]+)$/, `-${count + 1}$1`)
    zip.file(name, await file.blob.arrayBuffer())
  }
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'STORE' })
  return new Blob([bytes as BlobPart], { type: 'application/zip' })
}