import type { StudentHome } from '../data/types'
import { demoMode } from '../data/config'
import week from './week.json'

export type WinterItem = {
  id: string
  subject: string
  kind: 'pick' | 'move' | 'fill' | 'match'
  text: string
  data?: string
  slot?: string
  labels?: string[]
  left?: string[]
  choices?: string[][]
  panelText: string
  panelOptions: string[]
}
export type Note = { subject: string; title: string; steps: { figure: string; text: string }[] }
type Round = { id: string; text: string; options: string[]; answer: number; why: string }
export type WinterPack = { grade: 3 | 4; title: string; questions: WinterItem[]; notes: Note[]; game: Round[]; cup: Round[] }
export const winterWeek = week as Record<3 | 4, WinterPack>

export function matchWinter(a: StudentHome['assignment'] | undefined, grade?: number) {
  const pack = winterContent(a, grade)
  if (!a || !pack) return
  const assigned = pack.grade === 3 ? '0de60031-2026-4dec-a003-000000000040' : '0de60031-2026-4dec-a004-000000000050'
  if (a.id !== assigned && (!demoMode || a.title !== pack.title)) return
  return pack
}

// Aynı sorular sonraki bir kupada da kullanılabilir. İçerik eşleşmesi tek
// başına oyun hakkı vermez. Canlıda giriş, kupanın kendi kaydıyla doğrulanır.
export function winterContent(a: StudentHome['assignment'] | undefined, grade?: number) {
  if (!a) return
  const pack = a.questions.length === 40 ? winterWeek[3] : a.questions.length === 50 ? winterWeek[4] : null
  if (!pack || (grade !== undefined && pack.grade !== grade)) return
  if (a.questions.every((q, i) => {
    const item = pack.questions[i]
    return q.id === 'q' + (i + 1) && q.type === 'mc' && q.text === item.panelText
      && q.options.length === item.panelOptions.length && q.options.every((o, k) => o === item.panelOptions[k])
  })) return pack
}

export function completeWinter(a: StudentHome['assignment'], r: StudentHome['my_result']) {
  return !!a && !!r && r.total === a.questions.length && r.items.length === r.total
    && a.questions.every((q,i)=>{
      const answer = r.items[i]
      return answer?.id === q.id && answer.given !== null && Number.isInteger(answer.given)
        && answer.given >= 0 && answer.given < q.options.length
    })
}
