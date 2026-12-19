import type { DraftAnswers, Question, TProgress, TSubmission } from '../data/types'

/* Sonuçlar ekranının saf hesapları. Arayüzden bağımsız, sahte veriyle test edilir. */

const LETTERS = 'ABCDEFGH'
export const optionLetter = (i: number) => LETTERS[i] ?? String(i + 1)

export type Verdict = 'dogru' | 'yanlis' | 'bos' | 'devam' | 'inceleme' | 'anahtar-yok'
export type Status = 'teslim' | 'devam' | 'gonderilmedi' | 'yok' | 'kagit'

export interface ReviewRow {
  id: string
  no: number
  text: string
  open: boolean
  verdict: Verdict
  givenLabel: string // "B) 473" ya da yazılı yanıt; boşsa ''
  partial: string // yarım yazılmış içerik (sayılmaz)
  correctLabel: string // "C) 483" ya da ''
}

export interface StudentResult {
  studentId: string
  status: Status
  source: 'teslim' | 'taslak' | 'kagit' | 'yok'
  answered: number // yanıtlanan soru (tamamlanmış, açık dahil)
  total: number // toplam soru
  correct: number
  wrong: number
  choiceTotal: number
  openGiven: number
  openTotal: number
  stars: number | null // yalnız teslimde
  draftAt: string | null
  rows: ReviewRow[]
  keyMissing: boolean
  noDetail?: boolean
}

const asChoice = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0) return v
  if (typeof v === 'string' && /^\d+$/.test(v.trim())) return Number(v.trim())
  return null
}
const isPartial = (v: unknown): v is { partial: string } =>
  !!v && typeof v === 'object' && typeof (v as { partial?: unknown }).partial === 'string'
const textOf = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

export const hasKey = (q: Question) => q.type !== 'open' && Number.isInteger(q.answer) && (q.answer as number) >= 0 && (q.answer as number) < q.options.length

function optLabel(q: Question, i: number) {
  const t = q.options[i]
  return t === undefined ? '' : `${optionLetter(i)}) ${t}`
}

/** Tek soru için karar. Yalnız tamamlanmış, anahtarı olan ve farklı seçim "yanlış" olur. */
export function judge(q: Question, raw: unknown): ReviewRow {
  const base = { id: q.id, no: 0, text: q.text, open: q.type === 'open', partial: '', correctLabel: hasKey(q) ? optLabel(q, q.answer as number) : '' }
  if (q.type === 'open') {
    if (isPartial(raw)) {
      const p = raw.partial.trim()
      return { ...base, verdict: p ? 'devam' : 'bos', givenLabel: '', partial: p }
    }
    const t = textOf(raw)
    return { ...base, verdict: t ? 'inceleme' : 'bos', givenLabel: t }
  }
  if (isPartial(raw)) {
    const p = raw.partial.trim()
    return { ...base, verdict: p ? 'devam' : 'bos', givenLabel: '', partial: p }
  }
  const c = asChoice(raw)
  if (c === null) return { ...base, verdict: 'bos', givenLabel: '' }
  // Seçenek dışı (eski veri) → yazı olarak göster, yanlış sayma
  if (c >= q.options.length) return { ...base, verdict: 'inceleme', givenLabel: `Seçenek ${c + 1} (listede yok)` }
  const label = optLabel(q, c)
  if (!hasKey(q)) return { ...base, verdict: 'anahtar-yok', givenLabel: label }
  return { ...base, verdict: c === q.answer ? 'dogru' : 'yanlis', givenLabel: label }
}

