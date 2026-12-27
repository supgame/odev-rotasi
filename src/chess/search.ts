import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import { capturesChecker, type Level, pieceName, positionKey, twiceSeen } from './match.ts'

const settings = {
  easy: { depth: 1, margin: 145, ms: 230 },
  steady: { depth: 2, margin: 30, ms: 640 },
  strong: { depth: 4, margin: 0, ms: 1250 },
}
const values: Record<PieceSymbol, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
const MATE = 100_000
const timedOut = Symbol('time')
export type Advice = { code: string; why: string }
export type Request = { fen: string; level: Level; repeats: string[] }

// Kendi taşını geliştirmek, merkezi tutmak ve rok yapmak etkili. Kaybedilen
// bir taşın bedeli her zaman bu küçük konum farklarından daha büyüktür.
function evaluate(game: Chess) {
  let score = 0
  let material = 0
  const board = game.board()
  for (const row of board) for (const p of row) if (p && p.type !== 'p') material += values[p.type]
  for (const [y, row] of board.entries()) for (const [x, p] of row.entries()) {
    if (!p) continue
    const center = 7 - Math.abs(x - 3.5) - Math.abs(y - 3.5)
    const forward = p.color === 'w' ? 7 - y : y
    let bonus = 0
    if (p.type === 'p') bonus = center * 2 + (forward - 1) ** 2 * 3
    if (p.type === 'n' || p.type === 'b') bonus = center * (p.type === 'b' ? 4 : 6) - (forward === 0 ? 8 : 0)
    if (p.type === 'k') bonus = material < 2000 ? center * 7 : (forward === 0 && (x === 6 || x === 2) ? 34 : -center * 4)
    if (p.type === 'r' && forward === 6) bonus = 15
    score += (values[p.type] + bonus) * (p.color === game.turn() ? 1 : -1)
  }
  return score
}

const priority = (move: Move) => (move.san.endsWith('#') ? MATE : 0) +
  (move.captured ? 10 * values[move.captured] - values[move.piece] / 10 : 0) +
  (move.promotion ? values[move.promotion] : 0) + (move.san.endsWith('+') ? 40 : 0)
const order = (moves: Move[]) => moves.sort((a, b) => priority(b) - priority(a))

// Derinlik artarken yalnızca bütünüyle bitmiş önceki turun sonuçlarını sakla.
// Şah altındayken ve alışveriş sürerken son yaprakta bir yanıt daha ara.
function search(g: Chess, depth: number, alpha: number, beta: number, ply: number, stop: number, extra: number): number {
  if (performance.now() >= stop) throw timedOut
  const check = g.inCheck()
  if (check && g.isCheckmate()) return -MATE + ply
  if (g.isInsufficientMaterial() || g.isDrawByFiftyMoves() || g.isStalemate()) return 0
  const quiet = depth <= 0
  if (quiet) {
    const score = evaluate(g)
    if (extra <= 0) return score
    if (!check) {
      if (score >= beta) return score
      alpha = Math.max(alpha, score)
    }
  }
  const moves = g.moves({ verbose: true })
  for (const move of order(quiet && !check ? moves.filter(m => m.captured || m.promotion) : moves)) {
    const score = -search(new Chess(move.after), depth - 1, -beta, -alpha, ply + 1, stop, quiet ? extra - 1 : extra)
    if (score >= beta) return score
    alpha = Math.max(alpha, score)
  }
  return alpha
}

const middle: Square[] = ['d4', 'e4', 'd5', 'e5']
const fromHome = (move: Move) => move.from[1] === (move.color === 'w' ? '1' : '8') && move.to[1] !== move.from[1]
const flank = (move: Move) => move.to[0] === 'a' || move.to[0] === 'h'

// Yakın puanlı erken seçimlerde taş çıkmayı ve merkezi tercih et. Taktik
// hamlelerde, şah tehdidinde ve geç oyunlarda bu tercih uygulanmaz.
function development(game: Chess, move: Move) {
  if (game.moveNumber() > 8 || game.inCheck() || move.captured || move.promotion || move.san.endsWith('+') ||
    move.san.endsWith('#') || game.isAttacked(move.from, move.color === 'w' ? 'b' : 'w')) return 0
  if (move.isKingsideCastle() || move.isQueensideCastle()) return 20
  if (move.piece === 'n' && flank(move)) return -20
  if ((move.piece === 'b' || move.piece === 'n') && fromHome(move)) return 16
  if (move.piece === 'p') {
    if (middle.includes(move.to)) return 28
    if (flank(move)) return -18
    if (move.from[0] === 'd' || move.from[0] === 'e') return 12
  }
  return 0
}

// Taş gerçekten alınabilir mi? Yalnız sırası değişen bir konumda önceki
// hamleye özgü geçerken alma hakkı artık varsayılamaz.
function withTurn(fen: string, color: 'w' | 'b') {
  const position = fen.split(' ')
  position[1] = color
  position[3] = '-'
  return new Chess(position.join(' '))
}

