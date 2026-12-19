import assert from 'node:assert/strict'
import test from 'node:test'
import { buildResult, classifyProgressError, countRows, filterRows, rosterLine, judge, makeLatest, summaryText, timeText } from '../src/teacher/resultsProgress.ts'

// Örnek veri: gerçek öğrenci ya da ödev bilgisi değildir.
const qs = [
  { id: 'q1', type: 'mc', text: 'Soru bir', options: ['a', 'b', 'c'], answer: 0 },
  { id: 'q2', type: 'mc', text: 'Soru iki', options: ['x', 'y'], answer: 1 },
  { id: 'q3', type: 'open', text: 'Anlat', options: [] },
  { id: 'q4', type: 'mc', text: 'Anahtarsız', options: ['m', 'n'] },
]
const sub = (answers, extra = {}) => ({ student_id: 's', correct: 1, total: 3, stars_earned: 2, source: 'online', answers, created_at: '2026-12-18T10:00:00Z', ...extra })
const prog = (answers) => ({ student_id: 's', answers, updated_at: '2026-12-18T10:05:00Z' })

test('0. seçenek geçerli ve doğru olabilir', () => {
  const r = judge(qs[0], 0)
  assert.equal(r.verdict, 'dogru')
  assert.equal(r.givenLabel, 'A) a')
})

test('yanlış seçenek harf + metin ve doğru cevap gösterilir', () => {
  const r = judge(qs[1], 0)
  assert.equal(r.verdict, 'yanlis')
  assert.equal(r.givenLabel, 'A) x')
  assert.equal(r.correctLabel, 'B) y')
})

test('boş, yarım, açık ve anahtarsız yanlış sayılmaz', () => {
  assert.equal(judge(qs[0], undefined).verdict, 'bos')
  assert.equal(judge(qs[0], { partial: 'ya' }).verdict, 'devam')
  assert.equal(judge(qs[2], 'metin').verdict, 'inceleme')
  assert.equal(judge(qs[2], { partial: 'yarım' }).partial, 'yarım')
  assert.equal(judge(qs[3], 1).verdict, 'anahtar-yok')
  assert.equal(judge(qs[0], 9).verdict, 'inceleme')
})

test('taslak: yarım cevap tamamlanmış sayılmaz, yanlışa girmez', () => {
  const r = buildResult(qs, 's', undefined, prog({ q1: 0, q2: 0, q3: { partial: 'x' } }))
  assert.equal(r.status, 'devam')
  assert.equal(r.answered, 2)
  assert.equal(r.correct, 1)
  assert.equal(r.wrong, 1)
  assert.equal(r.draftAt, '2026-12-18T10:05:00Z')
})

test('tüm sorular yanıtlı taslak "göndermedi" olur', () => {
  const r = buildResult(qs, 's', undefined, prog({ q1: 0, q2: 1, q3: 'yazı', q4: 0 }))
  assert.equal(r.status, 'gonderilmedi')
})

test('teslim taslağı ezer', () => {
  const r = buildResult(qs, 's', sub({ q1: 0, q2: 1, q3: 'a', q4: 1 }), prog({ q1: 1 }))
  assert.equal(r.status, 'teslim')
  assert.equal(r.source, 'teslim')
  assert.equal(r.rows[0].verdict, 'dogru')
  assert.equal(r.draftAt, null)
  assert.equal(r.stars, 2)
})

test('eski teslimde yanıt ayrıntısı yoksa sunucu sayıları kullanılır', () => {
  const r = buildResult(qs, 's', sub({}, { correct: 2, total: 3 }), undefined)
  assert.equal(r.noDetail, true)
  assert.equal(r.wrong, 1)
  assert.deepEqual(r.rows, [])
  assert.match(summaryText(r), /Eski kayıt/)
})

test('kâğıtta soru ayrıntısı uydurulmaz', () => {
  const r = buildResult(qs, 's', sub({}, { source: 'kagit', correct: 2 }), prog({ q1: 1 }))
  assert.equal(r.status, 'kagit')
  assert.deepEqual(r.rows, [])
  assert.equal(r.wrong, 0)
})

test('kayıt yok', () => {
  const r = buildResult(qs, 's', undefined, undefined)
  assert.equal(r.status, 'yok')
  assert.equal(r.answered, 0)
})

test('yalnız yanlışlar süzgeci', () => {
  const r = buildResult(qs, 's', sub({ q1: 1, q2: 1 }), undefined)
  assert.deepEqual(filterRows(r.rows, true).map((x) => x.id), ['q1'])
  assert.equal(filterRows(r.rows, false).length, 4)
})

test('sunucu hataları ayrı sınıflanır', () => {
  assert.equal(classifyProgressError(new Error('YETKISIZ')), 'oturum')
  assert.equal(classifyProgressError(new Error('Could not find the function public.t_progress in the schema cache')), 'gecis')
  assert.equal(classifyProgressError(new Error('TypeError: Failed to fetch')), 'ag')
  assert.equal(classifyProgressError(new Error('boom')), 'diger')
})

test('eski yanıt güncel sayılmaz', () => {
  const l = makeLatest()
  const a = l.next()
  const b = l.next()
  assert.equal(l.isCurrent(a), false)
  assert.equal(l.isCurrent(b), true)
})

test('zaman metni', () => {
  const now = Date.parse('2026-12-18T10:10:00Z')
  assert.equal(timeText('2026-12-18T10:05:00Z', now), '5 dk önce')
  assert.equal(timeText(null, now), '')
  assert.equal(timeText('bozuk', now), '')
})

test('süzgeç kipleri ve sayıları', () => {
  const r = buildResult(qs, 's', sub({ q1: 1, q2: 1, q3: 'yazı' }), undefined)
  const c = countRows(r.rows)
  assert.deepEqual(c, { all: 4, answered: 3, wrong: 1, open: 1, empty: 1 })
  assert.deepEqual(filterRows(r.rows, 'open').map((x) => x.id), ['q3'])
  assert.deepEqual(filterRows(r.rows, 'empty').map((x) => x.id), ['q4'])
})

test('özet: seçenekli doğru yanlış ile açık yanıt ayrı sayılır', () => {
  const r = buildResult(qs, 's', sub({ q1: 0, q2: 0, q3: 'yazı', q4: 1 }), undefined)
  assert.equal(summaryText(r), '4 / 4 soru yanıtlı · seçenekli sorularda 1 doğru, 1 yanlış · 1 açık yanıt elle incelenecek.')
  assert.equal(rosterLine(r), '4/4 yanıtlı · 1 doğru · 1 yanlış · 1 yazılı yanıt')
  assert.doesNotMatch(summaryText(r), /;/)
})

test('açık yanıt süzgeci yalnızca tamamlanmış yazılı yanıtları gösterir', () => {
  for (const q3 of [undefined, { partial: 'Birler sütunu 3' }]) {
    const r = buildResult(qs, 's', undefined, { student_id: 's', answers: { q3 } })
    assert.equal(countRows(r.rows).open, r.openGiven)
    assert.equal(filterRows(r.rows, 'open').length, 0)
  }
})
