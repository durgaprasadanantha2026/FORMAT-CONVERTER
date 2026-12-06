import type { FormatSpec, FormatId } from '../lib/formats'
import { format } from '../lib/formats'

export type JobStatus = 'ready' | 'queued' | 'converting' | 'done' | 'error'

export interface ImageOptions {
  quality: number
  width: number | null
  height: number | null
  lockAspect: boolean
  background: string
  stripMetadata: boolean
}

export interface DataOptions {
  indent: 2 | 4 | 0
}

export interface AudioOptions {
  bitrate: 128 | 192 | 256 | 320
  sampleRate: 44100 | 48000
  channels: 'mono' | 'stereo'
}

export interface VideoOptions {
  resolution: 'original' | '1080p' | '720p' | '480p'
  preset: 'fast' | 'balanced' | 'quality'
  gifFps: 10 | 15 | 24
  gifWidth: 320 | 480 | 720
}

export interface DocOptions {
  pageRange: string
  scale: number
}

export interface ConvertOptions {
  image: ImageOptions
  data: DataOptions
  audio: AudioOptions
  video: VideoOptions
  doc: DocOptions
}

export function defaultOptions(): ConvertOptions {
  return {
    image: {
      quality: 90,
      width: null,
      height: null,
      lockAspect: true,
      background: '#ffffff',
      stripMetadata: true,
    },
    data: { indent: 2 },
    audio: { bitrate: 192, sampleRate: 44100, channels: 'stereo' },
    video: { resolution: 'original', preset: 'balanced', gifFps: 15, gifWidth: 480 },
    doc: { pageRange: '', scale: 2 },
  }
}

export interface ResultFile {
  blob: Blob
  name: string
  mime: string
}

export interface Job {
  id: string
  file: File
  name: string
  size: number
  from: FormatId | null
  to: FormatId | null
  status: JobStatus
  progress: number
  options: ConvertOptions
  result?: ResultFile
  error?: string
  durationMs?: number
  path?: 'client'
}

export interface ConversionOutcome {
  files: ResultFile[]
  /** True when the outputs were bundled into a single archive. */
  bundled: boolean
}

export interface ConversionRequest {
  from: string
  to: string
  bytes: ArrayBuffer
  fileName: string
  options: ConvertOptions
  onProgress: (value: number) => void
  timeoutMs: number
}

export interface ConvertedExtras {
  tool?: 'none'
}

/** Derive the output filename extension for a given target format. */
export function outputNameFor(name: string, to: FormatId): string {
  const spec = format(to) as FormatSpec | undefined
  const base = name.replace(/\.[^.]+$/, '')
  const ext = spec?.ext ?? to
  return `${base}.${ext}`
}

/** Return the conversion path for a from/to pair. */
export function jobPath(from: FormatId | null, to: FormatId | null): 'client' | undefined {
  if (!from || !to) return undefined
  return 'client'
}

/** Return the tool label for a from/to pair. */
export function toolFor(_from: FormatId | null, _to: FormatId | null): 'none' {
  return 'none'
}