export function explain(game: Chess, move: Move, repeats = twiceSeen(game)) {
  if (move.san.endsWith('#')) return 'Bu taşla tek hamlede mat yapabilirsin.'
  const after = new Chess(move.after)
  if (after.isStalemate()) return 'Rakibin şah altında kalmaz ama oynayacak hamlesi de kalmaz. Buna pat denir. Maç berabere biter.'
  if (repeats.includes(positionKey(move.after))) return 'Bu hamleyle aynı konum üçüncü kez oluşur. Bu oyunda maç berabere biter.'
  const why = explainMove(game, move, after)
  if (after.isInsufficientMaterial()) return why + ' Mat için yeterli taş kalmaz, maç berabere biter.'
  if (after.isDrawByFiftyMoves()) return why + ' Bu oyunda 50 hamle kuralıyla maç berabere biter.'
  return why
}

function explainMove(game: Chess, move: Move, after: Chess) {
  if (move.isEnPassant()) return 'Yanına yeni gelen piyonu şimdi geçerken alabilirsin.'
  if (move.promotion) return `Son sırada ${pieceName[move.promotion].toLocaleLowerCase('tr-TR')} seçebilirsin.`
  if (game.inCheck()) {
    if (capturesChecker(game, move)) return move.piece === 'k'
      ? 'Şahınla seni tehdit eden taşı alabilirsin.'
      : 'Bu taşla şahını tehdit eden taşı alabilirsin.'
    if (move.piece === 'k') return 'Şahını tehditten uzaklaştıracak kareyi ara.'
    return 'Bu taşı araya koyup şahını koruyabilirsin.'
  }
  if (move.isKingsideCastle() || move.isQueensideCastle()) return 'Rokla şahını kenara alıp kaleni oyuna sokabilirsin.'
  if (move.captured) {
    const trade = after.moves({ verbose: true }).some(m => m.captured && m.to === move.to)
    return trade ? 'Rakibinin bir taşını alabilirsin. Sonra o da senin taşını alırsa ne olur?'
      : 'İşaretli taşınla rakibinin bir taşını alabilirsin.'
  }
  if (move.san.endsWith('+')) return 'Bu hamleyle şah çekebilirsin.'
  const enemy = move.color === 'w' ? 'b' : 'w'
  if (game.isAttacked(move.from, enemy) && !after.isAttacked(move.to, enemy) &&
    !(move.isBigPawn() && after.moves({ verbose: true }).some(m => m.isEnPassant())) &&
    withTurn(move.before, enemy).moves({ verbose: true }).some(m => m.captured && m.to === move.from))
    return 'Tehdit altındaki taşını güvenli bir kareye taşıyabilirsin.'
  if (middle.includes(move.to)) return 'Merkezdeki dört kareden birine yerleşebilirsin.'
  const seesCenter = middle.some(sq => after.attackers(sq, move.color).includes(move.to))
  if (seesCenter && move.piece === 'n') return 'Atın L çizerek sıçrasın. Nereye giderse merkezde bir kareyi tutar?'
  if (seesCenter) return 'Bu taşı bir merkez karesini görebileceği yere götürebilirsin.'
  if (move.piece === 'p') {
    const bishops = game.attackers(move.from, move.color).filter(sq => game.get(sq)?.type === 'b')
    if (bishops.length) {
      // Piyon ayrılınca boşalan kareye filin yasal olarak gidebildiğini
      // yokla. Açmazda bir fil için yalnızca çapraza bakmak yanıltır.
      const sameSide = withTurn(move.after, move.color)
      if (bishops.some(square => sameSide.moves({ square, verbose: true }).some(m => m.to === move.from)))
        return 'Bu piyon ilerlerse filinin önündeki çapraz yol açılır.'
    }
    if (Math.abs(Number(move.to[1]) - Number(move.from[1])) === 2)
      return 'Bu piyon ilk hamlesinde iki kare ilerleyebilir. Önündeki yolu kontrol et.'
    return 'Piyon bir kare ilerleyebilir. Sonra hangi çapraz karelere bakar?'
  }
  if ((move.piece === 'n' || move.piece === 'b') && fromHome(move)) return 'Bu taşı arka sıradan çıkarıp oyuna katabilirsin.'
  const questions = {
    n: 'Atınla sıçramak için iki kare düz, bir kare yana say. Nerelere ulaşabilirsin?',
    b: 'Filinin önündeki açık çaprazları izle. Hangi kareye gidebilirsin?',
    q: 'Vezirin düz de çapraz da gidebilir. Hangi yollar açık?',
    k: 'Şahına komşu karelere bak. Hangileri güvenli?',
    r: 'Kalenin satırını ve sütununu izle. Hangi yollar açık?',
  }
  return questions[move.piece]
}

