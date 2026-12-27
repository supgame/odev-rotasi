import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Chess } from 'chess.js'
import { lessons, solutions } from './lessons.ts'
import { explain, fallback, suggest } from './engine.ts'
import { askCoach } from './coach.ts'
import { checkHint, guide, guideReply, outcome, position, target, undoCount } from './match.ts'

// LAN keys are written out from the task wording and board geometry. This
// deliberately does not use solves() to decide whether a task answer is right.
const answerKey = {
  piyon: ['d2d4'], kale: ['a1a6'], fil: ['c1g5'], at: ['g1f3'],
  vezir: ['d3b5'], capraz: ['e3d4'],
  kac: ['e1d2', 'e1f2', 'e1f1', 'e1d1'], koru: ['d1d3'], perde: ['d2e3'],
  cek: ['a1a8'], rok: ['e1g1'], terfi: ['a7a8q'], gecerken: ['e5d6'],
  catal: ['d5f6'], 'kale-mat': ['a1a8'], 'terfi-at': ['c7c8n'],
  destek: ['b1b8'], final: ['h5f7'],
}

test('ipucu, önerilen taşın gideceği kareye ve açtığı yola dayanır', () => {
  const opening = new Chess()
  const check = (game, lan, meaning) => {
    const start = game.fen()
    const choice = game.moves({ verbose: true }).find(m => m.lan === lan)
    assert.ok(choice, lan)
    assert.match(explain(game, choice), meaning, lan)
    assert.equal(game.fen(), start)
  }
  check(opening, 'e2e4', /dört kareden/)
  check(opening, 'g1f3', /Atın L .*merkez/)
  check(opening, 'g2g3', /filinin önündeki çapraz/)
  check(opening, 'a2a4', /iki kare/)
  check(opening, 'a2a3', /bir kare/)
  check(opening, 'b1a3', /arka sıradan/)
  opening.move('e4')
  check(opening, 'b8c6', /Atın L .*merkez/)
  check(opening, 'c7c5', /merkez karesini/)
  check(opening, 'b7b6', /filinin önündeki çapraz/)
  check(opening, 'h7h5', /iki kare/)
})

test('taktik ipucu taşın genel hareket bilgisinden önce gelir', () => {
  const why = (moves, lan) => {
    const game = new Chess()
    for (const move of moves) game.move(move)
    return explain(game, game.moves({ verbose: true }).find(m => m.lan === lan))
  }
  assert.match(why(['e4', 'd5'], 'e4d5'), /Rakibinin bir taşını .*o da senin taşını/)
  assert.match(why(['e4', 'a6', 'e5', 'd5'], 'e5d6'), /geçerken/)
  assert.match(why(['f3', 'e5', 'g4'], 'd8h4'), /tek hamlede mat/)
  assert.match(why(['e4', 'd5', 'exd5', 'Qxd5', 'Nc3'], 'd5a5'), /Tehdit altındaki/)
})

test('açmazdaki atın alamayacağı fil için kaçış uyarısı verilmez', () => {
  const game = new Chess('5k2/6p1/5n2/8/3K2B1/8/8/5R2 w - - 0 25')
  assert.deepEqual(game.attackers('g4', 'b'), ['f6'])
  for (const move of game.moves({ square: 'g4', verbose: true })) {
    assert.doesNotMatch(explain(game, move), /Tehdit altındaki/, move.lan)
  }
})

test('vezirle devam etmek mümkünken yedek koç ve tüm düzeyler pat seçmez', () => {
  const game = new Chess('7k/8/6Q1/5K2/8/8/8/8 w - - 0 1')
  const pat = game.moves({ verbose: true }).find(m => m.lan === 'f5e4')
  assert.ok(new Chess(pat.after).isStalemate())
  assert.match(explain(game, pat), /pat .*berabere/)
  const hints = [fallback(game)]
  for (const level of ['easy', 'steady', 'strong']) {
    hints.push(suggest(game, level, () => 0, 0), suggest(game, level, () => 0.99, 140))
  }
  for (const { code } of hints) {
    const play = new Chess(game.fen())
    play.move(target(code))
    assert.equal(play.isDraw(), false, code)
  }
})

