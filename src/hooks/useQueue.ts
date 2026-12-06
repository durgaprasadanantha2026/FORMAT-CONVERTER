import { useCallback, useEffect, useRef, useState } from 'react'
import { convertFile } from '../engine/convert'
import { filterTargets, isAvailable, useCapabilities } from '../lib/capabilities'
import type { Capabilities } from '../lib/capabilities'
import { format, formatLabel, hasRoute, pairFor, targetsFor } from '../lib/formats'
import { formatFromFileName, makeId } from '../lib/formatting'
import { sniff, verifyFile } from '../lib/magic'
import { defaultOptions, outputNameFor } from '../lib/types'
import type { ConvertOptions, Job, ResultFile } from '../lib/types'
import { saveHistory } from '../lib/db'

const MAX_FILES = 10
const MAX_FILE_BYTES = 200 * 1024 * 1024

const PREFERRED_TARGET: Record<string, string> = {
  png: 'webp',
  jpg: 'png',
  webp: 'jpg',
  avif: 'png',
  gif: 'png',
  bmp: 'png',
  ico: 'png',
  svg: 'png',
  tiff: 'png',
  heic: 'jpg',
  pdf: 'txt',
  md: 'html',
  html: 'md',
  txt: 'md',
  epub: 'txt',
  xlsx: 'csv',
  xls: 'csv',
  csv: 'xlsx',
  json: 'yaml',
  yaml: 'json',
  base64: 'txt',
}

function preferredTargetFor(
  from: string,
  override: string | null | undefined,
  caps: Capabilities,
): string | null {
  if (override && pairFor(from as any, override as any) && isAvailable(override, caps)) return override
  const preferred = PREFERRED_TARGET[from]
  if (preferred && pairFor(from as any, preferred as any) && isAvailable(preferred, caps)) return preferred
  const first = filterTargets(targetsFor(from as any), (target) => String(target), caps)[0]
  return first ? String(first) : null
}

interface UseQueueArgs {
  keepResults: boolean
  preferredTarget?: string | null
  onSaved?: () => void
}

export interface QueueApi {
  jobs: Job[]
  busy: boolean
  notice: string | null
  addFiles: (files: File[] | FileList) => Promise<void>
  setTarget: (id: string, to: string) => void
  patchOptions: (id: string, patch: Partial<ConvertOptions>) => void
  removeJob: (id: string) => void
  clearJobs: () => void
  convertJobs: (ids: string[]) => Promise<void>
  convertAll: () => void
  applyBatchTarget: (to: string) => void
  commonTargets: () => { id: string; label: string }[]
}