// Sonraki hamlenin zararını hesaba katmadan elde edilebilecek üst puan.
function firstLook(game: Chess, moves: Move[], preferDevelopment: boolean, repeats: string[]) {
  return moves.map(move => {
    const next = new Chess(move.after)
    // Mat üstte ayrı seçildi. Beraberlikten sonra yanıt, gelişim veya
    // malzeme üstünlüğü yok. Bu kural süre dolduğunda da değişmez.
    const draw = next.isInsufficientMaterial() || next.isDrawByFiftyMoves() || next.isStalemate() ||
      repeats.includes(positionKey(move.after))
    if (draw) return { move, next, draw, bonus: 0, score: 0 }
    const bonus = preferDevelopment ? development(game, move) : 0
    return { move, next, draw, bonus, score: -evaluate(next) + bonus }
  }).sort((a, b) => b.score - a.score)
}

// Taş almaya yalnız hedef karede bakma. Bir hamle başka bir taşı açıkta
// bırakabilir, açmazdaki savunucu da her zaman geri alamaz. Rakibin
// doğrudan mat, terfi ve alışları için kural motorunun yasal yanıtları.
function replyCost(next: Chess) {
  let loss = 0
  for (const reply of next.moves({ verbose: true })) {
    if (reply.san.endsWith('#')) return MATE
    if (!reply.captured && !reply.promotion) continue
    let price = (reply.captured ? values[reply.captured] : 0) +
      (reply.promotion ? values[reply.promotion] - values.p : 0)
    if (price <= loss) continue
    const board = new Chess(reply.after)
    const canTake = board.attackers(reply.to, board.turn()).some(square =>
      board.moves({ square, verbose: true }).some(m => m.to === reply.to && m.captured))
    if (canTake) price -= values[reply.promotion ?? reply.piece]
    loss = Math.max(loss, price)
  }
  return loss
}

// Adaylar üst puana göre sıralı. Sıradaki hamle kayıpsız oynansa bile
// eldeki seçimi geçemeyecek duruma geldiğinde tarama tamamlanır.
function quickChoice(ranked: ReturnType<typeof firstLook>) {
  let best = ranked[0].move
  let high = -Infinity
  for (const { move, score, next, draw } of ranked) {
    if (score <= high) break
    const safe = draw ? 0 : score - replyCost(next)
    if (safe > high) { high = safe; best = move }
  }
  return best
}

export function fallback(game: Chess): Advice | null {
  const repeats = twiceSeen(game)
  if (game.isGameOver() || repeats.includes(positionKey(game.fen()))) return null
  const ordered = order(game.moves({ verbose: true }))
  const move = ordered[0].san.endsWith('#') ? ordered[0] : quickChoice(firstLook(game, ordered, true, repeats))
  return { code: move.lan, why: explain(game, move, repeats) }
}

export function suggest(game: Chess, level: Level, random = Math.random, budget?: number, repeats = twiceSeen(game)): Advice | null {
  if (game.isGameOver() || repeats.includes(positionKey(game.fen()))) return null
  const { depth, margin, ms } = settings[level]
  const stop = performance.now() + (budget ?? ms)
  const moves = order(game.moves({ verbose: true }))
  const answer = (move: Move) => ({ code: move.lan, why: explain(game, move, repeats) })
  if (moves[0].san.endsWith('#') || moves.length === 1) return answer(moves[0])

  // Her adaya önce hızlı ve anlamlı bir ilk puan ver. Zaman sınırı içinde
  // derin bir tur tamamlanamazsa bile ilk yasal hamleye saplanma.
  let best = firstLook(game, moves, level !== 'easy', repeats)
  let completed = false
  try {
    for (let d = 1; d <= depth; d++) {
      let top = -Infinity
      const run = []
      for (const candidate of best) {
        const { move, next, bonus, score: upper, draw } = candidate
        if (draw) {
          top = Math.max(top, 0)
          run.push(candidate)
          continue
        }
        if (level === 'easy') {
          if (performance.now() >= stop) throw timedOut
          const loss = replyCost(next)
          run.push({ move, next, bonus, draw, score: loss === MATE ? -MATE + 2 : upper - loss })
          continue
        }
        // Tek cevapta matı gör. Sonra farklı düzeylerde değişen miktarda devam oku.
        const mateThreat = d === 1 && next.moves().some(m => m.endsWith('#'))
        const raw = mateThreat ? -MATE + 2 : -search(next, d - 1, -Infinity, -top + margin + 1 + Math.max(0, bonus), 1, stop, d === 1 ? 1 : 2)
        const score = Math.abs(raw) > MATE - 100 ? raw : raw + bonus
        top = Math.max(top, score)
        run.push({ move, next, bonus, draw, score })
      }
      best = run.sort((a, b) => b.score - a.score)
      completed = true
    }
  } catch (e) {
    if (e !== timedOut) throw e
  }
  if (!completed) return answer(quickChoice(best))
  const limit = Math.abs(best[0].score) > MATE - 100 ? 0 : margin
  const pool = best.filter(candidate => candidate.score >= best[0].score - limit &&
    !(candidate.draw && best[0].score > 0))
  return answer(pool[Math.floor(random() * pool.length)].move)
}
