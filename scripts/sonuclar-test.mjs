import assert from 'node:assert/strict'
import test from 'node:test'
import { buildResult, classifyProgressError, countRows, filterRows, rosterLine, judge, makeLatest, matchPairs, positionOf, shownLabel, shownOrder, startMode, summaryText, timeText } from '../src/teacher/resultsProgress.ts'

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

// ---------- Tek soru incelemesi ----------
test('öğrenci ve anahtar indexi judge’dan tipli gelir, etiketten çıkarılmaz', () => {
  const tricky = { id: 't', type: 'mc', text: 'Etiket tuzağı', options: ['B) 5', 'A) 7'], answer: 1 }
  const r = judge(tricky, 0)
  assert.equal(r.givenIndex, 0)
  assert.equal(r.correctIndex, 1)
  assert.equal(r.verdict, 'yanlis')
  assert.equal(judge(tricky, '1').givenIndex, 1)
  assert.equal(judge(qs[3], 1).givenIndex, 1)
  assert.equal(judge(qs[3], 1).correctIndex, null)
})

test('boş, yarım, açık ve bozuk yanıtta öğrenci indexi yok', () => {
  for (const raw of [undefined, null, '', { partial: 'ya' }]) {
    const r = judge(qs[0], raw)
    assert.equal(r.givenIndex, null)
    assert.equal(r.broken, false)
  }
  assert.equal(judge(qs[2], 'yazı').givenIndex, null)
  const bad = judge(qs[0], { x: 1 })
  assert.equal(bad.verdict, 'bos')
  assert.equal(bad.broken, true)
  const out = judge(qs[0], 9)
  assert.equal(out.broken, true)
  assert.equal(out.givenIndex, null)
  assert.equal(judge(qs[0], -1).broken, true)
  assert.equal(judge(qs[0], 1.5).broken, true)
  assert.equal(judge(qs[2], 42).broken, true)
})

test('ilk açılış: yanlış varsa yalnız yanlışlar, yoksa tümü', () => {
  assert.equal(startMode(buildResult(qs, 's', sub({ q1: 1, q2: 1 }), undefined).rows), 'wrong')
  assert.equal(startMode(buildResult(qs, 's', sub({ q1: 0, q2: 1, q3: 'a' }), undefined).rows), 'all')
  assert.equal(startMode([]), 'all')
})

test('taslakta yanlış da süzgece girer', () => {
  const r = buildResult(qs, 's', undefined, prog({ q2: 0 }))
  assert.equal(r.status, 'devam')
  assert.deepEqual(filterRows(r.rows, 'wrong').map((x) => x.id), ['q2'])
})

test('konum: aynı soru korunur, düşerse en yakına geçer', () => {
  const rows = ['a', 'b', 'c'].map((id) => ({ id }))
  assert.equal(positionOf(rows, 'b', 0), 1)
  assert.equal(positionOf(rows, 'yok', 5), 2)
  assert.equal(positionOf(rows, 'yok', 1), 1)
  assert.equal(positionOf(rows, '', 0), 0)
  assert.equal(positionOf([], 'a', 0), -1)
})

test('motion sırası öğrencinin gördüğü harfi verir', () => {
  const options = ['08.00', '08.30', '12.00']
  const order = shownOrder(3, [1, 0, 2]) // öğrenci önce 08.30'u gördü
  assert.deepEqual(order, [1, 0, 2])
  assert.equal(shownLabel(options, 0, order), 'B) 08.00')
  assert.equal(shownLabel(options, 1, order), 'A) 08.30')
  assert.equal(shownLabel(options, null, order), '')
  assert.equal(shownLabel(['Doğru', 'Yanlış'], 1, shownOrder(2), false), 'Yanlış')
})

test('bozuk motion sırası özgün sıraya düşer', () => {
  assert.deepEqual(shownOrder(3, [0, 0, 2]), [0, 1, 2])
  assert.deepEqual(shownOrder(3, [0, 1]), [0, 1, 2])
  assert.deepEqual(shownOrder(2, undefined), [0, 1])
})

test('eşleştirme: öğrencinin bağı ve doğru eşleri ayrı okunur', () => {
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2]]
  const p = matchPairs(['a', 'b', 'c'], ['x', 'y', 'z'], perms, 1, 0)
  assert.deepEqual(p.map((x) => x.ok), [true, false, false])
  assert.deepEqual(p.map((x) => x.given), ['x', 'z', 'y'])
  assert.deepEqual(p.map((x) => x.correct), ['x', 'y', 'z'])
  const blank = matchPairs(['a', 'b', 'c'], ['x', 'y', 'z'], perms, null, 2)
  assert.deepEqual(blank.map((x) => [x.given, x.ok, x.correct]), [[null, null, 'y'], [null, null, 'x'], [null, null, 'z']])
  assert.deepEqual(matchPairs(['a'], ['x'], perms, 9, null), [{ left: 'a', given: null, correct: null, ok: null }])
})

test('öğretmen kabulü yalnız eşleşen teslimde yanlışı kaldırır, şık ve anahtar korunur', () => {
  const item = { id: 'q2', given: 0, answer: 1, ok: true, teacherAccepted: true, explanation: 'Özel açıklama' }
  const evaluate = record => buildResult(qs.slice(0, 2), 's', sub({ q1: 1, q2: 0 }, { total: 2, result_items: [record] }))
  const r = evaluate(item)
  assert.equal(r.wrong, 1)
  assert.equal(r.rows[1].verdict, 'dogru')
  assert.equal(r.rows[1].givenIndex, 0)
  assert.equal(r.rows[1].correctIndex, 1)
  assert.equal(r.rows[1].feedback, item.explanation)
  assert.deepEqual(filterRows(r.rows, 'wrong').map(row => row.id), ['q1'])
  for (const delta of [{ teacherAccepted: undefined }, { id: 'x' }, { given: 2 }, { answer: 2 }, { ok: false }]) {
    assert.equal(evaluate({ ...item, ...delta }).wrong, 2)
  }
})