test('işçi başlatılamadığında öneri bir kez döner ve erken pata yol açmaz', t => {
  for (const key of ['window', 'Worker']) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  const pending = new Set()
  globalThis.window = {
    setTimeout(fn) { pending.add(fn); return fn },
    clearTimeout(fn) { pending.delete(fn) },
  }
  globalThis.Worker = class { constructor() { throw new Error('İşçi başlatılamadı') } }
  const game = new Chess('7k/8/6Q1/5K2/8/8/8/8 w - - 0 1')
  const replies = []
  const cancel = askCoach(game, 'steady', hint => replies.push(hint))
  assert.equal(pending.size, 0)
  cancel()
  assert.equal(replies.length, 1)
  game.move(target(replies[0].code))
  assert.equal(game.isStalemate(), false)
})

test('üçüncü tekrarı yapan hamle sıradan bir gelişim ipucu olmaz', () => {
  const game = new Chess()
  for (const san of 'e4 d5 exd5 Nf6 Nc3 Nbd7 Qe2 Nb8 Qd1 Nbd7 Nb1 Nb8'.split(' ')) game.move(san)
  const before = [game.fen(), game.history()]
  const third = game.moves({ verbose: true }).find(m => m.lan === 'b1c3')
  assert.doesNotMatch(explain(new Chess(game.fen()), third), /üçüncü/)
  assert.match(explain(game, third), /üçüncü .*berabere/)
  for (const tip of [fallback(game), suggest(game, 'steady', () => 0, 0), suggest(game, 'strong', () => 0, 200)]) {
    assert.ok(tip)
    if (tip.code === third.lan) assert.match(tip.why, /üçüncü .*berabere/)
  }
  assert.notEqual(fallback(game).code, third.lan)
  assert.deepEqual([game.fen(), game.history()], before)
  game.move(target(third.lan))
  assert.equal(game.isThreefoldRepetition(), true)
})

test('geçerken alma açmazla engellenmişse aynı konumun üçüncü gelişinde oyun ve koç uyuşur', () => {
  for (const [rook, pinned] of [['Re8', true], ['a6', false]]) {
    const game = new Chess()
    const line = 'e4 e5 f4 exf4 e5 Nh6 Nf3 Be7 b3 O-O Nc3 ' + rook + ' a3 Bf6 d3 d5'
    for (const san of line.split(' ')) game.move(san)
    assert.equal(game.moves({ verbose: true }).some(m => m.isEnPassant()), !pinned)
    for (const san of 'Ng1 Nc6 Nf3 Nb8 Ng1 Nc6 Nf3'.split(' ')) game.move(san)
    const third = game.moves({ verbose: true }).find(m => m.san === 'Nb8')
    assert.equal(explain(game, third).includes('üçüncü'), pinned)
    game.move('Nb8')
    const moves = game.history({ verbose: true }).map(m => m.lan)
    const replay = position(moves)
    if (!pinned) {
      assert.equal(outcome(replay), null)
      assert.doesNotThrow(() => position([...moves, 'f3g1']))
      continue
    }
    assert.match(outcome(replay)?.why ?? '', /üç kez/)
    assert.equal(fallback(game), null)
    assert.equal(suggest(replay, 'steady', () => 0, 0), null)
    assert.throws(() => position([...moves, 'f3g1']), /Hamle sırası/)
  }
})

