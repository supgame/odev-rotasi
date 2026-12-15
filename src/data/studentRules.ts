import { equipConflicts } from '../student/shopTrial'
import type { Equipped, Slot, StudentHome, SubmitResult, TAssignment, Task } from './types'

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
