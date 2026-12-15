// Ana sayfanın saf ödev mantığı: açılmış ödev kaydı (ünlem) ve geçmiş kazanımlar.
import type { StudentHome, SubmitResult } from '../data/types'

type Store = Pick<Storage, 'getItem' | 'setItem'>

export const taskKey = (taskId: string) => 'task:' + taskId
export const topicKey = (assignmentId: string, start: number) => `common:${assignmentId}:${start}`
const storageKey = (studentId: string, item: string) => `odevrotasi_opened_${studentId}_${item}`

// Depolama kapalıysa ünlem en azından bu oturumda geri gelmesin.
const memory = new Set<string>()
const browserStore = (): Store | undefined => { try { return globalThis.localStorage } catch { return undefined } }

export function markOpened(studentId: string, item: string, store = browserStore()) {
  const key = storageKey(studentId, item)
  memory.add(key)
  try { store?.setItem(key, '1') } catch { /* boş */ }
}

/** Verilen bekleyen ödevlerden en az biri hiç açılmadıysa true. Bitenler listeye konmaz. */
export function hasUnopened(studentId: string, pending: string[], store = browserStore()) {
  return pending.some((item) => {
    const key = storageKey(studentId, item)
    if (memory.has(key)) return false
    try { return store?.getItem(key) !== '1' } catch { return true }
  })
}

/** 1-3 yıldız: hepsi doğru 3, yarısı ve fazlası 2, bitirdiysen 1. */
export function rating(correct: number, total: number) {
  if (total > 0 && correct === total) return 3
  return total > 0 && correct / total >= 0.5 ? 2 : 1
}

/** Başlıktaki ders ve tarih aralığını atıp konu adını bırakır. */
export function shortTitle(title: string) {
  const rest = title.split(/\d{1,2}\.\d{1,2}\.\d{2,4}\s*[–—-]\s*\d{1,2}\.\d{1,2}\.\d{2,4}/).pop()?.trim()
  return rest || title.trim()
}

/** API açık ödevi geçmişten kimliğiyle ayırır. Farklı haftaların başlıkları aynı olabilir. */
export function achievements(past: StudentHome['past'], currentTitle: string | undefined, result: SubmitResult | null) {
  const list = [...past].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map(({ title, correct, total, stars_earned }) => ({ title, correct, total, stars_earned }))
  if (currentTitle === undefined || !result) return list
  return [{ title: currentTitle, correct: result.correct, total: result.total, stars_earned: result.stars_earned }, ...list]
}
