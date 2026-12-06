import { useSyncExternalStore } from 'react'

/**
 * Runtime encoder support. Canvas cannot encode AVIF in every browser, so the
 * UI asks the browser once and only then offers AVIF as a target.
 */

export interface Capabilities {
  /** null while the probe is still running */
  avif: boolean | null
}

let snapshot: Capabilities = { avif: null }
let started = false
const listeners = new Set<() => void>()

async function probeAvif(): Promise<void> {
  let supported = false
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 8
    canvas.height = 8
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/avif', 0.85))
    supported = Boolean(blob && blob.type === 'image/avif')
  } catch {
    supported = false
  }
  snapshot = { avif: supported }
  for (const listener of listeners) listener()
}

function ensureProbe(): void {
  if (started || typeof document === 'undefined') return
  started = true
  void probeAvif()
}

function subscribe(listener: () => void): () => void {
  ensureProbe()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function capabilities(): Capabilities {
  ensureProbe()
  return snapshot
}

export function useCapabilities(): Capabilities {
  return useSyncExternalStore(subscribe, capabilities, capabilities)
}

export function isAvailable(id: string, caps: Capabilities = capabilities()): boolean {
  return !(id === 'avif' && caps.avif === false)
}

/** Drops targets this browser cannot write; unknown means "leave it in". */
export function filterTargets<T>(
  list: T[],
  idOf: (item: T) => string,
  caps: Capabilities = capabilities(),
): T[] {
  if (caps.avif !== false) return list
  return list.filter((item) => idOf(item) !== 'avif')
}
