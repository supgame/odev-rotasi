import { useCallback, useEffect, useState } from 'react'
import { api } from '../data/api'
import type { DraftAnswers } from '../data/types'
import { createProgressQueue, hash53, type ProgressQueue } from './progressQueue'
import { syncScopeSuffix, type DraftScope } from './draftScope'

// Taslak cevapları arka planda sunucuya eşitler. token null ya da 'preview' ise HİÇ istek atmaz.
// update(): cevap haritasının TAMAMI (yerel geri yükleme dahil). Aynı kalan değerler için istek çıkmaz.
type Entry = { q: ProgressQueue; subs: number; listeners: Set<() => void> }
// Aynı öğrenci+ödev için tek kuyruk: StrictMode / yeniden bağlanma iki ayrı kuyruk yaratıp sırayı bozmasın.
const registry = new Map<string, Entry>()

function storage(): Storage | null { try { return localStorage } catch { return null } }

function entryFor(token: string, assignmentId: string, studentId: string, scope: DraftScope = 'legacy'): { key: string; entry: Entry } {
  // Anahtar yalnız özet içerir; token kendisi sadece bellekte (send kapanışında) durur, diske yazılmaz.
  const th = hash53(token)
  const key = `${th}:${assignmentId}${syncScopeSuffix(scope)}`
  // Eşitleme işaretçisi oturumdan bağımsız: yalnız kararlı öğrenci kimliği + ödev.
  const sh = hash53(studentId)
  let entry = registry.get(key)
  if (!entry) {
    const e: Entry = { q: null as unknown as ProgressQueue, subs: 0, listeners: new Set() }
    e.q = createProgressQueue({
      send: (patch) => api.saveProgress(token, assignmentId, patch),
      storage: storage(),
      storeKey: `odev-rotasi:esitlendi:${sh}:${assignmentId}${syncScopeSuffix(scope)}`,
      salt: sh,
      onChange: () => { e.listeners.forEach((f) => f()); release(key, e) },
    })
    registry.set(key, e); entry = e
  }
  return { key, entry }
}
// Kimse dinlemiyor ve bekleyen iş yoksa kuyruğu bırak (bellek + kullanıcılar arası kalıntı olmasın).
function release(key: string, e: Entry) {
  if (e.subs === 0 && (e.q.settled() || e.q.releasable()) && registry.get(key) === e) registry.delete(key)
}

export function useProgress(token: string | null, assignmentId: string, studentId: string, scope: DraftScope = 'legacy') {
  const active = !!token && token !== 'preview' && !!assignmentId && !!studentId
  const [status, setStatus] = useState('idle')

  // update kararlı: token/ödev değişmedikçe aynı fonksiyon. Kuyruk ilk çağrıda, kayıt defterinde yaratılır.
  const update = useCallback((answers: DraftAnswers) => {
    if (!active) return
    entryFor(token, assignmentId, studentId, scope).entry.q.update(answers)
  }, [active, token, assignmentId, studentId, scope])
  const flush = useCallback(() => {
    if (!active) return
    const e = registry.get(`${hash53(token)}:${assignmentId}${syncScopeSuffix(scope)}`)
    if (e) void e.q.flush()
  }, [active, token, assignmentId, scope])

  useEffect(() => {
    if (!active) return
    const { key, entry } = entryFor(token, assignmentId, studentId, scope)
    entry.subs++
    const sync = () => setStatus(entry.q.state())
    entry.listeners.add(sync); sync()
    const hide = () => { if (document.visibilityState === 'hidden') void entry.q.flush() }
    const out = () => void entry.q.flush()
    const on = () => void entry.q.resume()
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', out)
    window.addEventListener('online', on)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', out)
      window.removeEventListener('online', on)
      void entry.q.flush()
      entry.listeners.delete(sync); entry.subs--
      release(key, entry)
    }
  }, [active, token, assignmentId, studentId, scope])

  return { update, status: active ? status : 'idle', flush }
}