export function useQueue({ keepResults, preferredTarget, onSaved }: UseQueueArgs): QueueApi {
  const caps = useCapabilities()
  const [jobs, setJobs] = useState<Job[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const jobsRef = useRef<Job[]>([])
  const busyRef = useRef(false)
  const keepRef = useRef(keepResults)
  const savedRef = useRef(onSaved)

  useEffect(() => {
    jobsRef.current = jobs
  }, [jobs])
  useEffect(() => {
    keepRef.current = keepResults
  }, [keepResults])
  useEffect(() => {
    savedRef.current = onSaved
  }, [onSaved])

  const patchJob = useCallback((id: string, patch: Partial<Job>) => {
    setJobs((previous) => previous.map((job) => (job.id === id ? { ...job, ...patch } : job)))
  }, [])

  const addFiles = useCallback(
    async (incoming: File[] | FileList) => {
      const list = Array.from(incoming)
      const room = Math.max(0, MAX_FILES - jobsRef.current.length)
      if (room === 0) {
        setNotice(`The queue holds ${MAX_FILES} files. Remove one to add another.`)
        return
      }
      if (list.length > room) {
        setNotice(`Added the first ${room} file${room === 1 ? '' : 's'}; the batch limit is ${MAX_FILES}.`)
      } else {
        setNotice(null)
      }

      const prepared: Job[] = []
      for (const file of list.slice(0, room)) {
        const options = defaultOptions()
        const declared = formatFromFileName(file.name)

        if (file.size > MAX_FILE_BYTES) {
          prepared.push({
            id: makeId(),
            file,
            name: file.name,
            size: file.size,
            from: declared as any,
            to: null,
            status: 'error',
            progress: 0,
            options,
            error: `This file is ${(file.size / 1024 / 1024).toFixed(0)} MB; the limit is 200 MB per file.`,
          })
          continue
        }
        if (file.size === 0) {
          prepared.push({
            id: makeId(),
            file,
            name: file.name,
            size: 0,
            from: declared as any,
            to: null,
            status: 'error',
            progress: 0,
            options,
            error: 'This file is empty.',
          })
          continue
        }

        let head: Uint8Array
        try {
          head = new Uint8Array(await file.slice(0, 8192).arrayBuffer())
        } catch {
          prepared.push({
            id: makeId(),
            file,
            name: file.name,
            size: file.size,
            from: declared as any,
            to: null,
            status: 'error',
            progress: 0,
            options,
            error: 'The file could not be read from disk.',
          })
          continue
        }

        const sniffed = sniff(head)
        let from = declared
        if (!from) {
          const candidate = sniffed.kind && format(sniffed.kind as any) ? sniffed.kind : sniffed.text ? 'txt' : null
          from = candidate
          if (!from) {
            prepared.push({
              id: makeId(),
              file,
              name: file.name,
              size: file.size,
              from: null,
              to: null,
              status: 'error',
              progress: 0,
              options,
              error: 'This file type is not recognised by the registry or its signature.',
            })
            continue
          }
        }

        const check = verifyFile(from, head)
        if (!check.ok) {
          prepared.push({
            id: makeId(),
            file,
            name: file.name,
            size: file.size,
            from: from as any,
            to: null,
            status: 'error',
            progress: 0,
            options,
            error: check.reason ?? 'The file content does not match its extension.',
          })
          continue
        }

        if (!hasRoute(from as any)) {
          prepared.push({
            id: makeId(),
            file,
            name: file.name,
            size: file.size,
            from: from as any,
            to: null,
            status: 'error',
            progress: 0,
            options,
            error: `${formatLabel(from as any)} has no in-browser conversion route in this build — it needs a native codec. Nothing was uploaded.`,
          })
          continue
        }

        prepared.push({
          id: makeId(),
          file,
          name: file.name,
          size: file.size,
          from: from as any,
          to: preferredTargetFor(from, preferredTarget, caps) as any,
          status: 'ready',
          progress: 0,
          options,
        })
      }

      if (prepared.length > 0) {
        setJobs((previous) => [...previous, ...prepared])
      }
    },
    [preferredTarget, caps],
  )

  const setTarget = useCallback(
    (id: string, to: string) => {
      patchJob(id, { to: to as any, status: 'ready', error: undefined, result: undefined, progress: 0 })
    },
    [patchJob],
  )

  const patchOptions = useCallback(
    (id: string, patch: Partial<ConvertOptions>) => {
      setJobs((previous) =>
        previous.map((job) => (job.id === id ? { ...job, options: { ...job.options, ...patch } } : job)),
      )
    },
    [],
  )

  const removeJob = useCallback((id: string) => {
    setJobs((previous) => previous.filter((job) => job.id !== id))
  }, [])

  const clearJobs = useCallback(() => {
    setJobs([])
    setNotice(null)
  }, [])

  const runJob = useCallback(
    async (job: Job) => {
      if (!job.from || !job.to) return
      const started = performance.now()
      patchJob(job.id, { status: 'converting', progress: 2, error: undefined, result: undefined })

      try {
        const bytes = await job.file.arrayBuffer()
        const outcome = await convertFile({
          from: job.from,
          to: job.to,
          bytes,
          fileName: job.name,
          options: job.options,
          // engineUrl no longer used
          timeoutMs: 60_000,
          onProgress: (value) => patchJob(job.id, { progress: Math.max(2, Math.min(100, value)) }),
        })
        const primary: ResultFile | undefined = outcome.files[0]
        if (!primary) throw new Error('The conversion produced no output file.')
        const durationMs = Math.round(performance.now() - started)
        patchJob(job.id, {
          status: 'done',
          progress: 100,
          result: primary,
          durationMs,
          path: 'client',
        })
        void saveHistory(
          {
            id: job.id,
            name: job.name,
            outName: primary.name,
            from: job.from,
            to: job.to,
            sizeIn: job.size,
            sizeOut: primary.blob.size,
            at: Date.now(),
            path: 'client',
            durationMs,
            kept: keepRef.current,
            mime: primary.mime,
          } as any,
          keepRef.current ? primary.blob : undefined,
        )
        savedRef.current?.()
      } catch (error) {
        patchJob(job.id, {
          status: 'error',
          progress: 0,
          error: error instanceof Error ? error.message : 'The conversion failed.',
        })
      }
    },
    [patchJob],
  )

  const convertJobs = useCallback(
    async (ids: string[]) => {
      if (busyRef.current) return
      busyRef.current = true
      setBusy(true)
      try {
        for (const id of ids) {
          const job = jobsRef.current.find((candidate) => candidate.id === id)
          if (!job || !job.from || !job.to || job.status === 'error') continue
          await runJob(job)
        }
      } finally {
        busyRef.current = false
        setBusy(false)
      }
    },
    [runJob],
  )

  const convertAll = useCallback(async () => {
    const ready = jobsRef.current.filter((job) => job.status === 'ready' && job.from && job.to)
    await convertJobs(ready.map((job) => job.id))
  }, [convertJobs])

  const applyBatchTarget = useCallback((to: string) => {
    setJobs((previous) =>
      previous.map((job) =>
        job.from && job.status === 'ready' && pairFor(job.from as any, to as any)
          ? { ...job, to: to as any, error: undefined, result: undefined }
          : job,
      ),
    )
  }, [])

  const commonTargets = useCallback(() => {
    const ready = jobs.filter((job) => job.from && job.status === 'ready')
    if (ready.length === 0) return []
    const counts = new Map<string, number>()
    for (const job of ready) {
      const seen = new Set(filterTargets(targetsFor(job.from as any), (target) => String(target), caps))
      seen.forEach((target) => counts.set(String(target), (counts.get(String(target)) ?? 0) + 1))
    }
    return Array.from(counts.entries())
      .filter(([, count]) => count === ready.length)
      .map(([id]) => ({ id, label: formatLabel(id as any) }))
  }, [jobs, caps])

  return {
    jobs,
    busy,
    notice,
    addFiles,
    setTarget,
    patchOptions,
    removeJob,
    clearJobs,
    convertJobs,
    convertAll,
    applyBatchTarget,
    commonTargets,
  }
}

export function outputName(job: Job): string {
  if (job.result) return job.result.name
  return job.to ? outputNameFor(job.name, job.to) : job.name
}