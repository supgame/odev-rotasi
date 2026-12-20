import assert from 'node:assert/strict'
import { resultChoices } from '../src/teacher/resultChoices.ts'
import { buildIndividualResults } from '../src/teacher/individualSummary.ts'

const deadline = '2026-12-23T09:00:00+03:00'
const utc = '2026-12-23T06:00:00Z'
const now = Date.parse('2026-12-23T06:30:00Z')
const recipient = (student_id, submitted_at = null, expires_at = null) => ({ student_id, submitted_at, expires_at })
const task = (id, title, kind, recipients, closes_at = deadline) =>
  ({ id, title, kind, recipients, closes_at, instruction: 'Örnek yönerge' })
const tasks = [
  task('t10', 'Adım 10', 'photo', [recipient('a', utc, '2026-12-23T06:10:00Z'), recipient('b')]),
  task('t2', 'Adım 2', 'audio', [recipient('a', utc, '2026-12-24T06:00:00Z'), recipient('c')], utc),
  task('old', 'Adım 1', 'audio', [recipient('b')], '2026-12-22T06:00:00Z'),
]
const common = [
  { id: 'c1', grade: 3, title: 'Ortak', closes_at: '2026-12-23T05:00:00Z', questions: [] },
  { id: 'c2', grade: 4, title: 'Yeni', closes_at: '2026-12-24T06:00:00Z', questions: [] },
]
const choices = resultChoices(common, tasks)
assert.deepEqual(choices.map(c => c.key), [
  'common:c2', 'individual:' + Date.parse(utc), 'common:c1', 'individual:' + Date.parse(tasks[2].closes_at),
])
assert.match(choices[1].label, /Bireysel ödevler/)
assert.match(choices[1].label, /23 Aralık 2026/)
assert.match(choices[1].label, /09[.:]00/)
assert.match(choices[1].label, /3 öğrenci/)
assert.equal(choices[1].tasks.length, 2)
assert.equal(resultChoices([], tasks).length, 2)
assert.equal(resultChoices(common, []).length, 2)
assert.deepEqual(resultChoices([], []), [])

const students = [
  { id: 'a', display_name: 'Deniz', grade: 3 },
  { id: 'b', display_name: 'Deniz', grade: 3 },
  { id: 'c', display_name: 'Ece', grade: 4 },
  { id: 'unassigned', display_name: 'Ali', grade: 3 },
]
const summary = buildIndividualResults(choices[1].tasks, students, now)
assert.equal(summary.closed, true)
assert.equal(summary.assigned, 4)
assert.equal(summary.delivered, 2)
assert.deepEqual(summary.media, { audio: { received: 1, expected: 2 }, photo: { received: 1, expected: 2 } })
assert.deepEqual(summary.counts, { all: 3, complete: 1, partial: 0, waiting: 2 })
assert.deepEqual(summary.rows.map(r => r.id), ['a', 'b', 'c'])
assert.deepEqual(summary.rows[0].items.map(i => i.task.id), ['t2', 't10'])
assert.equal(summary.rows[0].items[0].recipient.expires_at, '2026-12-24T06:00:00Z')
assert.equal(summary.rows[0].items[1].recipient.expires_at, '2026-12-23T06:10:00Z')
assert.equal(summary.rows[1].items[0].recipient.submitted_at, null)
assert.equal(summary.rows.some(r => r.id === 'unassigned'), false)
assert.equal(summary.rows.some(r => 'grade' in r || 'score' in r || 'correct' in r), false)
const partial = buildIndividualResults([tasks[0], tasks[1]], students, Date.parse(utc) - 1)
assert.equal(partial.closed, false)
const changed = structuredClone(tasks.slice(0, 2))
changed[0].recipients[0].submitted_at = null
assert.equal(buildIndividualResults(changed, students, now).counts.partial, 1)
assert.equal(buildIndividualResults([], students, now).rows.length, 0)
console.log('Bireysel sonuç testleri geçti.')
