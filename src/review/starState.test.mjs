import assert from 'node:assert/strict'
import { test } from 'node:test'
import bank from './starRounds.json' with { type: 'json' }
import { drawIceDeck, initialStarState, starReducer, starScore } from './starState.ts'

const start = { type: 'start' }
const goal = (round, choice, demo = false) => ({ type: 'goal', round, choice, demo })
function apply(questions, events, from = initialStarState) {
  return events.reduce((state, event) => starReducer(questions, state, event), from)
}

function pseudo(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

for (const grade of [3, 4]) {
  const { rounds: questions } = drawIceDeck(grade, undefined, pseudo(grade))
  test('Sınıf ' + grade + ' · Isınmada puan ve mükerrer başlangıç yok', () => {
    const waiting = apply(questions, [goal(-1, 2), goal(0, 0), { type: 'replay' }])
    assert.equal(waiting, initialStarState)
    assert.equal(starScore(waiting.picks, questions), 0)
    const playing = apply(questions, [start], waiting)
    assert.equal(playing.phase, 'playing')
    assert.equal(apply(questions, [start, goal(-1, 2)], playing), playing)
    assert.deepEqual(playing.picks, [])
  })

  test('Sınıf ' + grade + ' · Altı tur, ekrandaki konumdan özgün seçime dönüş ve tekrar', () => {
    assert.equal(questions.length, 6)
    for (const demo of [false, true]) {
      for (let hits = 0; hits <= 6; hits++) {
        const choices = questions.map((q, i) => i < hits ? q.answer : (q.answer + 1) % q.options.length)
        const saved = apply(questions, [start, ...choices.map((choice, i) => goal(i, choice, demo))])
        assert.equal(saved.phase, demo ? 'done' : 'saving')
        assert.deepEqual(saved.picks, questions.map((q, i) => q.original[choices[i]]))
        assert.equal(saved.picks.filter((pick, i) => bank[grade][i].answer === pick).length, hits)
        assert.equal(starScore(saved.picks, questions), hits)
        assert.equal(apply(questions, [goal(5, 1), goal(6, 0)], saved), saved)
        assert.equal(apply(questions, [{ type: 'replay' }], saved), demo ? initialStarState : saved)
      }
    }
  })

  test('Sınıf ' + grade + ' · Sekiz maçta her turda farklı örnek ve karışan kaleler', () => {
    for (let seed = 0; seed < 150; seed++) {
      const rng = pseudo(seed)
      let rest
      const seen = bank[grade].map(() => new Set())
      for (let match = 0; match < 8; match++) {
        const draw = drawIceDeck(grade, rest, rng)
        rest = draw.rest
        for (const [i, q] of draw.rounds.entries()) {
          const group = bank[grade][i]
          const signature = ({ text, weather }) => JSON.stringify([text, weather])
          const variant = [group, ...group.variants].find(v => signature(q) === signature(v))
          assert.ok(variant)
          assert.equal(seen[i].has(signature(q)), false)
          seen[i].add(signature(q))
          assert.equal(q.why, variant.why)
          assert.deepEqual(q.original.toSorted(), variant.options.map((_, n) => n))
          assert.deepEqual(q.options, q.original.map(n => variant.options[n]))
          assert.equal(q.original[q.answer], group.answer)
          if (i >= 2) assert.ok(q.answer !== draw.rounds[i - 1].answer || q.answer !== draw.rounds[i - 2].answer)
        }
      }
      assert.ok(rest.draw.every(s => s.length === 0))
      assert.equal(drawIceDeck(grade, rest, rng).rest.draw[0].length, 7)
    }
  })
}

test('Eski, eksik, geçersiz ve çift atışlar yok sayılır, dördüncü kale yalnız varsa geçerli', () => {
  const { rounds } = drawIceDeck(4)
  const playing = apply(rounds, [start])
  for (const candidate of [-1, 3, null, '0', .5, NaN]) {
    assert.equal(apply(rounds, [goal(0, candidate)], playing), playing)
  }
  const second = apply(rounds, [goal(0, 1)], playing)
  assert.equal(apply(rounds, [goal(0, 2), goal(2, 1), start], second), second)
  assert.deepEqual(apply(rounds, [goal(1, 3)], second).picks, [rounds[0].original[1], rounds[1].original[3]])
})

test('Son gol hemen kayda girer, hata halinde aynı altı seçim yalnız yeniden istenirse gönderilir', () => {
  const { rounds } = drawIceDeck(3)
  const saving = apply(rounds, [start, ...rounds.map((q, i) => goal(i, q.answer))])
  assert.equal(saving.phase, 'saving')
  assert.equal(apply(rounds, [goal(5, 1), { type: 'retry-save' }], saving), saving)
  const failed = apply(rounds, [{ type: 'save-failed', error: 'Bağlantı' }], saving)
  assert.equal(failed.phase, 'save-error')
  assert.equal(failed.picks, saving.picks)
  const retry = apply(rounds, [{ type: 'retry-save' }], failed)
  assert.equal(retry.phase, 'saving')
  assert.equal(retry.picks, saving.picks)
  assert.equal(apply(rounds, [{ type: 'retry-save' }, goal(5, 1, true)], retry), retry)
  const saved = apply(rounds, [{ type: 'saved' }], retry)
  assert.equal(saved.phase, 'done')
  assert.equal(apply(rounds, [{ type: 'replay' }], saved), initialStarState)
})

test('Kaynak anahtarı aynı kalsa da her örnek her kalede çıkabilir ve sabit hedefle tam puan alınamaz', () => {
  for (const grade of [3, 4]) {
    const positions = new Map()
    const rng = pseudo(26122026 + grade)
    for (let game = 0; game < 640; game++) {
      const { rounds } = drawIceDeck(grade, undefined, rng)
      for (const q of rounds) {
        const identity = JSON.stringify([q.text, q.weather])
        if (!positions.has(identity)) positions.set(identity, new Set())
        positions.get(identity).add(q.answer)
      }
      for (let lane = 0; lane < 3; lane++) {
        assert.ok(starScore(rounds.map(q => q.original[lane]), rounds) <= 4)
      }
    }
    assert.equal(positions.size, 48)
    for (const group of bank[grade]) for (const q of [group, ...group.variants]) {
      const identity = JSON.stringify([q.text, q.weather])
      assert.equal(positions.get(identity).size, q.options.length)
    }
  }
})
