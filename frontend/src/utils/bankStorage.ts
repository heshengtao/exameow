import type { QuestionBank } from '@exameow/shared'
import { isTauri } from './platform'
import { parseBanks, readBankFile, writeBankFile, type BankFiles } from './bankFileStore'

// Keep the large bank collection out of the small synchronous localStorage quota.
const LEGACY_KEY = 'exameow-banks'
const DB_NAME = 'exameow-bank-storage'
const STORE = 'snapshots'
let db: IDBDatabase | undefined
let initial: unknown[] = []
let writes: Promise<void> = Promise.resolve()
let pending = 0
let nativeFiles: BankFiles | undefined

async function openNativeFiles(): Promise<BankFiles> {
  const fs = await import('@tauri-apps/plugin-fs')
  const baseDir = fs.BaseDirectory.AppData
  const dir = 'question-banks'
  await fs.mkdir(dir, { baseDir, recursive: true })
  return {
    async read(path) {
      const file = dir + '/' + path
      return await fs.exists(file, { baseDir }) ? fs.readTextFile(file, { baseDir }) : null
    },
    write: (path, value) => fs.writeTextFile(dir + '/' + path, value, { baseDir }),
    rename: (from, to) => fs.rename(dir + '/' + from, dir + '/' + to, { oldPathBaseDir: baseDir, newPathBaseDir: baseDir }),
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Cannot open bank storage'))
    request.onblocked = () => reject(new Error('Bank storage is blocked by another window'))
  })
}

function read(key: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const tx = db!.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).get(key)
    let value: unknown
    request.onsuccess = () => { value = request.result }
    tx.oncomplete = () => resolve(value)
    tx.onabort = () => reject(tx.error ?? new Error('Bank read aborted'))
  })
}

function writeSnapshot(value: unknown[], legacy = false): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db!.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    const previous = store.get('current')
    previous.onsuccess = () => {
      if (previous.result !== undefined) store.put(previous.result, 'previous')
      if (legacy) store.put(value, 'legacy-backup')
      store.put(value, 'current')
    }
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? new Error('Bank write aborted'))
  })
}

export async function initializeBankStorage(): Promise<void> {
  if (isTauri()) {
    let files: BankFiles
    let value: unknown[] | null
    try {
      files = await openNativeFiles()
      value = await readBankFile(files)
    } catch (error) {
      // Older shells may receive a frontend OTA without the new FS permissions.
      // Only fall back for an ACL rejection, never for a disk or parse error.
      if (!/not allowed|not permitted|forbidden|scope/i.test(String(error))) throw error
      window.dispatchEvent(new CustomEvent('bank-storage-warning'))
      await initializeBrowserStorage()
      return
    }
    if (value === null) {
      // Prefer an existing IndexedDB snapshot, then the legacy localStorage key.
      db = await openDatabase()
      const saved = await read('current')
      const raw = saved === undefined ? localStorage.getItem(LEGACY_KEY) : null
      const legacy = saved !== undefined ? saved : raw === null ? null : parseBanks(raw)
      if (legacy !== null && !Array.isArray(legacy)) throw new Error('Invalid legacy banks')
      if (legacy !== null) {
        await writeBankFile(files, legacy)
        value = await readBankFile(files)
        if (JSON.stringify(value) !== JSON.stringify(legacy)) throw new Error('Bank migration verification failed')
      }
    }
    nativeFiles = files
    initial = value ?? []
    return
  }
  await initializeBrowserStorage()
}

async function initializeBrowserStorage(): Promise<void> {
  db = await openDatabase()
  let value = await read('current')
  if (value === undefined) {
    const raw = localStorage.getItem(LEGACY_KEY)
    const legacy = raw === null ? [] : parseBanks(raw)
    // Keep the legacy value for rollback to an older application build.
    await writeSnapshot(legacy, true)
    value = await read('current')
    if (!Array.isArray(value) || JSON.stringify(value) !== JSON.stringify(legacy)) {
      throw new Error('Bank migration verification failed')
    }
  }
  if (!Array.isArray(value)) throw new Error('Bank data is invalid; refusing to overwrite it')
  initial = value
}

export function initialBanks(): unknown[] { return initial }

export function persistBanks(banks: QuestionBank[]): void {
  // Capture an immutable snapshot now; Vue reactive proxies cannot be structured-cloned.
  const snapshot = JSON.parse(JSON.stringify(banks)) as unknown[]
  pending++
  writes = writes.then(() => nativeFiles ? writeBankFile(nativeFiles, snapshot) : writeSnapshot(snapshot)).then(() => {
    window.dispatchEvent(new CustomEvent('bank-storage-saved'))
  }).catch((error: unknown) => {
    console.error('Bank persistence failed', error)
    window.dispatchEvent(new CustomEvent('bank-storage-error'))
  }).finally(() => { pending-- })
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', event => {
    if (pending) {
      event.preventDefault()
      event.returnValue = ''
    }
  })
}
