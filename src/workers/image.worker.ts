import type { ImageOptions } from '../lib/types'
import { jpegToPdf } from '../engine/pdf'

/**
 * Image conversion worker. Decoding, resizing, colour flattening, ICO layer
 * packing and PDF wrapping all happen here, off the UI thread.
 */

interface WorkerRequest {
  from: string
  to: string
  bytes: ArrayBuffer
  options: ImageOptions
}

const ctx = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null
  postMessage: (message: unknown, transfer?: Transferable[]) => void
}

const MAX_PIXELS = 16384 * 16384
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]

function fail(message: string): never {
  ctx.postMessage({ type: 'error', message })
  throw new Error(message)
}

function report(value: number) {
  ctx.postMessage({ type: 'progress', value })
}

function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)
  ) >>> 0
}

/** ICO files either embed PNG layers (modern) or legacy BMP DIBs. */
function extractIcoPng(bytes: Uint8Array): Uint8Array | null {
  if (bytes.length < 6) return null
  const count = bytes[2] | (bytes[3] << 8)
  let best: { size: number; offset: number } | null = null
  for (let index = 0; index < count; index += 1) {
    const entry = 6 + index * 16
    if (entry + 16 > bytes.length) break
    const byteSize = readUint32(bytes, entry + 8)
    const offset = readUint32(bytes, entry + 12)
    if (offset + 8 <= bytes.length && byteSize > 0) {
      const isPng =
        bytes[offset] === 0x89 &&
        bytes[offset + 1] === 0x50 &&
        bytes[offset + 2] === 0x4e &&
        bytes[offset + 3] === 0x47
      if (isPng && (!best || byteSize > best.size)) best = { size: byteSize, offset }
    }
  }
  if (!best) return null
  return bytes.slice(best.offset, Math.min(bytes.length, best.offset + best.size))
}

async function decode(bytes: ArrayBuffer, from: string): Promise<ImageBitmap> {
  const source = new Uint8Array(bytes)
  let payload: Uint8Array = source
  let mime = 'application/octet-stream'

  if (from === 'ico') {
    const png = extractIcoPng(source)
    if (!png) {
      fail('This ICO stores legacy bitmap layers that browsers cannot decode. Use the local engine instead.')
    }
    payload = png
    mime = 'image/png'
  } else if (from === 'jpg') {
    mime = 'image/jpeg'
  } else if (from === 'svg') {
    fail('SVG is rasterised before reaching the worker.')
  } else {
    mime = `image/${from}`
  }

  try {
    const blob = new Blob([payload as BlobPart], { type: mime })
    return await createImageBitmap(blob)
  } catch {
    fail(`This ${from.toUpperCase()} file could not be decoded by your browser. Try the local engine.`)
  }
}

function targetDimensions(
  width: number,
  height: number,
  options: ImageOptions,
): { width: number; height: number } {
  let nextWidth = options.width && options.width > 0 ? options.width : width
  let nextHeight = options.height && options.height > 0 ? options.height : height

  if (options.lockAspect) {
    if (options.width && options.width > 0) {
      nextHeight = Math.round((height / width) * options.width)
    } else if (options.height && options.height > 0) {
      nextWidth = Math.round((width / height) * options.height)
    } else {
      nextWidth = width
      nextHeight = height
    }
  }

  if (nextWidth * nextHeight > MAX_PIXELS) {
    fail('The requested dimensions exceed the 16,384 × 16,384 pixel safety limit.')
  }
  return { width: Math.max(1, nextWidth), height: Math.max(1, nextHeight) }
}

function makeCanvas(width: number, height: number): { canvas: OffscreenCanvas; context: OffscreenCanvasRenderingContext2D } {
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) fail('Your browser could not create a 2D canvas for this conversion.')
  return { canvas, context }
}

function drawScaled(
  bitmap: ImageBitmap,
  width: number,
  height: number,
  background: string | null,
): OffscreenCanvas {
  const { canvas, context } = makeCanvas(width, height)
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  if (background) {
    context.fillStyle = background
    context.fillRect(0, 0, width, height)
  }
  context.drawImage(bitmap, 0, 0, width, height)
  return canvas
}

function bytesOf(buffer: ArrayBuffer): Uint8Array {
  return new Uint8Array(buffer)
}

