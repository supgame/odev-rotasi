import type { Question, TAssignment, TProgress, TSubmission } from '../data/types'
import { isChoiceCorrect, isOpenQuestion } from '../motion/IntegrationWeek.ts'
import type { StudentResult } from './resultsProgress'

type QuestionVersion = 'current' | 'previous'
export const VERSION_LABEL = { current: 'Güncel sürüm', previous: 'İlk sürüm' } satisfies Record<QuestionVersion, string>

/** Teslim varsa taslak dikkate alınmaz. Soru kimliği, cevap sırasından bağımsız olarak sürümü gösterir. */
export function questionVersion(a: TAssignment, sub?: TSubmission, prog?: TProgress): QuestionVersion | null {
  if (!a.previous_questions?.length) return 'current'
  if (sub?.source === 'kagit') return null
  const answers = sub ? sub.answers : prog?.answers
  const fromIds = (ids: Set<string>) => {
    if (a.questions.some(q => ids.has(q.id))) return 'current'
    if (a.previous_questions?.some(q => ids.has(q.id))) return 'previous'
    return null
  }
  return fromIds(new Set(Object.keys(answers ?? {}))) ?? fromIds(new Set(sub?.result_items?.map(item => item.id)))
}

interface ChoiceStat {
  no: number
  version: QuestionVersion
  question: Question
  correct: number
  total: number
}

/** Aynı sıradaki soruyu, her teslimin kendi metni, şıkları ve anahtarıyla değerlendir. */
export function assignmentChoiceStats(a: TAssignment, online: TSubmission[], results: ReadonlyMap<string, StudentResult>): ChoiceStat[] {
  const stats = new Map<string, ChoiceStat>()
  for (const sub of online) {
    const version = questionVersion(a, sub)
    if (!version) continue
    const questions = version === 'previous' ? a.previous_questions ?? [] : a.questions
    const rows = results.get(sub.student_id)?.rows
    for (const [index, q] of questions.entries()) {
      if (isOpenQuestion(q)) continue
      const no = index + 1
      const key = version + no
      const stat = stats.get(key) ?? { no, version, question: q, correct: 0, total: 0 }
      stat.total++
      if (isChoiceCorrect(q, sub.answers?.[q.id]) || rows?.[index]?.id === q.id && rows[index].teacherAccepted) stat.correct++
      stats.set(key, stat)
    }
  }
  return [...stats.values()].sort((a, b) => a.no - b.no || Number(a.version === 'previous') - Number(b.version === 'previous'))
}
