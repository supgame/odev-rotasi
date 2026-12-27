import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { askCoach } from './coach.ts'
import { endingAdvice, explain, fallback, suggest } from './engine.ts'
import { outcome, position, positionKey, target, twiceSeen } from './match.ts'
import { boardKey, mateDistances } from './mateHistory.ts'

const white = '8/8/4k3/8/8/8/4K3/R7 w - - 0 46'
const black = '8/8/4K3/8/8/8/4k3/r7 b - - 0 46'
const inTwo = '8/7k/8/4K1Q1/8/8/8/8 w - - 0 58'
const first = () => 0
const last = () => .99999

for (const [piece, distance] of [['kale', 25], ['vezir', 15]]) {
  for (const [color, side] of [['beyaz', 'w'], ['siyah', 'b']]) {
    test(`${color} şah ve ${piece} ile en uzun savunmaya karşı ${distance} yarım hamlede mat`, () => {
      const start = side === 'w' ? white : black
      for (const choice of [first, last]) {
        const game = new Chess(piece === 'kale' ? start : start.replace('R', 'Q').replace('r', 'q'))
        for (let n = 0; n < distance; n++) {
          const before = game.fen()
          const advice = game.turn() === side ? suggest(game, 'steady', choice) : fallback(game)
          assert.equal(game.fen(), before)
          assert.ok(advice?.why)
          game.move(target(advice.code))
          if (n + 1 < distance) assert.equal(outcome(game), null)
        }
        assert.ok(game.isCheckmate())
        assert.equal(outcome(game)?.winner, side)
      }
    })
  }
}

test('zorunlu iki hamlelik matı hem maç hem yedek hem de koç gösterir', () => {
  const game = new Chess(inTwo)
  const tips = [fallback(game)]
  for (const level of ['easy', 'steady', 'strong']) {
    tips.push(suggest(game, level, last, 0))
    // Üç taşta işçi, ağ ve zamanlayıcı gerekmez.
    const cancel = askCoach(game, level, answer => tips.push(answer))
    cancel()
  }
  assert.equal(tips.length, 7)
  for (const tip of tips) {
    assert.equal(tip.code, 'e5f6')
    assert.match(tip.why, /g7 karesini korusun.*vezirini .*mat/)
    assert.doesNotMatch(tip.why, /merkez/)
  }
  game.move('Kf6')
  assert.deepEqual(game.moves(), ['Kh8'])
  game.move('Kh8')
  assert.equal(fallback(game).code, 'g5g7')
  assert.ok(game.move('Qg7#').san.endsWith('#'))
  assert.equal(fallback(game), null)
  assert.equal(suggest(game, 'steady'), null)
})

test('şah ağır taşı alabiliyorsa beraberliği kurtarır, patta hamle üretilmez', () => {
  for (const piece of ['r', 'q']) {
    const game = new Chess('4k3/8/8/8/8/8/4' + piece + '3/4K3 w - - 0 1')
    for (const tip of [fallback(game), suggest(game, 'steady', last, 0)]) {
      assert.equal(tip.code, 'e1e2')
      assert.match(tip.why, /berabere/)
    }
  }
  const pat = new Chess('7k/8/6Q1/5K2/8/8/8/8 w - - 0 1')
  pat.move('Ke4')
  assert.ok(pat.isStalemate())
  assert.equal(endingAdvice(pat, [], first), null)
  assert.equal(fallback(pat), null)
})

test('yüzüncü yarım hamlede mat önceliklidir, süre yetmiyorsa ipucu mat sözü vermez', () => {
  const start = n => new Chess(inTwo.replace(' 0 58', ' ' + n + ' 58'))
  const enough = start(97)
  for (let i = 0; i < 3; i++) enough.move(target(fallback(enough).code))
  assert.ok(enough.isDrawByFiftyMoves())
  assert.equal(outcome(enough)?.winner, 'w')
  for (const clock of [98, 99]) {
    const game = start(clock)
    const tip = suggest(game, 'steady', first, 0)
    assert.doesNotMatch(tip.why, /\bmat\b/)
    for (let i = clock; i < 100; i++) game.move(target(fallback(game).code))
    assert.match(outcome(game)?.why, /50 hamle/)
  }
})