async function encodeIco(bitmap: ImageBitmap, options: ImageOptions): Promise<Uint8Array> {
  const layers: { size: number; png: Uint8Array }[] = []
  for (const size of ICO_SIZES) {
    const { canvas, context } = makeCanvas(size, size)
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    const scale = Math.min(size / bitmap.width, size / bitmap.height)
    const drawWidth = Math.max(1, Math.round(bitmap.width * scale))
    const drawHeight = Math.max(1, Math.round(bitmap.height * scale))
    context.drawImage(
      bitmap,
      Math.round((size - drawWidth) / 2),
      Math.round((size - drawHeight) / 2),
      drawWidth,
      drawHeight,
    )
    const blob = await canvas.convertToBlob({ type: 'image/png' })
    layers.push({ size, png: new Uint8Array(await blob.arrayBuffer()) })
  }
  void options

  const headerSize = 6 + layers.length * 16
  const total = layers.reduce((sum, layer) => sum + layer.png.length, headerSize)
  const output = new Uint8Array(total)
  output[0] = 0
  output[1] = 0
  output[2] = 1
  output[3] = 0
  output[4] = layers.length & 0xff
  output[5] = (layers.length >> 8) & 0xff

  let cursor = headerSize
  layers.forEach((layer, index) => {
    const entry = 6 + index * 16
    output[entry] = layer.size === 256 ? 0 : layer.size
    output[entry + 1] = layer.size === 256 ? 0 : layer.size
    output[entry + 2] = 0
    output[entry + 3] = 0
    output[entry + 4] = 1
    output[entry + 5] = 0
    output[entry + 6] = 32
    output[entry + 7] = 0
    const size = layer.png.length
    output[entry + 8] = size & 0xff
    output[entry + 9] = (size >> 8) & 0xff
    output[entry + 10] = (size >> 16) & 0xff
    output[entry + 11] = (size >> 24) & 0xff
    output[entry + 12] = cursor & 0xff
    output[entry + 13] = (cursor >> 8) & 0xff
    output[entry + 14] = (cursor >> 16) & 0xff
    output[entry + 15] = (cursor >> 24) & 0xff
    output.set(layer.png, cursor)
    cursor += size
  })

  return output
}

ctx.onmessage = async (event) => {
  const { from, to, bytes, options } = event.data
  try {
    report(4)
    const bitmap = await decode(bytes, from)
    report(28)

    if (to === 'ico') {
      const ico = await encodeIco(bitmap, options)
      report(100)
      ctx.postMessage({ type: 'done', buffer: ico.buffer, mime: 'image/x-icon' }, [ico.buffer])
      bitmap.close()
      return
    }

    const { width, height } = targetDimensions(bitmap.width, bitmap.height, options)
    const opaque = to === 'jpg' || to === 'pdf'
    const canvas = drawScaled(bitmap, width, height, opaque ? options.background || '#ffffff' : null)
    bitmap.close()
    report(56)

    if (to === 'pdf') {
      const jpegBlob = await canvas.convertToBlob({
        type: 'image/jpeg',
        quality: Math.min(1, Math.max(0.2, options.quality / 100)),
      })
      report(82)
      const pdf = jpegToPdf(bytesOf(await jpegBlob.arrayBuffer()), width, height)
      report(100)
      ctx.postMessage({ type: 'done', buffer: pdf.buffer, mime: 'application/pdf' }, [pdf.buffer])
      return
    }

    const mime = to === 'jpg' ? 'image/jpeg' : `image/${to}`
    const quality = to === 'png' ? undefined : Math.min(1, Math.max(0.1, options.quality / 100))
    const blob = await canvas.convertToBlob({ type: mime, quality })
    report(92)

    if (blob.type !== mime) {
      fail(
        `Your browser cannot encode ${to.toUpperCase()} from canvas. Use the local engine for this pair.`,
      )
    }

    const buffer = await blob.arrayBuffer()
    report(100)
    ctx.postMessage({ type: 'done', buffer, mime }, [buffer])
  } catch (error) {
    if (error instanceof Error) {
      ctx.postMessage({ type: 'error', message: error.message })
    } else {
      ctx.postMessage({ type: 'error', message: 'Image conversion failed.' })
    }
  }
}