export function buildResult(questions: Question[], studentId: string, sub: TSubmission | undefined, prog: TProgress | undefined): StudentResult {
  const total = questions.length
  const openTotal = questions.filter((q) => q.type === 'open').length
  const choiceTotal = total - openTotal
  const isPaper = sub?.source === 'kagit'
  const answers: DraftAnswers | Record<string, number | string> = sub && !isPaper ? sub.answers ?? {} : !sub && prog ? prog.answers ?? {} : {}
  const rows: ReviewRow[] = questions.map((q, i) => ({ ...judge(q, (answers as Record<string, unknown>)[q.id]), no: i + 1 }))
  const keyMissing = questions.some((q) => q.type !== 'open' && !hasKey(q))
  const base = { studentId, total, choiceTotal, openTotal, keyMissing, draftAt: sub ? null : prog?.updated_at ?? null }
  if (isPaper) {
    // Kâğıt: soru ayrıntısı uydurulmaz.
    return { ...base, status: 'kagit', source: 'kagit', answered: 0, correct: sub!.correct, wrong: 0, openGiven: 0, stars: sub!.stars_earned, rows: [] }
  }
  const answered = rows.filter((r) => r.verdict !== 'bos' && r.verdict !== 'devam').length
  const openGiven = rows.filter((r) => r.open && r.verdict === 'inceleme').length
  if (sub) {
    // Teslim taslağı ezer. Yanlış yalnız anahtarı olan seçenekli sorulardan.
    const noDetail = Object.keys(sub.answers ?? {}).length === 0
    if (noDetail) {
      // Eski kayıt: yanıt ayrıntısı yok, yalnız sunucu sayıları güvenilir.
      const wrong = Math.max(0, Math.min(choiceTotal, sub.total) - sub.correct)
      return { ...base, status: 'teslim', source: 'teslim', answered: total, correct: sub.correct, wrong, openGiven: 0, stars: sub.stars_earned, rows: [], noDetail: true }
    }
    const wrong = rows.filter((r) => r.verdict === 'yanlis').length
    return { ...base, status: 'teslim', source: 'teslim', answered, correct: sub.correct, wrong, openGiven, stars: sub.stars_earned, rows }
  }
  if (prog) {
    const correct = rows.filter((r) => r.verdict === 'dogru').length
    const wrong = rows.filter((r) => r.verdict === 'yanlis').length
    return { ...base, status: answered >= total && total > 0 ? 'gonderilmedi' : 'devam', source: 'taslak', answered, correct, wrong, openGiven, stars: null, rows }
  }
  return { ...base, status: 'yok', source: 'yok', answered: 0, correct: 0, wrong: 0, openGiven: 0, stars: null, rows }
}

export const STATUS_TEXT: Record<Status, string> = {
  teslim: 'Teslim etti',
  devam: 'Devam ediyor',
  gonderilmedi: 'Yanıtladı, göndermedi',
  yok: 'Kayıt yok',
  kagit: 'Kâğıttan',
}

export const VERDICT_TEXT: Record<Verdict, string> = {
  dogru: 'Doğru',
  yanlis: 'Yanlış',
  bos: 'Boş',
  devam: 'Yarım (sayılmadı)',
  inceleme: 'Yazılı yanıt',
  'anahtar-yok': 'Anahtar yok',
}

export function summaryText(r: StudentResult): string {
  if (r.status === 'kagit') return `Kâğıttan eklendi: ${r.correct} / ${r.choiceTotal} doğru. Soru ayrıntısı yok.`
  if (r.noDetail) return `Eski kayıt: ${r.correct} doğru, ${r.wrong} yanlış. Soru soru ayrıntı kayıtlı değil.`
  if (r.status === 'yok') return 'Bu ödev için kayıt yok.'
  const bits = [`${r.answered} / ${r.total} soru yanıtlı`]
  if (r.choiceTotal) bits.push(`seçenekli sorularda ${r.correct} doğru, ${r.wrong} yanlış`)
  if (r.openTotal) bits.push(`${r.openGiven} açık yanıt elle incelenecek`)
  const blank = r.total - r.answered
  if (blank > 0) bits.push(`${blank} boş ya da yarım`)
  return bits.join(' · ') + '.'
}

/** Öğrenci kartındaki tek satırlık özet. Doğru ve yanlış yalnız seçenekli sorular içindir. */
export function rosterLine(r: StudentResult): string {
  if (r.status === 'kagit') return `Kâğıttan: ${r.correct} / ${r.choiceTotal} doğru`
  if (r.noDetail) return `${r.correct} doğru · ${r.wrong} yanlış`
  const bits = [`${r.answered}/${r.total} yanıtlı`]
  if (r.choiceTotal) bits.push(`${r.correct} doğru`, `${r.wrong} yanlış`)
  if (r.openTotal) bits.push(`${r.openGiven} yazılı yanıt`)
  return bits.join(' · ')
}

