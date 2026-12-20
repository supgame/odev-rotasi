// Bireysel ödev dosyaları demo sırasında tarayıcının IndexedDB deposunda kalır.
import type { TaskMedia } from './types'
type MediaRecord = { expiresAt: number; media: TaskMedia }

function withMediaStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('odevrotasi_demo_task_media', 1)
    request.onerror = () => reject(request.error)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('media').createIndex('expiresAt', 'expiresAt')
    }
    request.onsuccess = () => {
      const db = request.result
      try {
        const transaction = db.transaction('media', mode)
        const result = run(transaction.objectStore('media'))
        transaction.oncomplete = () => { db.close(); resolve(result.result) }
        transaction.onabort = () => { db.close(); reject(transaction.error) }
      } catch (e) {
        db.close()
        reject(e)
      }
    }
  })
}

export function saveDemoTaskMedia(key: string, record: MediaRecord) {
  return withMediaStore('readwrite', (store) => store.add(record, key))
}

export async function readDemoTaskMedia(key: string) {
  const record: MediaRecord | undefined = await withMediaStore('readonly', (store) => store.get(key))
  return record && record.expiresAt > Date.now() ? record.media : undefined
}

export function deleteDemoTaskMedia(keys: string[]) {
  if (!keys.length) return Promise.resolve()
  return withMediaStore('readwrite', (store) => {
    for (const key of keys.slice(1)) store.delete(key)
    return store.delete(keys[0])
  }).then(() => undefined)
}

export function expireDemoTaskMedia() {
  void withMediaStore('readwrite', (store) => {
    const expired = store.index('expiresAt').getAllKeys(IDBKeyRange.upperBound(Date.now()))
    expired.onsuccess = () => { for (const key of expired.result) store.delete(key) }
    return expired
  }).catch(() => undefined)
}