test('son konum aynı olsa bile geçmişteki üçüncü tekrar veya zorunlu tekrar cevabı gözetilir', () => {
  const game = new Chess(inTwo)
  const move = game.moves({ verbose: true }).find(m => m.lan === 'e5f6')
  const reply = new Chess(move.after).moves({ verbose: true })[0]
  assert.equal(endingAdvice(game, [], first).code, move.lan)
  for (const repeated of [move, reply]) {
    const seen = [positionKey(repeated.after)]
    assert.notEqual(endingAdvice(game, seen, first).code, move.lan)
    assert.doesNotMatch(explain(game, move, seen), /\bmat\b/)
  }
  assert.match(explain(game, move, [positionKey(move.after)]), /üçüncü/)
  assert.equal(endingAdvice(game, [positionKey(game.fen())], first), null)
})

test('yaklaşma, şah koruması ve kapanan kaçış karesi ayrı anlatılır', () => {
  const tip = (game, code) => explain(game, game.moves({ verbose: true }).find(m => m.lan === code))
  const queen = new Chess(white.replace('R7', 'Q7'))
  assert.match(tip(queen, 'a1e1'), /Vezirini şahının koruduğu/)
  const rook = new Chess(white)
  for (const code of ['e2e3', 'e2d3']) assert.match(tip(rook, code), /bir adım yaklaştır/)
  assert.match(tip(rook, 'a1a5'), /Kalenle rakip şahın [def]5 karesine kaçmasını önle/)
})

test('rok hakları ve başka taşlar için normal arama korunur', () => {
  const game = new Chess('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1')
  assert.ok(game.moves().includes('O-O-O'))
  assert.equal(endingAdvice(game, [], first), null)
  assert.equal(endingAdvice(new Chess(), [], first), null)
  assert.equal(endingAdvice(new Chess('8/8/4k3/8/8/8/4K3/B7 w - - 0 46'), [], first), null)
})

test('geçmişteki konum iki yanıt ötede üçüncü kez oluşacaksa diğer mat yolunu seç', () => {
  const fen = '8/8/6Q1/8/8/8/5K1k/8 b - - 86 1'
  const line = 'h2h3 g6f7 h3h2 f7g6 h2h3 g6a6 h3h2 f2e1 h2g1'.split(' ')
  const game = position(line, fen)
  const past = twiceSeen(game)
  assert.equal(past.length, 2)
  assert.equal(game.fen().split(' ')[4], '95')
  // Yalnız dizilimi bilen koç için iki hamle de eşit görünür.
  assert.equal(fallback(new Chess(game.fen())).code, 'a6g6')
  const trapped = position([...line, 'a6g6', 'g1h2', 'e1f2'], fen)
  assert.match(outcome(trapped)?.why, /üç kez/)
  for (const tip of [fallback(game), suggest(game, 'steady', first), suggest(new Chess(game.fen()), 'strong', last, 0, past)]) {
    assert.equal(tip.code, 'a6e2')
  }
  // Beyaz koçla oynar, siyahın her yasal cevabını ayrı daldan sına.
  function verify(prefix) {
    const node = position([...line, ...prefix], fen)
    const result = outcome(node)
    if (result) {
      assert.equal(result.winner, 'w')
      return prefix.length
    }
    assert.ok(prefix.length < 5)
    const options = node.turn() === 'w' ? [fallback(node).code] : node.moves({ verbose: true }).map(m => m.lan)
    return Math.max(...options.map(code => verify([...prefix, code])))
  }
  assert.equal(verify([]), 5)
})

test('aynı mat uzaklığındaki aynalı konum, asıl dizilimin tekrarı sayılmaz', () => {
  const key = (king, piece, lone) => boardKey(king, piece, lone, false)
  const exact = key(21, 22, 15)
  const mirror = key(18, 17, 8)
  const table = mateDistances('q', [], 100)
  assert.equal(table(exact), table(mirror))
  const current = mateDistances('q', [exact], 100)
  assert.equal(current(exact), Infinity)
  assert.ok(Number.isFinite(current(mirror)))
  const mate = key(45, 54, 63)
  assert.equal(mateDistances('q', [mate], 0)(mate), 0)
})
