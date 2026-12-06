/** Local conversion history in IndexedDB, with optional output blob retention. */

const DB_NAME = 'omniconvert'
const DB_VERSION = 1
const HISTORY_STORE = 'history'
const BLOB_STORE = 'blobs'

/** Deleted entries wait in the recycle bin for this long, then are purged. */
export const BIN_DAYS = 30
const BIN_MS = BIN_DAYS * 24 * 60 * 60 * 1000
const ENTRY_OVERHEAD_BYTES = 640

export interface HistoryEntry {
  id: string
  name: string
  outName: string
  from: string
  to: string
  sizeIn: number
  sizeOut: number
  at: number
  /** Set when the entry was moved to the recycle bin. */
  deletedAt?: number
  mime: string
  durationMs?: number
  path?: string
  kept?: boolean
}

/** True when the entry has been soft-deleted to the recycle bin. */
export function isDeleted(entry: HistoryEntry | null | undefined): boolean {
  return !!(entry?.deletedAt)
}

let databasePromise: Promise<IDBDatabase | null> | null = null

function openDatabase(): Promise<IDBDatabase | null> {
  if (databasePromise) return databasePromise
  databasePromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null)
      return
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(HISTORY_STORE)) {
        database.createObjectStore(HISTORY_STORE, { keyPath: 'id' })
      }
      if (!database.objectStoreNames.contains(BLOB_STORE)) {
        database.createObjectStore(BLOB_STORE)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
    request.onblocked = () => resolve(null)
  })
  return databasePromise
}

function wrap<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

function done(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => resolve()
    transaction.onabort = () => resolve()
  })
}

export async function saveHistory(entry: HistoryEntry, blob?: Blob): Promise<void> {
  const database = await openDatabase()
  if (!database) return
  try {
    const transaction = database.transaction([HISTORY_STORE, BLOB_STORE], 'readwrite')
    transaction.objectStore(HISTORY_STORE).put(entry)
    if (blob && entry.deletedAt) {
      transaction.objectStore(BLOB_STORE).put(blob, entry.id)
    } else {
      transaction.objectStore(BLOB_STORE).delete(entry.id)
    }
    await done(transaction)
    await trimHistory(database)
  } catch {
    /* history is a convenience: quota or private-mode failures stay silent */
  }
}

/** Keeps the newest 40 live entries and removes their blobs along with them. */
async function trimHistory(database: IDBDatabase): Promise<void> {
  const transaction = database.transaction([HISTORY_STORE, BLOB_STORE], 'readwrite')
  const historyStore = transaction.objectStore(HISTORY_STORE)
  const blobStore = transaction.objectStore(BLOB_STORE)
  const all = (await wrap(historyStore.getAll())) as HistoryEntry[]
  all
    .filter((entry) => !entry.deletedAt)
    .sort((a, b) => b.at - a.at)
    .slice(40)
    .forEach((entry) => {
      historyStore.delete(entry.id)
      blobStore.delete(entry.id)
    })
  await done(transaction)
}

/** Anything older than 30 days in the bin is gone for good. */
export async function purgeExpired(): Promise<number> {
  const database = await openDatabase()
  if (!database) return 0
  const cutoff = Date.now() - BIN_MS
  const transaction = database.transaction([HISTORY_STORE, BLOB_STORE], 'readwrite')
  const historyStore = transaction.objectStore(HISTORY_STORE)
  const blobStore = transaction.objectStore(BLOB_STORE)
  const all = (await wrap(historyStore.getAll())) as HistoryEntry[]
  const expired = all.filter((entry) => entry.deletedAt && entry.deletedAt < cutoff)
  for (const entry of expired) {
    historyStore.delete(entry.id)
    blobStore.delete(entry.id)
  }
  await done(transaction)
  return expired.length
}

export async function listHistory(limit = 12): Promise<HistoryEntry[]> {
  const database = await openDatabase()
  if (!database) return []
  try {
    await purgeExpired()
    const store = database.transaction(HISTORY_STORE, 'readonly').objectStore(HISTORY_STORE)
    const all = (await wrap(store.getAll())) as HistoryEntry[]
    return all
      .filter((entry) => !entry.deletedAt)
      .sort((a, b) => b.at - a.at)
      .slice(0, limit)
  } catch {
    return []
  }
}

