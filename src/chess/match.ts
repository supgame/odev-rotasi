import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { uuid } from '../data/requestId.ts'

export const pieceName = { p: 'Piyon', r: 'Kale', n: 'At', b: 'Fil', q: 'Vezir', k: 'Şah' } as const
export const sideName = { w: 'Beyaz', b: 'Siyah' } as const
export type Level = 'easy' | 'steady' | 'strong'
export const rivals = {
  easy: { title: 'Çıtır', level: 'Kolay', desc: 'Yeni başlayanlar için sakin bir rakip.', animal: 'chick' },
  steady: { title: 'Fındık', level: 'Dengeli', desc: 'Taşlarını korur ve fırsatları kollar.', animal: 'rabbit' },
  strong: { title: 'Kıvılcım', level: 'Zorlu', desc: 'Birkaç hamle sonrasını hesaplar.', animal: 'lion' },
} as const

export type Mode = 'computer' | 'pair'
export interface Match {
  round?: string
  mode: Mode
  side: Color
  level: Level
  moves: string[]
}

/** Aynı ayar ve açılışla yeni bir maça başlansa da eski sekmeler ayırt edebilsin. */
export function newMatch({ mode, side, level }: Pick<Match, 'mode' | 'side' | 'level'>): Match {
  return { round: uuid(), mode, side: mode === 'pair' ? 'w' : side, level, moves: [] }
}

export type Aim = { from: Square; to: Square; promotion?: PieceSymbol }

const lan = /^[a-h][1-8][a-h][1-8][qrbn]?$/
export function target(code: string): Aim {
  if (!lan.test(code)) throw new Error('Geçersiz hamle')
  return { from: code.slice(0, 2) as Square, to: code.slice(2, 4) as Square, promotion: code[4] as PieceSymbol | undefined }
}

// Bir piyon hamlesi veya alıştan önceki konum artık tekrarlanamaz.
// chess.js'in FEN çıktısı, geçerken alma karesini yalnız yasal bir alış
// varsa yazar. Rok haklarıyla hamle sırasını koru, iki sayacı çıkar.
export const positionKey = (fen: string) => fen.split(' ', 4).join(' ')
export function twiceSeen(game: Chess) {
  const reversible = Number(game.fen().split(' ')[4])
  if (reversible < 7) return []
  const seen = new Set<string>()
  const twice = new Set<string>()
  // Sıradaki hamleden sonraki konumun sırası bugünkünün tersidir.
  // Bu nedenle yalnız geçmiş hamlelerin öncesine bakmak yeterli.
  for (const step of game.history({ verbose: true }).slice(-reversible)) {
    const key = positionKey(step.before)
    if (seen.has(key)) twice.add(key)
    else seen.add(key)
  }
  return [...twice]
}

// Başlangıçtan itibaren kur. Tek bir son konum, üç tekrarı ve geri almayı korumaz.
export function position(moves: readonly string[], fen?: string) {
  const game = new Chess(fen)
  const visits = new Map([[positionKey(game.fen()), 1]])
  let repetition = false
  for (const code of moves) {
    if (typeof code !== 'string' || repetition || game.isGameOver()) throw new Error('Hamle sırası geçersiz')
    const played = game.move(target(code))
    if (played.lan !== code) throw new Error('Kaydedilen hamle geçersiz')
    if (played.piece === 'p' || played.captured) visits.clear()
    const key = positionKey(played.after)
    const count = (visits.get(key) ?? 0) + 1
    visits.set(key, count)
    repetition = count >= 3
  }
  return game
}

export function undoCount(match: Match) {
  const { moves, side, mode } = match
  if (!moves.length) return 0
  if (mode === 'pair') return 1
  const lastHuman = (moves.length % 2 === 1 ? 'w' : 'b') === side
  return lastHuman ? 1 : moves.length > 1 ? 2 : 0
}

// Geri alma, aynı taş dizilimini başka bir ilerleme dalında yeniden açar.
// Oynanmadan önceki sekmenin gecikmiş hamlesi bu seçimi iptal edemez.
export function undoMatch(match: Match): Match {
  const count = undoCount(match)
  if (!count) return match
  return { ...newMatch(match), moves: match.moves.slice(0, -count) }
}

