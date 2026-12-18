// Ana sayfanın saf ödev mantığı: açılmış ödev kaydı (ünlem) ve geçmiş kazanımlar.
import type { StudentHome, SubmitResult } from '../data/types'

type Store = Pick<Storage, 'getItem' | 'setItem'>

export const taskKey = (taskId: string) => 'task:' + taskId
export const topicKey = (assignmentId: string, start: number) => `common:${assignmentId}:${start}`
export const workbookKey = (assignmentId: string) => `workbook:${assignmentId}`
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

// 18–21 Aralık defterinde sunucu total'i tüm sorulardır (70/77); doğru sayısı yalnız şıklılardan (24/29) gelir.
const WORKBOOK_TITLE = /^Matematik Türkçe ve Fen Bilimleri 18\.12\.26–21\.12\.26 /
const WORKBOOK_CHOICES: Record<number, number> = { 70: 24, 77: 29 }

/** Gösterilecek payda: defterde yalnız şıklı soru sayısı, diğer ödevlerde total. Açıklar yanlış sayılmaz. */
export function choiceTotal(title: string, total: number, choices?: number) {
  if (choices !== undefined) return choices
  return WORKBOOK_TITLE.test(title) && WORKBOOK_CHOICES[total] ? WORKBOOK_CHOICES[total] : total
}

/** API açık ödevi geçmişten kimliğiyle ayırır. Farklı haftaların başlıkları aynı olabilir.
 * currentChoices: açık ödev defterse şıklı soru sayısı. */
export function achievements(past: StudentHome['past'], currentTitle: string | undefined, result: SubmitResult | null, currentChoices?: number) {
  const list = [...past].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map(({ title, correct, total, stars_earned }) => ({ title, correct, total: choiceTotal(title, total), stars_earned }))
  if (currentTitle === undefined || !result) return list
  return [{ title: currentTitle, correct: result.correct, total: choiceTotal(currentTitle, result.total, currentChoices), stars_earned: result.stars_earned }, ...list]
}