test('işçiye son tahta ile birlikte iki kez görülmüş konumlar da ulaşır', async t => {
  const game = new Chess()
  for (const san of 'e4 d5 exd5 Nf6 Nc3 Nbd7 Qe2 Nb8 Qd1 Nbd7 Nb1 Nb8'.split(' ')) game.move(san)
  const third = game.moves({ verbose: true }).find(m => m.lan === 'b1c3')
  const requests = [], replies = []
  for (const key of ['window', 'Worker', 'self']) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  globalThis.window = { setTimeout, clearTimeout }
  globalThis.self = {}
  await import('./coach.worker.ts')
  globalThis.Worker = class {
    terminate() {}
    postMessage(request) {
      requests.push(structuredClone(request))
      self.postMessage = data => this.onmessage({ data })
      self.onmessage({ data: structuredClone(request) })
    }
  }
  const cancel = askCoach(game, 'steady', hint => replies.push(hint))
  cancel()
  assert.equal(requests.length, 1)
  assert.equal(requests[0].fen, game.fen())
  assert.ok(requests[0].repeats.includes(third.after.split(' ', 4).join(' ')))
  assert.equal(replies.length, 1)
  if (replies[0].code === third.lan) assert.match(replies[0].why, /üçüncü .*berabere/)
  else assert.equal(new Chess(game.fen()).move(target(replies[0].code)).lan, replies[0].code)
})

test('şah çeken taşı almak, başka bir taşı alarak kaçmak ve araya girmek ayrı anlatılır', () => {
  const inCheck = new Chess('4k3/8/8/8/8/8/4r3/4K3 w - - 0 1')
  const defend = (game, lan) => explain(game, game.moves({ verbose: true }).find(m => m.lan === lan))
  assert.match(defend(inCheck, 'e1e2'), /Şahınla .*tehdit eden taşı al/)
  for (const escape of ['e1d1', 'e1f1']) assert.match(defend(inCheck, escape), /uzaklaştır/)
  const other = new Chess('k3r3/8/8/8/8/8/3n4/4K3 w - - 0 1')
  assert.doesNotMatch(defend(other, 'e1d2'), /tehdit eden taşı al/)
  const block = new Chess('k3r3/8/8/8/8/8/3R4/4K3 w - - 0 1')
  assert.match(defend(block, 'd2e2'), /araya/)
})

test('filin yolu gerçekten açılıyorsa piyon ipucu bunu söyler', () => {
  for (const [backRank, free] of [['r6k', false], ['1r5k', true]]) {
    const g = new Chess(backRank + '/8/8/8/8/1P6/B7/K7 w - - 0 1')
    const m = g.moves({ verbose: true }).find(m => m.lan === 'b3b4')
    assert.equal(explain(g, m).includes('filinin önündeki'), free)
  }
})

test('piyon tahtasında düz, çift adım ve ileri çapraz ayrı geri bildirim verir', () => {
  const demo = new Chess('7k/8/8/8/8/2p1p3/3P4/K7 w - - 0 1')
  const moves = demo.moves({ square: 'd2', verbose: true })
  assert.deepEqual(moves.map(m => m.to).sort(), ['c3', 'd3', 'd4', 'e3'])
  assert.match(guide.p, /Bir kare ileri çaprazındaki rakip taşı alır/)
  for (const move of moves) {
    const reply = guideReply(move)
    assert.match(reply, move.captured ? /ileri çapraz/ : move.to === 'd4' ? /iki boş kare/ : /bir kare düz ileri/)
  }
})

test('yedek öneri de korunan piyon için veziri bırakmaz ve tek hamlede matı görür', () => {
  const g = new Chess('3rk3/8/8/3p4/3Q4/8/8/4K3 w - - 0 1')
  const initial = g.fen()
  for (const hint of [fallback(g), suggest(g, 'steady', () => 0, 220)]) {
    assert.ok(g.moves({ verbose: true }).some(m => m.lan === hint.code))
    assert.notEqual(hint.code, 'd4d5')
  }
  assert.equal(g.fen(), initial)
  const win = new Chess('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1')
  win.move(target(fallback(win).code))
  assert.ok(win.isCheckmate())
})

