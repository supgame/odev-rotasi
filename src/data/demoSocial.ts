import type { MangalaGame, Seen, SocialRequest, SocialState } from '../student/socialTypes'
import { uuid } from './requestId'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const istanbulDay = (time: number) => new Date(time).toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' })

export interface DemoSocialStore {
  seen: Record<string, number>
  games: MangalaGame[]
  cooldowns: { host: string; guest: string; at: number }[]
  rewards?: { game: string; student: string; week: string }[]
  expired?: Record<string, string>
  transfers?: { game: string; winner: string; loser: string }[]
  fees: { game: string; student: string; paid: number }[]
}

interface Account { id: string }

export function newSocialStore(): DemoSocialStore {
  return { seen: {}, games: [], cooldowns: [], fees: [] }
}

function lastSeen(at: number, now: number): Seen {
  if (now - at <= 5 * MINUTE) return 'recent'
  if (istanbulDay(at) === istanbulDay(now)) return 'today'
  if (istanbulDay(at) === istanbulDay(now - DAY)) return 'yesterday'
  return 'older'
}

export function initialBoard() {
  return [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]
}

export interface MangalaMove {
  board: number[]
  lastPit: number
  capture: 'even' | 'empty' | null
  extraTurn: boolean
  finished: boolean
}

/** Taşları artan sırada dağıt. Rakibin hazinesi atlanır. */
export function mangalaMove(before: number[], host: boolean, pit: number): MangalaMove {
  const ownStore = host ? 6 : 13
  const opponentStore = host ? 13 : 6
  const ownStart = ownStore - 6
  const opponentStart = opponentStore - 6
  const owns = (index: number) => index >= ownStart && index < ownStore
  const opponentOwns = (index: number) => index >= opponentStart && index < opponentStore
  if (!Number.isInteger(pit) || !owns(pit) || before[pit] <= 0) throw new Error('HAMLE_GECERSIZ')

  const board = [...before]
  let remaining = board[pit]
  board[pit] = remaining > 1 ? 1 : 0
  remaining -= board[pit]
  let cursor = pit
  while (remaining > 0) {
    cursor = (cursor + 1) % 14
    if (cursor === opponentStore) continue
    board[cursor]++
    remaining--
  }
  let capture: MangalaMove['capture'] = null
  if (opponentOwns(cursor) && board[cursor] % 2 === 0) {
    capture = 'even'
    board[ownStore] += board[cursor]
    board[cursor] = 0
  } else if (owns(cursor) && board[cursor] === 1 && board[12 - cursor] > 0) {
    capture = 'empty'
    board[ownStore] += board[cursor] + board[12 - cursor]
    board[cursor] = board[12 - cursor] = 0
  }

  const ownEmpty = board.slice(ownStart, ownStore).every(n => n === 0)
  const opponentEmpty = board.slice(opponentStart, opponentStore).every(n => n === 0)
  const finished = ownEmpty || opponentEmpty
  if (finished) {
    // Kuyularını ilk boşaltan taraf, rakibin kuyularında kalan taşları da alır.
    const sweepStore = ownEmpty ? ownStore : opponentStore
    for (let index = 0; index < 14; index++) {
      if (index === 6 || index === 13) continue
      board[sweepStore] += board[index]
      board[index] = 0
    }
  }
  return { board, lastPit: cursor, capture, extraTurn: cursor === ownStore, finished }
}

const includesPlayer = (game: MangalaGame, id: string) => game.host === id || game.guest === id
const expiry = (now: number, duration: number) => new Date(now + duration).toISOString()

