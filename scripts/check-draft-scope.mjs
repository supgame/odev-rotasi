import assert from 'node:assert/strict'
import { resumeOfflineDraft, localDraftKey, questionDraftScope, syncScopeSuffix } from '../src/student/draftScope.ts'

const oldQuestions = Array.from({ length: 40 }, (_, i) => ({ id: `q${i + 1}` }))
const r2Questions = Array.from({ length: 40 }, (_, i) => ({ id: `r2-q${i + 1}` }))
const assignmentId = 'same-real-assignment'

assert.equal(questionDraftScope(oldQuestions), 'legacy')
assert.equal(questionDraftScope(r2Questions), 'r2')
assert.equal(localDraftKey('student', assignmentId, 'legacy'), 'odev-rotasi:taslak:student:same-real-assignment')
assert.equal(localDraftKey('student', assignmentId, 'r2'), 'odev-rotasi:taslak:student:same-real-assignment:r2')
assert.notEqual(localDraftKey('student', assignmentId, 'legacy'), localDraftKey('student', assignmentId, 'r2'))
assert.equal(syncScopeSuffix('legacy'), '')
assert.equal(syncScopeSuffix('r2'), ':r2')

// r2 silme işlemi kendi anahtarına gider; eski taslak anahtarı aynen kalır.
const store = new Map([[localDraftKey('student', assignmentId, 'legacy'), '{"answers":{"q1":1}}']])
store.set(localDraftKey('student', assignmentId, 'r2'), '{"answers":{"r2-q1":2}}')
store.delete(localDraftKey('student', assignmentId, 'r2'))
assert.equal(store.get(localDraftKey('student', assignmentId, 'legacy')), '{"answers":{"q1":1}}')
assert.equal(store.has(localDraftKey('student', assignmentId, 'r2')), false)

console.log('draft scope isolation checks passed')

const qs = xs => xs.map(q => ({ ...q, options: ['A','B','C'] }))
const old = qs(oldQuestions), revised = qs(r2Questions)
const restore = () => resumeOfflineDraft('student', assignmentId, revised, old, { getItem: k => store.get(k) ?? null })
assert.equal(restore(), old)
store.set(localDraftKey('student', assignmentId, 'r2'), '{"answers":{"r2-q1":0}}')
assert.equal(restore(), revised)
store.clear()
assert.equal(restore(), revised)
store.set(localDraftKey('student', assignmentId, 'legacy'), '{"answers":{"q1":3}}')
assert.equal(restore(), revised)
assert.equal(resumeOfflineDraft('other', assignmentId, revised, old, { getItem: () => { throw Error() } }), revised)