export async function listBin(): Promise<HistoryEntry[]> {
  const database = await openDatabase()
  if (!database) return []
  try {
    await purgeExpired()
    const store = database.transaction(HISTORY_STORE, 'readonly').objectStore(HISTORY_STORE)
    const all = (await wrap(store.getAll())) as HistoryEntry[]
    return all.filter((entry) => entry.deletedAt).sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0))
  } catch {
    return []
  }
}

export async function readStoredBlob(id: string): Promise<Blob | null> {
  const database = await openDatabase()
  if (!database) return null
  try {
    const store = database.transaction(BLOB_STORE, 'readonly').objectStore(BLOB_STORE)
    const blob = await wrap(store.get(id))
    return blob instanceof Blob ? blob : null
  } catch {
    return null
  }
}

/** Moves an entry to the recycle bin; the file itself stays recoverable. */
export async function deleteHistoryEntry(id: string): Promise<void> {
  const database = await openDatabase()
  if (!database) return
  const transaction = database.transaction(HISTORY_STORE, 'readwrite')
  const store = transaction.objectStore(HISTORY_STORE)
  const entry = (await wrap(store.get(id))) as HistoryEntry | undefined
  if (entry) store.put({ ...entry, deletedAt: Date.now() })
  await done(transaction)
}

export async function restoreHistoryEntry(id: string): Promise<void> {
  const database = await openDatabase()
  if (!database) return
  const transaction = database.transaction(HISTORY_STORE, 'readwrite')
  const store = transaction.objectStore(HISTORY_STORE)
  const entry = (await wrap(store.get(id))) as HistoryEntry | undefined
  if (entry) {
    const { deletedAt: _deletedAt, ...rest } = entry
    store.put(rest)
  }
  await done(transaction)
}

/** Removes one bin entry and its stored file, without waiting for the 30 days. */
export async function purgeHistoryEntry(id: string): Promise<void> {
  const database = await openDatabase()
  if (!database) return
  const transaction = database.transaction([HISTORY_STORE, BLOB_STORE], 'readwrite')
  transaction.objectStore(HISTORY_STORE).delete(id)
  transaction.objectStore(BLOB_STORE).delete(id)
  await done(transaction)
}

/** Wipes the history, the recycle bin and every stored output. */
export async function clearHistory(): Promise<void> {
  const database = await openDatabase()
  if (!database) return
  const transaction = database.transaction([HISTORY_STORE, BLOB_STORE], 'readwrite')
  transaction.objectStore(HISTORY_STORE).clear()
  transaction.objectStore(BLOB_STORE).clear()
  await done(transaction)
}

export interface StorageUsage {
  usage: number
  quota: number
}

/**
 * Bytes OmniConvert itself is holding, so clearing really does read as zero.
 * navigator.storage.estimate() also counts the cached app shell, which would
 * never reach zero.
 */
export async function storageUsage(): Promise<StorageUsage | null> {
  const database = await openDatabase()
  let usage = 0
  if (database) {
    try {
      const transaction = database.transaction([HISTORY_STORE, BLOB_STORE], 'readonly')
      const entries = (await wrap(transaction.objectStore(HISTORY_STORE).getAll())) as HistoryEntry[]
      const keys = (await wrap(transaction.objectStore(BLOB_STORE).getAllKeys())) as IDBValidKey[]
      usage += entries.length * ENTRY_OVERHEAD_BYTES
      for (const key of keys) {
        const blob = await wrap(transaction.objectStore(BLOB_STORE).get(key))
        if (blob instanceof Blob) usage += blob.size
      }
    } catch {
      usage = 0
    }
  }
  let quota = 0
  try {
    const estimate = await navigator.storage?.estimate?.()
    quota = estimate?.quota ?? 0
  } catch {
    quota = 0
  }
  return { usage, quota }
}