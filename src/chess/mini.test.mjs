import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Chess } from 'chess.js'
import { miniProgress, miniStart } from './mini.ts'
import { endingAdvice } from './engine.ts'
import { newMatch, position, undoMatch } from './match.ts'

const minis = [
  { piece: 'q', target: 2 }, { piece: 'q', target: 3 },
  { piece: 'r', target: 2 }, { piece: 'r', target: 3 },
]

// Small independent minimax: white chooses the shortest forced mate; black
// chooses the longest defense. The budget is counted in plies, including mate.
function mateIn(game, plies, memo = new Map()) {
  if (game.isCheckmate()) return 0
  if (game.isDraw() || plies === 0) return Infinity
  const key = `${game.fen()}|${plies}`
  if (memo.has(key)) return memo.get(key)
  const white = game.turn() === 'w'
  let best = white ? Infinity : -Infinity
  for (const move of game.moves({ verbose: true })) {
    const next = new Chess(move.after)
    const distance = mateIn(next, plies - 1, memo)
    best = white ? Math.min(best, distance) : Math.max(best, distance)
  }
  const result = Number.isFinite(best) ? best + 1 : Infinity
  memo.set(key, result)
  return result
}

for (const mini of minis) {
  test(`${mini.piece} ${mini.target} hamlede mat: yasal savunmalar ve koç`, () => {
    const start = miniStart(mini)
    const game = new Chess(start)
    const budget = mini.target * 2 - 1
    const memo = new Map()
    assert.equal(mateIn(game, budget, memo), budget, 'en iyi mat hedefin son beyaz hamlesinde olmalı')
    assert.equal(mateIn(new Chess(start), budget - 2, memo), Infinity, 'daha kısa zorunlu mat olmamalı')

    // A child may choose a losing first move, so examine each first move that
    // still forces the advertised target. Every legal black reply is tested.
    let winningFirstMoves = 0
    for (const first of game.moves({ verbose: true })) {
      const afterFirst = new Chess(first.after)
      const defenses = afterFirst.moves({ verbose: true })
      if (!defenses.length || defenses.some(defense =>
        mateIn(new Chess(defense.after), budget - 2, memo) > budget - 2)) continue
      winningFirstMoves++
      for (const defense of defenses) {
        const afterDefense = new Chess(defense.after)
        const remaining = budget - 2
        const advice = endingAdvice(afterDefense, [], () => 0)
        assert.ok(advice, `coach has a move after ${first.lan} ${defense.lan}`)
        const coached = new Chess(afterDefense.fen())
        assert.ok(coached.moves({ verbose: true }).some(move => move.lan === advice.code), advice.code)
        coached.move(advice.code)
        assert.ok(mateIn(coached, remaining - 1, memo) <= remaining - 1,
          `coach loses target after ${first.lan} ${defense.lan} ${advice.code}`)
      }
    }
    assert.ok(winningFirstMoves > 0, 'at least one first move must permit every legal defense')
  })
}

test('geri alma ve yeniden başlatma başlangıç konumuna döner', () => {
  for (const mini of minis) {
    const base = newMatch({ mode: 'computer', side: 'w', level: 'steady' })
    const game = new Chess(miniStart(mini))
    const first = game.moves({ verbose: true })[0]
    const replyGame = new Chess(first.after)
    const reply = replyGame.moves({ verbose: true })[0]
    const played = { ...base, moves: [first.lan, reply.lan] }
    const undone = undoMatch(played)
    assert.equal(undone.moves.length, 0)
    assert.equal(position(undone.moves, miniStart(mini)).fen(), miniStart(mini))
    assert.equal(position(newMatch(played).moves, miniStart(mini)).fen(), miniStart(mini))
  }
})

test('ilerleme yalnız beyazın çocuk hamlelerini sayar', () => {
  const mini = { piece: 'q', target: 3 }
  assert.equal(miniProgress(mini, 0), 'Hedefin 3 hamlede mat')
  assert.equal(miniProgress(mini, 1), 'Hedefin 3 hamlede mat · 1 hamle yaptın')
  assert.equal(miniProgress(mini, 2), 'Hedefin 3 hamlede mat · 1 hamle yaptın')
  assert.equal(miniProgress(mini, 3), 'Hedefin 3 hamlede mat · 2 hamle yaptın')
  assert.equal(miniProgress(mini, 6), '3 hamle yaptın · Oyun sürüyor')
})
