import { equipConflicts } from '../student/shopTrial'
import type { Equipped, Question, Slot, StudentHome, SubmitResult, TAssignment, Task } from './types'

export function publicAssignment(assignment: TAssignment): NonNullable<StudentHome['assignment']> {
  const { id, title, closes_at } = assignment
  const questions = assignment.questions.map(({ id, type, text, options }) => ({ id, type, text, options }))
  return { id, title, closes_at, questions }
}

export function gradeAssignment(a: TAssignment, answers: Record<string, number>): SubmitResult {
  const items = a.questions.map((q) => {
    const given = answers[q.id] ?? null
    return { id: q.id, given, answer: q.answer!, ok: given === q.answer, explanation: q.explanation }
  })
  const correct = items.filter((i) => i.ok).length
  return { correct, total: items.length, stars_earned: 10 + correct, items }
}

// 18–21 Aralık defteri (0042): 3. sınıf 70 soru / 24 şıklı, 4. sınıf 77 soru / 29 şıklı; kalanlar açık uçlu.
export const WORKBOOK_VERSION = 'aralik18-v1'
const WORKBOOK_SIZES: Record<3 | 4, { total: number; choices: number }> = { 3: { total: 70, choices: 24 }, 4: { total: 77, choices: 29 } }

export type WorkbookShape = { total: number; choices: number; open: number }

/** Yalnız sınıfına uyan, açık uçlu soru içeren defter; diğer her set eski akışta kalır. */
export function workbookShape(grade: number, questions: Pick<Question, 'type'>[]): WorkbookShape | null {
  const size = WORKBOOK_SIZES[grade as 3 | 4]
  if (!size || questions.length !== size.total) return null
  const choices = questions.filter(q => q.type === 'mc').length
  const open = questions.filter(q => q.type === 'open').length
  return choices === size.choices && choices + open === size.total ? { total: size.total, choices, open } : null
}

export const hasOpenQuestion = (questions: Pick<Question, 'type'>[]) => questions.some(q => q.type === 'open')

/** Defter HTML'i yalnız sürümü doğru ilk soruda bulunur (0042 valid_questions). */
export function workbookHtml(a: TAssignment): string | null {
  const first = a.questions[0]
  if (!workbookShape(a.grade, a.questions) || first?.defterSurum !== WORKBOOK_VERSION || typeof first.defterHtml !== 'string' || !first.defterHtml) return null
  return first.defterHtml
}

const LETTER = /[0-9A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]/
const trimmed = (text: string) => text.replace(/^\s+|\s+$/g, '')

/** submit_workbook ile aynı kontrol: her soru tam bir kez, şık 0-tabanlı tam sayı, açık uç 1-1200 harfli metin. */
export function workbookAnswers(a: TAssignment, answers: Record<string, string | number>): Record<string, string | number> {
  const invalid = new Error('CEVAP_GECERSIZ')
  if (!answers || typeof answers !== 'object' || Array.isArray(answers) || Object.keys(answers).length !== a.questions.length) throw invalid
  const clean: Record<string, string | number> = {}
  for (const q of a.questions) {
    if (!Object.hasOwn(answers, q.id)) throw invalid
    const given = answers[q.id]
    if (q.type === 'mc') {
      if (typeof given !== 'number' || !Number.isInteger(given) || given < 0 || given >= q.options.length) throw invalid
      clean[q.id] = given
    } else {
      if (typeof given !== 'string' || !LETTER.test(given)) throw invalid
      const text = trimmed(given)
      if (text.length < 1 || text.length > 1200) throw invalid
      clean[q.id] = text
    }
  }
  return clean
}

/** Yalnız şıklılar puanlanır ve sonuçta görünür; açık uçlar yanlış sayılmaz. total tüm sorulardır (sunucuyla aynı). */
export function gradeWorkbook(a: TAssignment, answers: Record<string, string | number>): SubmitResult {
  const items = a.questions.filter(q => q.type === 'mc').map((q) => {
    const raw = answers[q.id]
    const given = typeof raw === 'number' ? raw : null
    return { id: q.id, given, answer: q.answer!, ok: given === q.answer, explanation: q.explanation || undefined }
  })
  const correct = items.filter((i) => i.ok).length
  return { correct, total: a.questions.length, stars_earned: 10 + correct, items }
}

export function validateTaskMedia(kind: Task['kind'], media: string) {
  const invalid = new Error('MEDYA_GECERSIZ')
  if (media.length > 1398359) throw invalid
  const pattern = kind === 'photo' ? /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/
    : /^data:audio\/(?:webm|ogg|mp4|wav|mpeg|aac)(?:;codecs=[A-Za-z0-9.,_-]+)?;base64,([A-Za-z0-9+/]+={0,2})$/
  const encoded = pattern.exec(media)?.[1]
  if (!encoded || encoded.length % 4) throw invalid
  let bytes: string
  try { bytes = atob(encoded) } catch { throw invalid }
  if (!bytes.length || bytes.length > 1048576 ||
      (kind === 'photo' && (!bytes.startsWith('\xff\xd8') || !bytes.endsWith('\xff\xd9')))) throw invalid
}

const CONFLICT_SLOTS = new Set<Slot>(['clothes', 'pose', 'held'])

export function equippedTogether(
  me: { animal: string; equipped: Equipped }, slot: Slot, itemId: string,
  clear: Slot[], expected: Equipped, canEquip: boolean,
): Equipped {
  if (!CONFLICT_SLOTS.has(slot)) throw new Error('YUVA_GECERSIZ')
  if (expected === null || typeof expected !== 'object' || Array.isArray(expected) ||
    Object.keys(expected).length !== Object.keys(me.equipped).length ||
    Object.entries(expected).some(([part, id]) => !Object.hasOwn(me.equipped, part) || me.equipped[part as Slot] !== id)) {
    throw new Error('GORUNUM_DEGISTI')
  }
  if (!canEquip) throw new Error('ESYA_TAKILAMAZ')
  const conflicts = equipConflicts(me.animal, me.equipped, slot, itemId)
  if (!Array.isArray(clear) || clear.length === 0 || clear.length !== conflicts.length ||
    new Set(clear).size !== clear.length ||
    clear.some(part => !CONFLICT_SLOTS.has(part) || part === slot || !conflicts.includes(part))) {
    throw new Error('BIRLIKTE_GECERSIZ')
  }
  const equipped = { ...me.equipped, [slot]: itemId }
  for (const part of clear) delete equipped[part]
  return equipped
}
