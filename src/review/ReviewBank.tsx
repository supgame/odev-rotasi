// Tekrar paketi (sunu1, sunu2): banka okuma, ödev eşleştirme ve taslak. Cevap anahtarı burada YOK.
import weekJson from './week.json'
import bankJson from './bank.json'
import type { Question, StudentHome } from '../data/types'
import type { DraftStore } from '../student/previewContext'

export type ReviewKind = 'choice' | 'match' | 'fill' | 'move'
export type ReviewGrade = 3 | 4
export type ReviewItem = {
  id: string; type: 'mc'; text: string; options: string[]; kind: ReviewKind
  subject?: string; clock?: string
  scene?: string; left?: string[]; right?: string[]
}
type A = NonNullable<StudentHome['assignment']>

export const REVIEW_COUNT = 12
export const SLOT = '□'
/** Eşleştirmede seçenek k: sol i → sağ REVIEW_PERMS[k][i]. */
export const REVIEW_PERMS: readonly (readonly number[])[] = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]

export const reviewId = (grade: ReviewGrade, n: number, week = false) => `${week ? 'sunu2' : 'sunu1'}-${grade}-${String(n).padStart(2, '0')}`

const strings = (v: unknown, n?: number): v is string[] =>
  Array.isArray(v) && v.every((s) => typeof s === 'string' && s.trim() !== '') && (n === undefined || v.length === n)

function validItem(x: unknown, grade: ReviewGrade, k: number, week: boolean): x is ReviewItem {
  if (!x || typeof x !== 'object') return false
  const q = x as Record<string, unknown>
  if (q.id !== reviewId(grade, k + 1, week) || q.type !== 'mc' || typeof q.text !== 'string' || !q.text.trim() || !strings(q.options)) return false
  const n = q.options.length
  switch (q.kind) {
    case 'choice': return n >= 2
    case 'fill': case 'move':
      return n >= 2 && typeof q.scene === 'string' && q.scene.split(SLOT).length === 2
    case 'match':
      return n === REVIEW_PERMS.length && strings(q.left, 3) && strings(q.right, 3)
        && [...q.left, ...q.right].every((s) => Array.from(s).length <= 20)
    default: return false
  }
}

export function taskText(q: ReviewItem) {
  switch (q.kind) {
    case 'choice': return 'Doğru seçeneğe dokun.'
    case 'fill': return 'Cevabına dokun ya da kartı sürükle.'
    case 'move': return 'Cevabına dokun ya da kartı sürükle.'
    case 'match': return 'Soldaki kartı sağdaki eşiyle birleştir.'
  }
}

const cache = new Map<string, ReviewItem[] | null>()
/** Sınıfın 12 sorusu; banka eksik ya da bozuksa null (eski akış sürer). */
export function reviewBank(grade: number, week = false): ReviewItem[] | null {
  if (grade !== 3 && grade !== 4) return null
  const key = reviewId(grade, 1, week)
  if (cache.has(key)) return cache.get(key)!
  const raw = ((week ? weekJson : bankJson) as unknown as Partial<Record<string, unknown>>)?.[String(grade)]
  const list = Array.isArray(raw) && raw.length === REVIEW_COUNT && raw.every((x, k) => validItem(x, grade, k, week)) ? raw as ReviewItem[] : null
  cache.set(key, list)
  return list
}

/** Ödevin bütün soruları bankayla sırasıyla, kimlik/metin/şık olarak birebir aynıysa banka öğeleri. */
export function reviewItems(grade: number, questions: Pick<Question, 'id' | 'type' | 'text' | 'options'>[]): ReviewItem[] | null {
  const bank = reviewBank(grade, questions[0]?.id?.startsWith('sunu2-'))
  if (!bank || questions.length !== bank.length) return null
  const same = bank.every((b, k) => {
    const q = questions[k]
    return q.id === b.id && q.type === 'mc' && q.text === b.text
      && q.options.length === b.options.length && q.options.every((o, j) => o === b.options[j])
  })
  return same ? bank : null
}

/** Yerel öğretmen denemesi için sunucuya hiç gitmeyen ödev kabı (anahtar yok). */
export function reviewAssignment(grade: ReviewGrade, week = false): A | null {
  const bank = reviewBank(grade, week)
  if (!bank) return null
  return {
    id: `yerel-${week ? 'sunu2' : 'tekrar'}-${grade}`,
    title: week ? (grade === 3 ? 'Saatler, trafik ve yazım' : 'Okuma, sağlığımız ve çarpma') : grade === 3 ? 'Büyük harf, nokta ve soru işareti' : 'Çarpmada yer değiştirme ve parantez',
    closes_at: '2099-12-31T21:00:00Z',
    questions: bank.map(({ id, type, text, options }) => ({ id, type, text, options })),
  }
}

export const permIndex = (links: readonly number[]) =>
  REVIEW_PERMS.findIndex((p) => p.every((v, i) => v === links[i]))

// ---------- Taslak ----------
// Anahtar ve {answers, i} biçimi Quiz taslağıyla aynı: ana sayfa sayacı da okuyabilsin.
// Yarım eşleştirme (partial) yalnız bu cihazda durur, cevap sayılmaz ve sunucuya gitmez.
export type ReviewDraft = { answers: Record<string, number>; i: number; partial: Record<string, number[]>; started: boolean }
const draftKey = (studentId: string, assignmentId: string) => `odev-rotasi:taslak:${studentId}:${assignmentId}`
const store = (s?: DraftStore): DraftStore | null => { try { return s ?? localStorage } catch { return null } }

export function validLinks(v: unknown): v is number[] {
  if (!Array.isArray(v) || v.length !== 3) return false
  const used = v.filter((x) => x !== -1)
  return v.every((x) => Number.isInteger(x) && x >= -1 && x <= 2) && new Set(used).size === used.length
}

export function loadReviewDraft(studentId: string, assignmentId: string, items: ReviewItem[], s?: DraftStore): ReviewDraft | null {
  try {
    const raw = store(s)?.getItem(draftKey(studentId, assignmentId))
    if (!raw) return null
    const d = JSON.parse(raw) as Partial<ReviewDraft>
    const answers: Record<string, number> = {}
    const partial: Record<string, number[]> = {}
    for (const q of items) {
      const k = d.answers?.[q.id]
      if (Number.isInteger(k) && k! >= 0 && k! < q.options.length) answers[q.id] = k!
      else if (q.kind === 'match' && validLinks(d.partial?.[q.id]) && d.partial![q.id].some((x) => x !== -1)) partial[q.id] = d.partial![q.id]
    }
    const i = Math.min(Math.max(0, Number(d.i) | 0), items.length - 1)
    return { answers, partial, i, started: d.started === true || Object.keys(answers).length > 0 }
  } catch { return null }
}

export function saveReviewDraft(studentId: string, assignmentId: string, d: ReviewDraft, s?: DraftStore) {
  try { store(s)?.setItem(draftKey(studentId, assignmentId), JSON.stringify(d)) } catch { /* boş */ }
}

export function clearReviewDraft(studentId: string, assignmentId: string, s?: DraftStore) {
  try { store(s)?.removeItem(draftKey(studentId, assignmentId)) } catch { /* boş */ }
}

/** Bellekte duran taslak deposu (yerel öğretmen denemesi). */
export function memoryDrafts(): DraftStore {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v) }, removeItem: (k) => { m.delete(k) } }
}