export type FilterMode = 'all' | 'answered' | 'wrong' | 'open' | 'empty'
export const FILTER_TEXT: Record<FilterMode, string> = {
  all: 'Tümü',
  answered: 'Yanıtlanan',
  wrong: 'Yalnız yanlışlar',
  open: 'Açık yanıt',
  empty: 'Boş ya da yarım',
}
export const FILTER_ORDER: FilterMode[] = ['all', 'answered', 'wrong', 'open', 'empty']

const isEmptyRow = (r: ReviewRow) => r.verdict === 'bos' || r.verdict === 'devam'
const matches = (r: ReviewRow, m: FilterMode) =>
  m === 'all' ? true : m === 'answered' ? !isEmptyRow(r) : m === 'wrong' ? r.verdict === 'yanlis' : m === 'open' ? r.open && !isEmptyRow(r) : isEmptyRow(r)

/** `true` eski kullanım: yalnız yanlışlar. */
export function filterRows(rows: ReviewRow[], mode: FilterMode | boolean): ReviewRow[] {
  const m: FilterMode = mode === true ? 'wrong' : mode === false ? 'all' : mode
  return m === 'all' ? rows : rows.filter((r) => matches(r, m))
}

export function countRows(rows: ReviewRow[]): Record<FilterMode, number> {
  return {
    all: rows.length,
    answered: filterRows(rows, 'answered').length,
    wrong: filterRows(rows, 'wrong').length,
    open: filterRows(rows, 'open').length,
    empty: filterRows(rows, 'empty').length,
  }
}

/** Sunucu hatasını ayır: geçişin eksik olması "çalışmadı" demek değildir. */
export type ProgressErr = 'gecis' | 'oturum' | 'ag' | 'diger'
export function classifyProgressError(e: unknown): ProgressErr {
  const m = (e instanceof Error ? e.message : String(e)).toLowerCase()
  if (/yetkisiz|oturum_yok|jwt|401|403|permission denied/.test(m)) return 'oturum'
  if (/pgrst202|42883|42p01|does not exist|could not find the function|schema cache|t_progress|tprogress|migration/.test(m)) return 'gecis'
  if (/failed to fetch|network|timeout|load failed|offline/.test(m)) return 'ag'
  return 'diger'
}
export const PROGRESS_ERR_TEXT: Record<ProgressErr, string> = {
  gecis: 'Taslak kayıtları henüz kurulmamış görünüyor (veritabanı güncellemesi eksik). Bu, öğrencilerin çalışmadığı anlamına gelmez. Teslimler aşağıda yine görünür.',
  oturum: 'Taslaklar için öğretmen oturumu doğrulanamadı. Çıkış yapıp yeniden gir.',
  ag: 'Taslaklara bağlanılamadı. İnternetini kontrol edip Yenile’ye bas. Teslimler yine görünür.',
  diger: 'Taslaklar şu an okunamadı. Teslimler yine görünür. Biraz sonra Yenile’yi dene.',
}

export function timeText(iso: string | null, now = Date.now()): string {
  if (!iso) return ''
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  const m = Math.round((now - t) / 60000)
  if (m < 1) return 'şimdi'
  if (m < 60) return `${m} dk önce`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} sa önce`
  return new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
}

/** Eski yanıt gelirse (hızlı ödev değişimi) atılsın diye istek sayacı. */
export function makeLatest() {
  let n = 0
  return { next: () => ++n, isCurrent: (id: number) => id === n }
}

/** Öğrenciyi sıralı tut: teslim, devam, gönderilmedi, kâğıt, kayıt yok. */
export const STATUS_ORDER: Record<Status, number> = { devam: 0, gonderilmedi: 1, teslim: 2, kagit: 3, yok: 4 }
