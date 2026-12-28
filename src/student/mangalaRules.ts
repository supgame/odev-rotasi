export function initialBoard() {
  return [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]
}

export interface Step {
  from: number
  to: number
  count: number
  kind: 'sow' | 'capture' | 'sweep'
}

export type Flight = Step & { duration: number }

export interface MangalaMove {
  board: number[]
  lastPit: number
  capture: 'even' | 'empty' | null
  extraTurn: boolean
  finished: boolean
  steps: Step[]
}

/** İki oyuncu da artan indekslere dağıtır. Rakibin kalesi atlanır. */
export function mangalaMove(before: number[], host: boolean, pit: number): MangalaMove {
  const ownStore = host ? 6 : 13
  const opponentStore = host ? 13 : 6
  const owns = (index: number) => index >= ownStore - 6 && index < ownStore
  const opponentOwns = (index: number) => index >= opponentStore - 6 && index < opponentStore
  if (!Number.isInteger(pit) || !owns(pit) || before[pit] <= 0) throw new Error('HAMLE_GECERSIZ')

  const board = [...before]
  const steps: Step[] = []
  function collect(from: number, to: number, kind: 'capture' | 'sweep') {
    if (!board[from]) return
    steps.push({ from, to, count: board[from], kind })
    board[to] += board[from]
    board[from] = 0
  }

  let remaining = board[pit]
  board[pit] = remaining > 1 ? 1 : 0
  remaining -= board[pit]
  let cursor = pit
  while (remaining > 0) {
    const from = cursor
    cursor = (cursor + 1) % 14
    if (cursor === opponentStore) cursor = (cursor + 1) % 14
    steps.push({ from, to: cursor, count: remaining, kind: 'sow' })
    board[cursor]++
    remaining--
  }

  let capture: MangalaMove['capture'] = null
  if (opponentOwns(cursor) && board[cursor] % 2 === 0) {
    capture = 'even'
    collect(cursor, ownStore, 'capture')
  } else if (owns(cursor) && board[cursor] === 1 && board[12 - cursor] > 0) {
    capture = 'empty'
    collect(cursor, ownStore, 'capture')
    collect(12 - cursor, ownStore, 'capture')
  }

  const ownEmpty = board.slice(ownStore - 6, ownStore).every(n => n === 0)
  const opponentEmpty = board.slice(opponentStore - 6, opponentStore).every(n => n === 0)
  const finished = ownEmpty || opponentEmpty
  if (finished) {
    const sweepStore = ownEmpty ? ownStore : opponentStore
    for (let index = 0; index < 14; index++) {
      if (index !== 6 && index !== 13) collect(index, sweepStore, 'sweep')
    }
  }
  return { board, lastPit: cursor, capture, extraTurn: cursor === ownStore, finished, steps }
}

export interface Frame {
  board: number[]
  flight: Flight | null
  landed: number | null
  duration: number
}

/** Bir avuç taş kuyu kuyu ilerler. Yakalanan taşlar birlikte kaleye gider. */
export function moveFrames(before: number[], steps: Step[]): Frame[] {
  const board = [...before]
  const frames: Frame[] = []
  for (const [i, step] of steps.entries()) {
    const { from, to, kind, count } = step
    const sow = kind === 'sow'
    if (i === 0 || !sow) board[from] -= count
    const store = to === 6 || to === 13
    const duration = !sow ? 510 : store ? 425 : steps.length > 9 ? 240 : 335
    frames.push({ board: [...board], flight: { ...step, duration }, landed: null, duration })
    board[to] += sow ? 1 : count
    const collecting = sow && steps[i + 1]?.kind === 'capture'
    const pause = collecting ? 360 : store ? 245 : 130
    const held = sow && count > 1 ? { ...step, from: to, count: count - 1, duration: pause } : null
    frames.push({ board: [...board], flight: held, landed: to, duration: pause })
  }
  return frames
}

/** Çocuk bazen aynı başlangıçta farklı bir rakip hamlesi görsün. */
export function computerPit(board: number[], random = Math.random): number {
  const choices = [7, 8, 9, 10, 11, 12].filter(pit => board[pit] > 0)
  const weights = choices.map(pit => {
    const move = mangalaMove(board, false, pit)
    return 1 + (move.extraTurn ? 2 : 0) + Math.min(3, move.board[13] - board[13])
  })
  let pick = random() * weights.reduce((a, b) => a + b, 0)
  return choices.find((_, index) => (pick -= weights[index]) < 0) ?? choices[0]
}
