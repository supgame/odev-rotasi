// Web Locks bulunmayan tarayıcılarda aynı nesne deposundaki readwrite
// işlemleri sekmeler arasında sırayla çalışır. Buraya öğrenci verisi yazılmaz.
function withDatabaseLock<T>(database: string, key: string, commit: () => T) {
  return new Promise<T>((resolve, reject) => {
    const request = window.indexedDB.open(database, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('locks')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      try {
        const tx = db.transaction('locks', 'readwrite')
        tx.onabort = () => reject(tx.error)
        tx.objectStore('locks').get(key).onsuccess = () => {
          // localStorage yazımı eşzamanlıdır. Sonrasında IDB'ye yazılacak veri yok.
          try { resolve(commit()) } catch (error) { reject(error) }
        }
      } catch (error) { reject(error) }
      finally { db.close() }
    }
  })
}

// Askıya alınmış bir sekmenin kilidini sonsuza dek bekleme. Kilit zaman
// aşımından sonra verilirse eski işlem, yeni bir hamleyi artık yazamaz.
export async function withWriteLock<T extends object>(database: string, key: string, commit: () => T): Promise<T> {
  const locks = window.navigator?.locks
  let timer: ReturnType<typeof setTimeout> | undefined
  let expired = false
  const deadline = performance.now() + 8000
  let written: T | undefined
  function guardedCommit() {
    if (expired || performance.now() >= deadline) throw new Error('Kayıt süresi doldu.')
    return written = commit()
  }
  try {
    const work = locks ? locks.request(key, guardedCommit) : withDatabaseLock(database, key, guardedCommit)
    const limit = new Promise<T>((resolve, reject) => {
      timer = setTimeout(() => {
        if (written) resolve(written)
        else { expired = true; reject(new Error('Kilit bekleme süresi doldu.')) }
      }, 8000)
    })
    return await Promise.race([work, limit])
  } finally {
    expired = true
    clearTimeout(timer)
  }
}
