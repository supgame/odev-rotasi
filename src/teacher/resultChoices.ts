import type { TAssignment, TeacherTask } from '../data/types'

type Choice = { key: string; label: string; due: number; assignment?: TAssignment; tasks?: TeacherTask[] }

export function resultChoices(list: TAssignment[], tasks: TeacherTask[]): Choice[] {
  const groups = new Map<number, TeacherTask[]>()
  for (const task of tasks) {
    const due = Date.parse(task.closes_at)
    if (!Number.isFinite(due)) continue
    groups.set(due, [...(groups.get(due) ?? []), task])
  }
  const choices: Choice[] = list.map(assignment => ({
    key: 'common:' + assignment.id, assignment,
    label: assignment.grade + '. sınıf · ' + assignment.title,
    due: Date.parse(assignment.closes_at) || 0,
  }))
  for (const [due, group] of groups) {
    const date = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(due)
    const count = new Set(group.flatMap(t => t.recipients.map(r => r.student_id))).size
    choices.push({ key: 'individual:' + due, label: `${date} · Bireysel ödevler · ${count} öğrenci`, due, tasks: group })
  }
  return choices.sort((a, b) => b.due - a.due || a.key.localeCompare(b.key))
}
