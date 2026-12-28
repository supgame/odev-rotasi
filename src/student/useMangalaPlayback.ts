import { useEffect, useState } from 'react'
import { mangalaMove, moveFrames, type Frame, type MangalaMove, type Step } from './mangalaRules'

export interface Position {
  board: number[]
  version: number
  hostTurn: boolean
  finished: boolean
  steps?: Step[]
  resigned?: boolean
  confirmedPit?: number
}

// Aynı güncellemede birkaç ek sıra gelebilir. Sıra belirsizse yalnızca
// tüm olası dizilerde aynı kuyular arasında aynı taşlar taşındığında oynat.
function transfers(moves: MangalaMove[]) {
  return moves.flatMap(move => move.steps.map(({ kind, from, to, count }) =>
    [kind, from, to, kind === 'sow' ? 1 : count].join('/'))).sort().join(',')
}

export function confirmedFrames(before: Position, after: Position): Frame[] {
  const delta = after.version - before.version
  if (delta < 1 || delta > 3 || before.finished || after.resigned) return []
  if (after.steps) return moveFrames(before.board, after.steps)

  const matches: MangalaMove[][] = []
  function search(board: number[], host: boolean, left: number, path: MangalaMove[]) {
    const start = host ? 0 : 7
    for (let pit = start; pit < start + 6; pit++) {
      if (!board[pit]) continue
      // Son hamle bizimse aynı sonucu veren başka bir kuyuyu seçme.
      if (left === 1 && after.confirmedPit !== undefined && pit !== after.confirmedPit) continue
      const move = mangalaMove(board, host, pit)
      const nextHost = move.finished || move.extraTurn ? host : !host
      if (left > 1) {
        if (!move.finished) search(move.board, nextHost, left - 1, [...path, move])
      } else if (move.finished === after.finished && nextHost === after.hostTurn &&
          move.board.every((n, i) => n === after.board[i])) {
        matches.push([...path, move])
      }
    }
  }
  search(before.board, before.hostTurn, delta, [])
  const [path, ...others] = matches
  if (!path || others.some(other => transfers(other) !== transfers(path))) return []
  return path.flatMap((move, index) => moveFrames(index ? path[index - 1].board : before.board, move.steps))
}

export function useMangalaPlayback(position: Position) {
  const [playback, setPlayback] = useState({ latest: position, frames: [] as Frame[] })
  const { latest, frames } = playback
  const frame = frames[0]
  if (latest.version !== position.version || latest.finished !== position.finished) {
    const incoming = typeof HTMLElement.prototype.animate === 'function' ? confirmedFrames(latest, position) : []
    // Rakip ek hamlesini hızlı oynarsa ilk hamlenin sonunu kesme.
    const reset = position.version <= latest.version || position.resigned
    const next = reset ? [] : [...frames, ...incoming]
    setPlayback({ latest: position, frames: next })
  }

  useEffect(() => {
    if (!frame) return
    const id = window.setTimeout(() => {
      setPlayback(current => current.frames[0] === frame
        ? { ...current, frames: current.frames.slice(1) }
        : current)
    }, frame.duration)
    return () => window.clearTimeout(id)
  }, [frame])
  return frame
}