test('yedek koç ucuz taşla değişimi ve bir sonraki hamlede matı önler', () => {
  const guardedQueen = new Chess('3rk3/8/8/3p4/3Q4/8/8/3RK3 w - - 0 1')
  assert.notEqual(fallback(guardedQueen).code, 'd4d5')
  guardedQueen.move('Qxd5')
  assert.ok(guardedQueen.moves().includes('Rxd5'))

  const check = new Chess('8/3k4/8/8/7b/2N1p3/q3R3/4KB2 w - - 1 26')
  assert.deepEqual(check.moves().sort(), ['Kd1', 'Rf2'])
  assert.equal(fallback(check).code, 'e1d1')
  for (const level of ['easy', 'steady', 'strong']) assert.equal(suggest(check, level, () => 0, 0).code, 'e1d1')
  check.move('Rf2')
  assert.ok(check.moves().includes('Qd2#'))
})

test('hızlı cevap açmazdaki savunucuyu, başka taşın kaybını ve geçerken almayı hesaba katar', () => {
  const positions = [
    ['3qr1k1/8/8/3p4/3QB3/8/8/4K3 w - - 0 9', 'd4d5', 'Qxd5'],
    ['3rk3/p7/8/8/3Q4/8/8/R3K3 w - - 0 9', 'a1a7', 'Rxd4'],
    ['7k/8/8/8/2p5/8/3P2P1/K7 w - - 0 9', 'd2d4', 'cxd3'],
  ]
  for (const [fen, risky, reply] of positions) {
    const game = new Chess(fen)
    const sacrifice = game.moves({ verbose: true }).find(m => m.lan === risky)
    assert.ok(new Chess(sacrifice.after).moves().includes(reply))
    if (risky === 'd2d4') assert.doesNotMatch(explain(game, sacrifice), /güvenli bir kareye/)
    for (const hint of [fallback(game), suggest(game, 'steady', () => 0, 0)]) {
      assert.notEqual(hint.code, risky, fen)
      assert.equal(game.fen(), fen)
    }
  }
  // Burada g3/g4 de d2 piyonunu kaleye bırakır. Hangi hamle seçilirse
  // seçilsin d4 piyonunun güvende olduğunu söylememek gerekir.
  const trapped = new Chess('7k/8/8/8/2p5/b7/1r1P2P1/K7 w - - 0 9')
  assert.doesNotMatch(explain(trapped, trapped.moves({ verbose: true }).find(m => m.lan === 'd2d4')), /güvenli/)
  assert.ok(trapped.moves({ verbose: true }).every(move => new Chess(move.after).moves().some(m => m.includes('x'))))
})

test('18 mini görev tüm yasal LAN hamlelerini bağımsız anahtarla sınıflandırır', () => {
  assert.equal(lessons.length, 18)
  assert.deepEqual(lessons.map(l => l.id), Object.keys(answerKey))
  for (const lesson of lessons) {
    const game = new Chess(lesson.fen)
    const legal = game.moves({ verbose: true }).map(m => m.lan).sort()
    const expected = [...answerKey[lesson.id]].sort()
    assert.ok(expected.every(code => legal.includes(code)), `${lesson.id}: anahtar hamlesi yasal olmalı`)
    assert.deepEqual(solutions(lesson).map(m => m.lan).sort(), expected, `${lesson.id}: kabul anahtarı`)
    // For every legal alternative, acceptance must agree with the independent key.
    for (const code of legal) {
      const accepted = solutions(lesson).some(m => m.lan === code)
      assert.equal(accepted, expected.includes(code), `${lesson.id}: ${code}`)
    }
  }
})