export function outcome(game: Chess) {
  if (game.isCheckmate()) {
    const winner: Color = game.turn() === 'w' ? 'b' : 'w'
    return { winner, title: `Şah mat! ${sideName[winner]} kazandı.`, why: 'Şah tehdit altında ve onu kurtaracak hamle kalmadı.' }
  }
  const draw = (why: string) => ({ title: 'Berabere!', why, winner: null })
  if (game.isStalemate()) return draw('Pat oldu. Şah tehdit altında değil ama sıradaki oyuncunun yapabileceği hamle yok.')
  if (game.isInsufficientMaterial()) return draw('Tahtadaki taşlar mat yapmak için yeterli değil.')
  if (game.isThreefoldRepetition() || twiceSeen(game).includes(positionKey(game.fen()))) return draw('Aynı konum üç kez oluştu. Bu oyunda maç burada biter.')
  if (game.isDrawByFiftyMoves()) return draw('İki taraf da 50 hamledir piyon sürmedi ve taş almadı. Bu oyunda maç burada biter.')
  return null
}

export const describeMove = (move: Move) => {
  const text = move.isKingsideCastle() ? 'Kısa rok' : move.isQueensideCastle() ? 'Uzun rok'
    : `${pieceName[move.piece]} ${move.from} ${move.captured ? '×' : '→'} ${move.to}`
  return text + (move.promotion ? ' · ' + pieceName[move.promotion] : '') +
    (move.isEnPassant() ? ' · Geçerken alma' : '') + (move.san.endsWith('#') ? ' · Mat' : move.san.endsWith('+') ? ' · Şah' : '')
}

export const guide: Record<PieceSymbol, string> = {
  p: 'Bir kare düz ileri gider. İlk adımında önü iki kare boşsa iki kare de gidebilir. Bir kare ileri çaprazındaki rakip taşı alır.',
  r: 'Yatay ya da dikey gider. Önüne bir taş çıkarsa üstünden atlayamaz.',
  n: 'İki kare bir yöne, bir kare yana sıçrar. Başka taşların üstünden atlayabilir.',
  b: 'Çapraz gider. Hep aynı renk karelerde kalır ve taşların üstünden atlayamaz.',
  q: 'Düz veya çapraz istediği kadar gider. Önüne çıkan taşın üstünden atlayamaz.',
  k: 'Her yöne bir kare gider. Rakibin tehdit ettiği bir kareye giremez.',
}

/** Rehberde çocuğun az önce yaptığı hareketi kendi sözleriyle tarif et. */
export function guideReply(move: Move) {
  if (move.piece !== 'p') return 'Oldu! ' + describeMove(move)
  if (move.captured) return 'Bir kare ileri çapraz gidip rakip piyonu aldın!'
  return Math.abs(Number(move.from[1]) - Number(move.to[1])) === 2
    ? 'İlk hamlende iki boş kare boyunca ilerledin!'
    : 'Piyonunu bir kare düz ileri götürdün!'
}

export function capturesChecker(game: Chess, move: Move) {
  if (!move.captured || !game.inCheck()) return false
  const king = game.findPiece({ type: 'k', color: game.turn() })[0]
  const attackers = game.attackers(king, game.turn() === 'w' ? 'b' : 'w')
  // Şah başka bir taşı alarak da kaçabilir. Geçerken almada ise alınan
  // taş hedef karede değil, piyonun yola çıktığı sıradadır.
  return attackers.includes(move.isEnPassant() ? (move.to[0] + move.from[1]) as Square : move.to)
}

export function checkHint(game: Chess) {
  if (!game.inCheck()) return ''
  const takesChecker = (m: Move) => capturesChecker(game, m)
  const legal = game.moves({ verbose: true })
  const responses = [
    legal.some(m => m.piece === 'k' && !takesChecker(m)) && 'güvenli bir kareye git',
    legal.some(takesChecker) && 'saldıran taşı al',
    legal.some(m => m.piece !== 'k' && !takesChecker(m)) && 'araya bir taş koy',
  ].filter(Boolean)
  if (!responses.length) return 'Şahını kurtaracak hamle kalmadı.'
  const last = responses.pop()
  return 'Şahını korumak için ' + (responses.length ? responses.join(', ') + ' veya ' : '') + last + '.'
}