/** Demo DB bir sınıfa aittir. Sınıfın 3. ve 4. sınıf öğrencileri birlikte oynayabilir. */
export function demoSocial(
  store: DemoSocialStore,
  students: Account[],
  me: Account,
  request: SocialRequest,
  balance: (id: string) => number,
  now = Date.now(),
): SocialState {
  const ids = new Set(students.map(student => student.id))
  const transfers = store.transfers ??= []
  const expired = store.expired ??= {}
  store.games = store.games.filter(game => {
    if (!ids.has(game.host) || !ids.has(game.guest)) return false
    if (Date.parse(game.expires_at) > now) return true
    if (game.status === 'playing' && game.stake === 2) expired[game.host] = expired[game.guest] = game.id
    return false
  })
  // Eski oturumlar yeni kurala kendiliğinden geçmez.
  for (const g of store.games) g.stake ??= 0
  store.cooldowns = store.cooldowns.filter(entry => now - entry.at < 2 * MINUTE && ids.has(entry.host) && ids.has(entry.guest))
  store.fees = (store.fees ?? []).filter(fee => ids.has(fee.student))
  store.seen = Object.fromEntries(Object.entries(store.seen).filter(([id]) => ids.has(id)))
  const active = (id: string) => store.games.find(game => includesPlayer(game, id) && game.status !== 'finished')

  if (request.action === 'touch') store.seen[me.id] = now
  else if (request.action === 'invite') {
    if (request.target === me.id || !ids.has(request.target)) throw new Error('ARKADAS_YOK')
    if (active(me.id) || active(request.target)) throw new Error('OYUN_MESGUL')
    if (store.cooldowns.some(entry => entry.host === me.id && (now - entry.at < 30_000 || entry.guest === request.target)))
      throw new Error('DAVET_BEKLE')
    if (balance(me.id) < 2) throw new Error('YILDIZ_YETERSIZ')
    delete expired[me.id]
    delete expired[request.target]
    store.games.unshift({
      stake: 2,
      id: uuid(), host: me.id, guest: request.target, status: 'pending', board: initialBoard(),
      turn: me.id, version: 0, winner: null, reason: null, expires_at: expiry(now, 5 * MINUTE),
    })
  } else if (request.action !== 'state') {
    if (!('game' in request) || !['accept', 'decline', 'cancel', 'resign', 'move'].includes(request.action)) throw new Error('ISLEM_GECERSIZ')
    const game = store.games.find(item => item.id === request.game && includesPlayer(item, me.id))
    if (!game) throw new Error('OYUN_YOK')
    if (request.action === 'accept') {
      if (game.guest !== me.id || game.status !== 'pending') throw new Error('OYUN_YOK')
      if (game.stake !== 2) throw new Error('GUNCELLE')
      if (balance(me.id) < 2) throw new Error('YILDIZ_YETERSIZ')
      if (balance(game.host) < 2) throw new Error('OYUN_BASLAYAMADI')
      game.status = 'playing'
      game.turn = Math.random() < 0.5 ? game.host : game.guest
      game.version++
      game.expires_at = expiry(now, DAY)
    } else if (request.action === 'decline' || request.action === 'cancel') {
      const allowed = request.action === 'decline' ? game.guest : game.host
      if (game.status !== 'pending' || allowed !== me.id) throw new Error('OYUN_YOK')
      store.cooldowns.push({ host: game.host, guest: game.guest, at: now })
      store.games = store.games.filter(item => item !== game)
    } else if (request.action === 'resign') {
      if (game.status !== 'playing') throw new Error('OYUN_YOK')
      game.status = 'finished'
      game.reason = 'resign'
      game.winner = game.host === me.id ? game.guest : game.host
      game.version++
      game.expires_at = expiry(now, 5 * MINUTE)
    } else if (request.action === 'move') {
      if (game.status !== 'playing') throw new Error('OYUN_YOK')
      if (game.version !== request.version) throw new Error('OYUN_GUNCELLENDI')
      if (game.turn !== me.id) throw new Error('SIRA_SENDE_DEGIL')
      const result = mangalaMove(game.board, game.host === me.id, request.pit)
      game.board = result.board
      game.version++
      game.expires_at = expiry(now, DAY)
      if (result.finished) {
        game.status = 'finished'
        game.reason = 'complete'
        game.winner = game.board[6] === game.board[13] ? null : game.board[6] > game.board[13] ? game.host : game.guest
        game.expires_at = expiry(now, 5 * MINUTE)
      } else if (!result.extraTurn) game.turn = me.id === game.host ? game.guest : game.host
    }
    // Bitişte ayırma kalkar. Önceki ücretsiz maç ve beraberlik hareketsiz kalır.
    if (game.status === 'finished' && game.stake === 2) {
      const loser = game.winner === game.host ? game.guest : game.host
      // Yalnız kaybeden ödeme yapar. Kazananın geliri sonradan azalsa da kazancı geçerlidir.
      if (game.winner && balance(loser) >= game.stake) transfers.push({ game: game.id, winner: game.winner, loser })
      else if (balance(game.host) < game.stake || balance(game.guest) < game.stake) game.stake = 0
    }
  }

  const seen = Object.fromEntries(Object.entries(store.seen).filter(([id]) => id !== me.id)
    .map(([id, time]) => [id, lastSeen(time, now)]))
  const game = active(me.id) ?? store.games.find(game => includesPlayer(game, me.id))
  return { seen, stars: balance(me.id), game: game ?? null, expired_game: expired[me.id] ?? null }
}

/** Yalnız oynanmakta olan maçta, iki oyuncu için de 2 yıldızı ayır. */
export function gameBalance(store: DemoSocialStore | undefined, id: string, other: number, now = Date.now()) {
  const delta = (store?.transfers ?? []).reduce((sum, t) =>
    sum + (t.winner === id ? 2 : t.loser === id ? -2 : 0), 0)
  const held = store?.games.some(g => g.stake === 2 && g.status === 'playing' &&
    includesPlayer(g, id) && Date.parse(g.expires_at) > now)
  return Math.max(0, other + delta - (held ? 2 : 0))
}