test('LAN girişinde biçim ve yasallık ayrı ayrı korunur', () => {
  for (const bad of ['', 'i2e4', 'e2e4x', 'e2e4qq', 'a0a1']) assert.throws(() => target(bad))
  const game = new Chess()
  for (const illegal of ['e2e5', 'e7e5', 'a1a8']) assert.throws(() => game.move(target(illegal)))
  // chess.js silently ignores a promotion flag on a non-pawn move. The app's
  // persisted LAN replay must reject that malformed code instead of accepting
  // a different move than the record says.
  assert.throws(() => position(['e2e4q']))
  assert.equal(game.move(target('e2e4')).lan, 'e2e4')
})

test('siyah şah saldırı altındaki kareye yürüyemez', () => {
  const game = new Chess('k7/8/8/8/8/8/8/1R2K3 b - - 0 1')
  assert.equal(game.isCheck(), false)
  assert.ok(!game.moves({ verbose: true }).some(m => m.lan === 'a8b8'))
  assert.throws(() => game.move('a8b8'))
})

test('şah çeken atı alma, kaçış ve araya girme seçenekleri; açmazdaki perde yok', () => {
  const knight = new Chess('4k3/8/8/8/8/3n4/8/4KB2 w - - 0 1')
  assert.match(checkHint(knight), /güvenli bir kareye git/)
  assert.match(checkHint(knight), /saldıran taşı al/)
  const rook = new Chess('k3r3/8/8/8/B7/8/R7/4K3 w - - 0 1')
  const hint = checkHint(rook)
  assert.match(hint, /güvenli bir kare/)
  assert.match(hint, /saldıran taşı al/)
  assert.match(hint, /araya bir taş koy/)
  const pinnedBlocker = new Chess('4r1k1/8/8/8/8/8/4B3/4K3 w - - 0 1')
  assert.doesNotMatch(checkHint(pinnedBlocker), /araya bir taş/)
})

test('çift şah yalnız şah hamlesiyle çözülür; mat ve pat ayrılır', () => {
  const double = new Chess('k3r3/8/8/8/8/3n4/R1P5/4K3 w - - 0 1')
  assert.ok(double.inCheck())
  assert.ok(double.moves({ verbose: true }).every(m => m.piece === 'k'))
  const mate = new Chess('7k/6pp/8/8/8/8/8/R5K1 w - - 0 1')
  mate.move('a1a8')
  assert.equal(mate.isCheckmate(), true)
  assert.match(outcome(mate).title, /Şah mat/)
  const stalemate = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
  assert.equal(stalemate.isStalemate(), true)
  assert.equal(stalemate.isCheckmate(), false)
  assert.match(outcome(stalemate).why, /Pat oldu/)
})

