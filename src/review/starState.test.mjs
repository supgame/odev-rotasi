import assert from 'node:assert/strict'
import { test } from 'node:test'
import rounds from './starRounds.json' with { type: 'json' }
import { initialStarState, starReducer, starRound, starScore } from './starState.ts'

const prepared = [
  { type: 'warm-start' },
  { type: 'hit', phase: 'warm-catch', round: 0 },
  { type: 'start' },
]

const eventsForTurn = (round, choice, demo) => [
  { type: 'hit', phase: 'catch', round },
  { type: 'pick', round, choice, demo },
  ...(round === 5 ? [] : [{ type: 'next', round }]),
]

function apply(questions, events, start = initialStarState) {
  return events.reduce((state, event) => starReducer(questions, state, event), start)
}

for (const grade of [3, 4]) {
  const questions = rounds[grade]

  test(`Sınıf ${grade}: yakalama olmadan oyun başlamaz, ısınmada puan yazılmaz`, () => {
    const waiting = apply(questions, [{ type: 'start' }, { type: 'hit', phase: 'warm-catch', round: 0 }])
    assert.equal(waiting, initialStarState)
    const warmed = apply(questions, [...prepared.slice(0, 2), { type: 'hit', phase: 'warm-catch', round: 0 }])
    assert.equal(warmed.phase, 'warm-hit')
    assert.deepEqual(warmed.picks, [])
    assert.equal(starScore(warmed.picks, questions), 0)
    assert.equal(apply(questions, [{ type: 'warm-start' }], warmed).phase, 'warm-catch')
    assert.equal(apply(questions, [{ type: 'start' }], warmed).phase, 'catch')
  })

  test(`Sınıf ${grade}: altı farklı turdan sonra deneme yerel sıralamaya, oturum kayda geçer`, () => {
    assert.equal(questions.length, 6)
    assert.deepEqual(new Set(questions.map(({ options }) => options.length)), new Set([3, 4]))
    const picks = questions.map((q, index) => index % 2 ? q.answer : (q.answer + 1) % q.options.length)
    for (const demo of [false, true]) {
      const state = apply(questions, [...prepared, ...picks.flatMap((pick, round) => eventsForTurn(round, pick, demo))])
      assert.equal(state.phase, demo ? 'done' : 'saving')
      assert.deepEqual(state.picks, picks)
      assert.equal(starScore(state.picks, questions), 3)
      assert.deepEqual(apply(questions, [{ type: 'replay' }], state), demo ? initialStarState : state)
    }
  })
}

test('Altıncı seçim ek düğmeye gerek kalmadan hemen kayda geçer, tekrar işaretleme etkisizdir', () => {
  const qs = rounds[4]
  const five = qs.slice(0, 5).flatMap((q, i) => eventsForTurn(i, q.answer, false))
  const question = apply(qs, [...prepared, ...five, { type: 'hit', phase: 'catch', round: 5 }])
  const final = { type: 'pick', round: 5, choice: 3, demo: false }
  const saving = apply(qs, [final], question)
  assert.equal(saving.phase, 'saving')
  assert.equal(saving.picks.length, 6)
  assert.equal(apply(qs, [{ ...final, choice: 1 }], saving), saving)
})

test('Eski tur ve çift seçim geçersiz, dördüncü şık yalnız uygun soruda çalışır', () => {
  const questions = rounds[4]
  const first = apply(questions, [...prepared, { type: 'hit', phase: 'catch', round: 0 }])
  assert.equal(apply(questions, [{ type: 'pick', round: 0, choice: 3 }], first), first)
  const feedback = apply(questions, [{ type: 'pick', round: 0, choice: 1 }], first)
  assert.equal(feedback.phase, 'feedback')
  assert.equal(starRound(feedback), 0)
  assert.deepEqual(feedback.picks, [1])
  assert.equal(apply(questions, [{ type: 'pick', round: 0, choice: 2 }], feedback), feedback)
  const third = apply(questions, [
    { type: 'next', round: 0, demo: false },
    { type: 'next', round: 0, demo: false },
    ...eventsForTurn(1, 0, false),
    { type: 'hit', phase: 'catch', round: 2 },
  ], feedback)
  assert.equal(apply(questions, [{ type: 'pick', round: 1, choice: 0 }], third), third)
  assert.deepEqual(apply(questions, [{ type: 'pick', round: 2, choice: 3 }], third).picks, [1, 0, 3])
})

test('Yeniden kayıt aynı seçimleri taşır ve kayıt sürerken yinelenen isteklerin önünü açmaz', () => {
  const questions = rounds[3]
  const picks = questions.map((q) => q.answer)
  const saving = apply(questions, [...prepared, ...picks.flatMap((pick, round) => eventsForTurn(round, pick, false))])
  const failed = apply(questions, [{ type: 'save-failed', error: 'Bağlantı' }], saving)
  assert.equal(failed.phase, 'save-error')
  assert.equal(failed.picks, saving.picks)
  const retry = apply(questions, [{ type: 'retry-save' }], failed)
  assert.equal(retry.phase, 'saving')
  assert.equal(retry.picks, saving.picks)
  assert.equal(apply(questions, [{ type: 'retry-save' }, { type: 'next', round: 5, demo: false }], retry), retry)
  assert.equal(apply(questions, [{ type: 'saved' }], retry).phase, 'done')
})
