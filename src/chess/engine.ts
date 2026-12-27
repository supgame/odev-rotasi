import { Chess, type Color, type Move, type Square } from 'chess.js'
import { positionKey, twiceSeen, type Level } from './match.ts'
import { boardKey, mateDistances } from './mateHistory.ts'
import * as search from './search.ts'

export type { Advice, Request } from './search.ts'

// Yalnız iki şah ile bir kale veya vezir. Taşların renginden bağımsız
// olarak tek kalan şah savunur. Rok hakkı olan konumlar normal aramaya gider.
type Ending = {
  type: 'r' | 'q'
  color: Color
  king: number
  piece: number
  lone: number
  attack: boolean
  clock: number
}

const square = (name: Square) => name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8
const gap = (a: number, b: number) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)))

function ending(game: Chess): Ending | null {
  const [layout, , castle, , clock] = game.fen().split(' ')
  if (castle !== '-' || layout.replace(/[/1-8]/g, '').length !== 3) return null
  const all = game.board().flat().filter(p => p !== null)
  const piece = all.find(p => p.type !== 'k')
  if (!piece || (piece.type !== 'r' && piece.type !== 'q')) return null
  const king = all.find(p => p.type === 'k' && p.color === piece.color)
  const lone = all.find(p => p.type === 'k' && p.color !== piece.color)
  if (!king || !lone) return null
  return { type: piece.type, color: piece.color, king: square(king.square), piece: square(piece.square),
    lone: square(lone.square), attack: piece.color === game.turn(), clock: Number(clock) }
}

// Mat uzaklığı yarım hamle cinsinden. Tabloda tekrar geçmişi ve 50
// hamle sayacı bulunmadığından bunları gerçek maçtan ekliyoruz.
function evaluateMoves(pos: Ending, repeats: string[]) {
  const blocked: number[] = []
  for (const fen of repeats) {
    const prior = ending(new Chess(fen + ' 0 1'))
    if (prior?.type === pos.type && prior.color === pos.color)
      blocked.push(boardKey(prior.king, prior.piece, prior.lone, prior.attack))
  }
  const distance = mateDistances(pos.type, blocked, 100 - pos.clock - 1)
  return (move: Move) => {
    if (move.san.endsWith('#')) return 0
    if (move.captured) return Infinity
    const to = square(move.to)
    return distance(boardKey(
      pos.attack && move.piece === 'k' ? to : pos.king,
      move.piece === pos.type ? to : pos.piece,
      pos.attack ? pos.lone : to, !pos.attack))
  }
}

// İki hamlede matta ancak her yasal cevaptan sonra aynı karede mat
// varsa o kareyi söyle. Örneğin Şf6, g7'de veziri koruyabilir.
function protectedFinish(pos: Ending, move: Move, replies: Move[]) {
  if (move.piece !== 'k' || !replies.length) return null
  const squares = replies.map(reply => new Chess(reply.after).moves({ verbose: true })
    .filter(m => m.piece === pos.type && m.san.endsWith('#')).map(m => m.to))
  return squares[0].find(to => gap(square(to), pos.king) > 1 && gap(square(to), square(move.to)) === 1 &&
    squares.every(options => options.includes(to)))
}

function explainEnding(pos: Ending, move: Move, distance: number) {
  if (!pos.attack) return 'Şahının kaçabileceği güvenli kareleri say. Rakibin seni hangi kenara sıkıştırmaya çalışıyor?'
  const name = pos.type === 'q' ? 'Vezirinle' : 'Kalenle'
  const who = move.piece === 'k' ? 'Şahınla' : name
  const replies = new Chess(move.after).moves({ verbose: true })
  const mateNext = distance === 2 && pos.clock + 3 <= 100
  if (mateNext) {
    const to = protectedFinish(pos, move, replies)
    if (to) {
      const what = pos.type === 'q' ? 'vezirini' : 'kaleni'
      return `Şahın ${to} karesini korusun. Sonraki hamlende ${what} oraya götürüp mat edebilirsin.`
    }
  }
  // Rakip şahın mevcut kaçış karelerini, taşlarımız yer değiştirdikten
  // sonraki gerçek hamleleriyle karşılaştır. Yalnız bu üç taşlı konumda
  // rok hakkı ve geçerken alma karesi yoktur.
  const before = move.before.split(' ')
  before[1] = move.color === 'w' ? 'b' : 'w'
  const escapes = new Chess(before.join(' ')).moves({ verbose: true })
  const lost = escapes.find(m => !replies.some(reply => reply.to === m.to))
  const next = mateNext ? ' Sonraki hamlende matı ara.' : ''
  if (lost) return `${who} rakip şahın ${lost.to} karesine kaçmasını önle.` + next
  if (move.piece === 'k') {
    if (gap(square(move.to), pos.lone) < gap(pos.king, pos.lone))
      return 'Şahını rakip şaha bir adım yaklaştır.' + next
    return 'Şahını da oyuna kat. Rakip şahın hangi karelere kaçabileceğine bak.' + next
  }
  if (move.san.endsWith('+')) return name + ' şah çek. Rakip şah hangi karelere kaçabilir?' + next
  const what = pos.type === 'q' ? 'Vezirini' : 'Kaleni'
  if (gap(square(move.to), pos.king) === 1) return what + ' şahının koruduğu bir kareye taşı.' + next
  return what + ' rakip şahın alamayacağı bir kareye taşı.' + next
}

export function explain(game: Chess, move: Move, repeats = twiceSeen(game)) {
  const pos = ending(game)
  if (pos && !game.inCheck()) {
    const distance = evaluateMoves(pos, repeats)(move)
    if (distance > 0 && Number.isFinite(distance)) return explainEnding(pos, move, distance)
  }
  return search.explain(game, move, repeats)
}

// Sonuç tabloya girmiyorsa genel aramayı kullan. Yasal seçenekleri her
// zaman maçın kendi tahtasından al. Saldıran matı hızlandırır, tek kalan
// şah beraberlik arar veya kaybı olabildiğince geciktirir.
export function endingAdvice(game: Chess, repeats: string[], random: () => number): search.Advice | null {
  const pos = ending(game)
  if (!pos || game.isGameOver() || repeats.includes(positionKey(game.fen()))) return null
  let best = pos.attack ? Infinity : -Infinity
  const evaluate = evaluateMoves(pos, repeats)
  const choices: Move[] = []
  for (const move of game.moves({ verbose: true })) {
    const steps = evaluate(move)
    if (pos.attack ? steps < best : steps > best) {
      choices.length = 0
      best = steps
    }
    if (steps === best) choices.push(move)
  }
  if (!choices.length || (pos.attack && best === Infinity)) return null
  const choice = choices[Math.floor(random() * choices.length)]
  const why = best > 0 && Number.isFinite(best) && !game.inCheck()
    ? explainEnding(pos, choice, best) : search.explain(game, choice, repeats)
  return { code: choice.lan, why }
}

export function fallback(game: Chess) {
  return endingAdvice(game, twiceSeen(game), () => 0) ?? search.fallback(game)
}

export function suggest(game: Chess, level: Level, random = Math.random, budget?: number, repeats = twiceSeen(game)) {
  return endingAdvice(game, repeats, random) ?? search.suggest(game, level, random, budget, repeats)
}