test('rok, geçerken alma ve terfi kuralları sınır durumlarda çalışır', () => {
  const castle = (fen) => new Chess(fen).moves().filter(m => m.startsWith('O-O')).sort()
  assert.deepEqual(castle('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), ['O-O', 'O-O-O'])
  assert.deepEqual(castle('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1'), ['O-O-O'])
  assert.deepEqual(castle('4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1'), [])
  const ep = new Chess('8/8/8/KPp4r/8/8/8/4k3 w - c6 0 1')
  assert.ok(!ep.moves({ verbose: true }).some(m => m.isEnPassant()), 'geçerken alma şahı açıkta bırakmamalı')
  const promotes = new Chess('7k/P7/8/8/8/8/8/4K3 w - - 0 1').moves({ verbose: true })
    .filter(m => m.from === 'a7').map(m => m.promotion).sort()
  assert.deepEqual(promotes, ['b', 'n', 'q', 'r'])
})

test('tekrar ve elli hamle beraberliği mat önceliğini bozmadan tanınır', () => {
  const repeat = new Chess()
  for (let i = 0; i < 2; i++) for (const san of ['Nf3', 'Nf6', 'Ng1', 'Ng8']) repeat.move(san)
  assert.equal(repeat.isThreefoldRepetition(), true)
  assert.match(outcome(repeat).why, /üç kez/)
  const replayed = position(['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8'])
  assert.equal(replayed.isThreefoldRepetition(), true, 'LAN replay tüm tekrar geçmişini taşımalı')
  const fifty = new Chess('4k3/8/8/8/8/8/8/R3K3 w - - 99 80')
  fifty.move('Ra2')
  assert.equal(fifty.isDrawByFiftyMoves(), true)
  assert.match(outcome(fifty).why, /50 hamledir/)
  const mateAtLimit = new Chess('7k/8/6K1/8/8/8/8/R7 w - - 99 80')
  mateAtLimit.move('Ra8#')
  assert.equal(mateAtLimit.isCheckmate(), true)
  assert.equal(outcome(mateAtLimit).winner, 'w')
})

test('undo hesabı oyuna göre bir ya da iki yarım hamleyi geri alır', () => {
  const match = (mode, side, moves) => ({ mode, side, level: 'steady', moves })
  assert.equal(undoCount(match('pair', 'w', ['e2e4', 'e7e5'])), 1)
  assert.equal(undoCount(match('computer', 'w', ['e2e4'])), 1)
  assert.equal(undoCount(match('computer', 'w', ['e2e4', 'e7e5', 'g1f3'])), 1)
  assert.equal(undoCount(match('computer', 'w', ['e2e4', 'e7e5'])), 2)
  assert.equal(position(['e2e4', 'e7e5', 'g1f3']).undo().lan, 'g1f3')
  assert.throws(() => position(['e2e5']))
  assert.throws(() => position(['f2f3', 'e7e5', 'g2g4', 'd8h4', 'e2e4']))
})

test('üç AI seviyesi yalnız yasal LAN döndürür ve tahtayı değiştirmez', () => {
  const game = new Chess()
  const before = game.fen()
  for (const level of ['easy', 'steady', 'strong']) {
    const advice = suggest(game, level, () => 0, 60)
    assert.ok(advice)
    assert.ok(game.moves({ verbose: true }).some(m => m.lan === advice.code), `${level}: ${advice.code}`)
    assert.equal(game.fen(), before)
    assert.match(explain(game, game.moves({ verbose: true }).find(m => m.lan === advice.code)), /hamle|merkez|şah|taş|Rok|son sırada/i)
  }
  const fb = fallback(game)
  assert.ok(game.moves({ verbose: true }).some(m => m.lan === fb.code))
})

test('kolay rakip rakibin bir hamlede matına açık hamleyi seçmez; tek hamle matı bulur', () => {
  // White can choose between keeping the h-file closed or allowing ...Rh1#.
  const danger = new Chess('7k/8/5K2/8/8/8/8/7r w - - 0 1')
  for (const level of ['easy', 'steady', 'strong']) {
    const result = suggest(danger, level, () => 0, 180)
    assert.ok(danger.moves({ verbose: true }).some(m => m.lan === result.code))
    const next = new Chess(danger.fen())
    next.move(target(result.code))
    assert.ok(!next.moves().some(san => san.endsWith('#')), `${level} must avoid immediate mate`)
  }
  const mate = new Chess('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1')
  const winning = suggest(mate, 'steady', () => 0, 350)
  const verified = new Chess(mate.fen())
  verified.move(target(winning.code))
  assert.equal(verified.isCheckmate(), true)
})

test('şah kurtulurken başka taş alıyorsa saldıranı al önerilmez', () => {
  const other = new Chess('k3r3/8/8/8/8/8/3n4/4K3 w - - 0 1')
  assert.ok(other.moves().includes('Kxd2'))
  assert.doesNotMatch(checkHint(other), /saldıran taşı al/)
  assert.equal(checkHint(new Chess()), '')
  const ep = new Chess('k7/8/8/3pP3/4K3/8/8/8 w - d6 0 2')
  assert.ok(ep.inCheck())
  assert.ok(ep.moves({ verbose: true }).some(m => m.isEnPassant()))
  assert.match(checkHint(ep), /saldıran taşı al/)
  assert.doesNotMatch(checkHint(ep), /araya bir taş koy/)
})
