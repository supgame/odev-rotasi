import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

let vite, MangalaPractice, initialPracticeState, practiceReducer, practiceRounds, tryPracticeMove, practiceFeedback, mangalaMove
before(async () => {
  vite = await createServer({ appType: 'custom', envFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null } })
  const practice = await vite.ssrLoadModule('/src/student/mangalaPracticeRounds.ts')
  ;({ initialPracticeState, practiceReducer, practiceRounds, tryPracticeMove, practiceFeedback } = practice)
  ;({ mangalaMove } = await vite.ssrLoadModule('/src/data/demoSocial.ts'))
  ;({ MangalaPractice } = await vite.ssrLoadModule('/src/student/MangalaPractice.tsx'))
})
after(() => vite?.close())

const total = board => board.reduce((sum, count) => sum + count, 0)
const choose = (state, pit) => practiceReducer(state, { type: 'choose', pit })
const advance = state => practiceReducer(state, { type: 'continue' })

test('her tahta 48 taş içerir ve kurallara göre tam bir doğru kuyusu vardır', () => {
  const answers = [0, 2, 5, 0]
  const landings = [3, 6, 7, 2]
  const captureTypes = [null, null, 'even', 'empty']
  const treasureIncreases = [0, 1, 5, 5]
  assert.equal(practiceRounds.length, answers.length)
  practiceRounds.forEach((round, index) => {
    assert.equal(round.board.length, 14)
    assert.equal(total(round.board), 48)
    const valid = round.board.slice(0, 6).flatMap((count, pit) => count > 0 ? [pit] : [])
    const correct = []
    const original = [...round.board]
    for (const pit of valid) {
      const attempt = tryPracticeMove(round, pit)
      const official = mangalaMove(original, true, pit)
      assert.deepEqual(attempt.board, official.board)
      assert.equal(attempt.finished, false)
      assert.equal(total(attempt.board), 48)
      assert.deepEqual(round.board, original)
      assert.ok(practiceFeedback(round, attempt).length > 30)
      if (attempt.correct) {
        correct.push(pit)
        if (index === 2) assert.match(practiceFeedback(round, attempt), /3 \+ 1 = 4.*4 çift.*1 taşla birlikte 5 taş/)
        if (index === 3) assert.match(practiceFeedback(round, attempt), /1 \+ 4 = 5/)
        assert.equal(attempt.lastPit, landings[index])
        assert.equal(attempt.capture, captureTypes[index])
        assert.equal(attempt.board[6] - original[6], treasureIncreases[index])
      }
    }
    assert.deepEqual(correct, [answers[index]])
  })
})

test('puan yalnız üç görevin ilk hamlesinde artar, yanlış hamle görevi başa döndürür', () => {
  let state = initialPracticeState
  assert.equal(advance(state), state)
  assert.equal(choose(state, 1), state)
  assert.equal(choose(state, 7), state)
  state = choose(state, 0)
  assert.equal(state.attempt.correct, true)
  assert.equal(state.score, 0)
  assert.equal(choose(state, 0), state)
  state = advance(state)
  assert.equal(state.round, 1)
  assert.equal(state.tries, 0)
  assert.equal(choose(state, 1), state)

  const failed = choose(state, 0)
  assert.equal(failed.attempt.correct, false)
  assert.match(practiceFeedback(practiceRounds[1], failed.attempt), /boş kuyuna/)
  state = advance(failed)
  assert.equal(state.round, 1)
  assert.equal(state.attempt, null)
  assert.equal(state.tries, 1)
  state = advance(choose(state, 2))
  assert.equal(state.round, 2)
  assert.equal(state.score, 0)
  state = advance(choose(state, 5))
  assert.equal(state.round, 3)
  assert.equal(state.score, 1)
  state = advance(choose(state, 0))
  assert.equal(state.round, 4)
  assert.equal(state.score, 2)
  assert.equal(choose(state, 0), state)
  assert.equal(advance(state), state)
  assert.deepEqual(practiceReducer(state, { type: 'restart' }), initialPracticeState)
})

test('ilk ekranda puansız deneme, kapatma ve yalnız ilk alt kuyu erişilebilir', () => {
  const html = renderToStaticMarkup(createElement(MangalaPractice, { onClose() {} }))
  assert.match(html, /<dialog[^>]*aria-labelledby=/)
  assert.match(html, /Puansız deneme/)
  assert.match(html, /aria-label="Antrenmanı kapat"/)
  const pits = html.match(/<button[^>]+class="mangala-well mangala-own"[^>]*>/g)
  assert.equal(pits.length, 6)
  assert.match(pits[0], /aria-label="1\. kuyun, 4 taş"/)
  assert.doesNotMatch(pits[0], /disabled/)
  assert.ok(pits.slice(1).every(pit => /disabled/.test(pit)))
})

test('taş kazanmak tek başına hedefe ulaşmak değildir', () => {
  for (const pit of [0, 2]) {
    const round = practiceRounds[2]
    const move = tryPracticeMove(round, pit)
    assert.equal(move.capture, 'empty')
    assert.match(practiceFeedback(round, move), /Son taş üst sıraya ulaşmadı/)
  }
  assert.match(practiceFeedback(practiceRounds[1], tryPracticeMove(practiceRounds[1], 0)), /doğrudan hazinene/)
})
