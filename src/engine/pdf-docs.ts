import * as pdfjs from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import JSZip from 'jszip'

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

const MAX_PIXELS = 16384 * 16384
const encoder = new TextEncoder()

export function parsePageRange(range: string, total: number): number[] {
  const trimmed = range.trim()
  if (!trimmed) return Array.from({ length: total }, (_, index) => index + 1)
  const pages = new Set<number>()
  for (const part of trimmed.split(',')) {
    const slice = part.trim()
    if (!slice) continue
    const match = /^(\d+)\s*-\s*(\d+)$/.exec(slice)
    if (match) {
      const start = Math.max(1, Number(match[1]))
      const end = Math.min(total, Number(match[2]))
      for (let page = start; page <= end; page += 1) pages.add(page)
    } else if (/^\d+$/.test(slice)) {
      const page = Number(slice)
      if (page >= 1 && page <= total) pages.add(page)
    }
  }
  if (pages.size === 0) {
    throw new Error(`The page range "${range}" selects no pages in a ${total}-page document.`)
  }
  return Array.from(pages).sort((a, b) => a - b)
}

async function openPdf(bytes: ArrayBuffer): Promise<PDFDocumentProxy> {
  try {
    return await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise
  } catch {
    throw new Error('This PDF could not be opened. It may be encrypted, damaged or not a PDF at all.')
  }
}

export async function pdfToText(bytes: ArrayBuffer, onProgress?: (value: number) => void): Promise<string> {
  const pdf = await openPdf(bytes)
  const parts: string[] = []
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber)
      const content = await page.getTextContent()
      const chunks: string[] = []
      for (const item of content.items) {
        if ('str' in item && item.str) chunks.push(item.str)
      }
      const text = chunks.join(' ').replace(/[ \t]{2,}/g, ' ').trim()
      parts.push(text)
      page.cleanup()
      onProgress?.((pageNumber / pdf.numPages) * 100)
    }
  } finally {
    await pdf.destroy()
  }
  return parts.join('\n\n')
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export async function pdfToHtml(
  bytes: ArrayBuffer,
  title: string,
  onProgress?: (value: number) => void,
): Promise<string> {
  const text = await pdfToText(bytes, onProgress)
  const sections = text
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br />')}</p>`)
    .join('\n')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  body { margin: 0 auto; max-width: 46rem; padding: 3rem 1.25rem 5rem; font: 16px/1.75 ui-serif, Georgia, serif; color: #1f2937; background: #fdfdfc; }
  p { margin: 0 0 1.1rem; }
</style>
</head>
<body>
${sections}
</body>
</html>
`
}

export interface RenderedPage {
  pageNumber: number
  blob: Blob
}

export async function pdfToImages(
  bytes: ArrayBuffer,
  target: 'png' | 'jpg',
  scale: number,
  pageRange: string,
  onProgress?: (value: number) => void,
): Promise<RenderedPage[]> {
  const pdf = await openPdf(bytes)
  const pages = parsePageRange(pageRange, pdf.numPages)
  const mime = target === 'png' ? 'image/png' : 'image/jpeg'
  const results: RenderedPage[] = []

  try {
    for (const [index, pageNumber] of pages.entries()) {
      const page = await pdf.getPage(pageNumber)
      let viewport = page.getViewport({ scale: Math.min(4, Math.max(0.5, scale)) })
      if (viewport.width * viewport.height > MAX_PIXELS) {
        const factor = Math.sqrt(MAX_PIXELS / (viewport.width * viewport.height))
        viewport = page.getViewport({ scale: Math.min(4, Math.max(0.5, scale)) * factor })
      }

      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      const context = canvas.getContext('2d')
      if (!context) throw new Error('A canvas could not be created to render this PDF page.')
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)

      await page.render({ canvasContext: context, viewport, intent: 'display' }).promise
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, mime, target === 'jpg' ? 0.92 : undefined),
      )
      if (!blob) throw new Error('A PDF page could not be encoded as an image.')
      results.push({ pageNumber, blob })
      page.cleanup()
      onProgress?.(((index + 1) / pages.length) * 100)
    }
  } finally {
    await pdf.destroy()
  }

  return results
}

export async function pagesToZip(pages: RenderedPage[], baseName: string, ext: string): Promise<Blob> {
  const zip = new JSZip()
  for (const page of pages) {
    zip.file(`${baseName}-page-${String(page.pageNumber).padStart(2, '0')}.${ext}`, await page.blob.arrayBuffer())
  }
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'STORE' })
  return new Blob([bytes as BlobPart], { type: 'application/zip' })
}

export function textBlob(text: string, mime = 'text/plain'): Blob {
  return new Blob([encoder.encode(text) as BlobPart], { type: `${mime};charset=utf-8` })
}
