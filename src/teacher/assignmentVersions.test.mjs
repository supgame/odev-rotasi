import assert from 'node:assert/strict'
import test from 'node:test'
import { makeSupabaseApi } from '../data/supabaseApi.ts'
import { assignmentChoiceStats, questionVersion } from './assignmentVersions.ts'
import { buildResult } from './resultsProgress.ts'

const current = [
  { id: 'r2-q1', type: 'mc', text: 'Yeni soru', options: ['yeni A', 'yeni B'], answer: 1 },
  { id: 'r2-q2', type: 'mc', text: 'İkinci yeni soru', options: ['A', 'B'], answer: 0 },
]
const previous = [
  { id: 'q1', type: 'mc', text: 'İlk soru', options: ['ilk A', 'ilk B'], answer: 0 },
  { id: 'q2', type: 'mc', text: 'İkinci ilk soru', options: ['A', 'B'], answer: 1 },
]
const assignment = { id: 'odev', grade: 3, title: 'Örnek', opens_at: '2026-12-27T10:00:00Z',
  closes_at: '2026-12-28T10:00:00Z', questions: current, previous_questions: previous }
const submission = (id, answers, extra) => ({
  student_id: id, answers, source: 'online', correct: 1, total: 2, stars_earned: 0,
  created_at: '2026-12-27T10:03:00Z', ...extra,
})
const draft = answers => ({ student_id: 's', answers, updated_at: '2026-12-27T10:01:00Z' })

test('Yanıt kimlikleri doğru sürümü seçer ve teslim taslağın önüne geçer', () => {
  const saved = submission('s', { q1: 1, q2: 1 })
  const updatedDraft = draft({ 'r2-q1': 1 })
  assert.equal(questionVersion(assignment, saved, updatedDraft), 'previous')
  assert.equal(questionVersion(assignment, undefined, updatedDraft), 'current')
  assert.equal(questionVersion(assignment, undefined, draft({ q1: 0 })), 'previous')
  assert.equal(questionVersion(assignment, submission('s', {}, { result_items: [{ id: 'q1' }] })), 'previous')
  assert.equal(questionVersion(assignment, submission('s', {}, { source: 'kagit' }), updatedDraft), null)
  assert.equal(questionVersion(assignment, undefined, draft({ other: 0 })), null)
  assert.equal(questionVersion({ ...assignment, previous_questions: null }, saved), 'current')
})

test('Eski teslimde ve yeni taslakta soru, şık ve karar doğru sürümden gelir', () => {
  const saved = submission('s', { q1: 1, q2: 1 }, {
    result_items: [{ id: 'q1', given: 1, answer: 0, ok: true, teacherAccepted: true, explanation: 'Önceki açıklama' }],
  })
  const newDraft = draft({ 'r2-q1': 1 })
  const rowFor = (sub, prog) => {
    const questions = questionVersion(assignment, sub, prog) === 'previous' ? previous : current
    return buildResult(questions, 's', sub, prog).rows[0]
  }
  const oldRow = rowFor(saved, newDraft)
  assert.equal(oldRow.text, 'İlk soru')
  assert.equal(oldRow.correctLabel, 'A) ilk A')
  assert.equal(oldRow.givenLabel, 'B) ilk B')
  assert.equal(oldRow.verdict, 'dogru')
  assert.equal(oldRow.feedback, 'Önceki açıklama')
  const newRow = rowFor(undefined, newDraft)
  assert.equal(newRow.text, 'Yeni soru')
  assert.equal(newRow.givenLabel, 'B) yeni B')
  assert.equal(newRow.verdict, 'dogru')
})

test('Sınıf oranı sürümlerin aynı soru sırasındaki gerçek anahtarlarını ve öğretmen kabulünü kullanır', () => {
  const old = submission('eski', { q1: 1, q2: 1 }, {
    result_items: [{ id: 'q1', given: 1, answer: 0, ok: true, teacherAccepted: true }],
  })
  const fresh = submission('yeni', { 'r2-q1': 1, 'r2-q2': 1 })
  const unknown = submission('bilinmeyen', {})
  const results = new Map([['eski', buildResult(previous, 'eski', old)]])
  const stats = assignmentChoiceStats(assignment, [old, fresh, unknown], results)
  assert.deepEqual(stats, [
    { no: 1, version: 'current', question: current[0], correct: 1, total: 1 },
    { no: 1, version: 'previous', question: previous[0], correct: 1, total: 1 },
    { no: 2, version: 'current', question: current[1], correct: 0, total: 1 },
    { no: 2, version: 'previous', question: previous[1], correct: 1, total: 1 },
  ])
  assert.ok(assignmentChoiceStats(assignment, [old], results).every(s => s.version === 'previous'))
  assert.equal(assignmentChoiceStats({ ...assignment, previous_questions: null }, [fresh, unknown], results)[0].total, 2)
})

test('Öğretmen okuması yalnız eksik kolon kodlarında yeniden dener ve yazma geçmiş alanını göndermez', async t => {
  const { previous_questions: snapshot, ...unversioned } = assignment
  const calls = []
  let errorCode
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const req = new Request(input, init)
    const url = new URL(req.url)
    assert.equal(url.origin, 'https://test.invalid')
    if (url.pathname === '/rest/v1/classes') {
      assert.equal(url.searchParams.get('code'), 'eq.TEST')
      return Response.json({ id: 'sinif' })
    }
    assert.equal(url.pathname, '/rest/v1/assignments')
    if (req.method !== 'GET') {
      calls.push(await req.json())
      return new Response(null, { status: 204 })
    }
    assert.equal(url.searchParams.get('class_id'), 'eq.sinif')
    assert.equal(url.searchParams.get('order'), 'opens_at.desc')
    const withHistory = url.searchParams.get('select').includes('previous_questions')
    calls.push(withHistory)
    if (withHistory && errorCode) return Response.json({ code: errorCode, message: 'Örnek hata' }, { status: 400 })
    return Response.json([withHistory ? assignment : unversioned])
  })
  const api = makeSupabaseApi('https://test.invalid', 'test-key', 'TEST')
  assert.deepEqual(await api.tAssignments(), [assignment])
  for (const code of ['42703', 'PGRST204']) {
    errorCode = code
    assert.deepEqual(await api.tAssignments(), [unversioned])
  }
  errorCode = '42501'
  await assert.rejects(api.tAssignments(), { message: 'Örnek hata' })
  // Bir JavaScript çağıranı okuma nesnesini verse bile yalnız yazılabilir alanlar aktarılır.
  await api.tSaveAssignment({ ...unversioned, previous_questions: snapshot })
  await api.tSaveAssignment({ ...unversioned, id: undefined, previous_questions: snapshot })
  const { id: _id, ...insert } = unversioned
  assert.deepEqual(calls, [true, true, false, true, false, true,
    { ...unversioned, class_id: 'sinif' }, { ...insert, class_id: 'sinif' }])
})
