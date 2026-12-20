import type { TeacherTask, TStudent } from '../data/types'

export type Item = { task: TeacherTask; recipient: TeacherTask['recipients'][number] }
type Completion = 'complete' | 'partial' | 'waiting'
export type Filter = 'all' | Completion

export interface PupilResult {
  id: string
  student: TStudent | undefined
  name: string
  items: Item[]
  delivered: number
  completion: Completion
}

function stepNumber(title: string) {
  const match = title.toLocaleLowerCase('tr-TR').match(/^\s*(?:adım\s+)?(\d+)(?:\D|$)/u)
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER
}

export function buildIndividualResults(tasks: TeacherTask[], students: TStudent[], now: number) {
  const roster = new Map(students.map(student => [student.id, student]))
  const grouped = new Map<string, PupilResult>()
  const ordered = [...tasks].sort((a, b) =>
    stepNumber(a.title) - stepNumber(b.title)
    || a.title.localeCompare(b.title, 'tr-TR', { numeric: true })
    || a.id.localeCompare(b.id))
  const media = { audio: { received: 0, expected: 0 }, photo: { received: 0, expected: 0 } }
  let assigned = 0
  let delivered = 0

  for (const task of ordered) {
    for (const recipient of task.recipients) {
      let row = grouped.get(recipient.student_id)
      if (!row) {
        const student = roster.get(recipient.student_id)
        row = { id: recipient.student_id, student, name: student?.display_name ?? 'Öğrenci', items: [], delivered: 0, completion: 'waiting' }
        grouped.set(row.id, row)
      }
      row.items.push({ task, recipient })
      assigned++
      media[task.kind].expected++
      if (recipient.submitted_at) {
        delivered++
        row.delivered++
        media[task.kind].received++
      }
    }
  }

  const counts: Record<Filter, number> = { all: grouped.size, complete: 0, partial: 0, waiting: 0 }
  const rows = [...grouped.values()].sort((a, b) =>
    (a.student?.grade ?? 99) - (b.student?.grade ?? 99)
    || a.name.localeCompare(b.name, 'tr-TR')
    || a.id.localeCompare(b.id))
  for (const row of rows) {
    row.completion = row.delivered === row.items.length ? 'complete' : row.delivered > 0 ? 'partial' : 'waiting'
    counts[row.completion]++
  }
  const closed = tasks.length > 0 && Date.parse(tasks[0].closes_at) <= now
  return { rows, counts, assigned, delivered, media, closed }
}
