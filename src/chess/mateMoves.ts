import { mateIndex } from './mateIndex.ts'

// Aynı kurallar çevrimdışı mat tablosu ve oyundaki tekrar hesabı için kullanılır.
type Heavy = 'r' | 'q'
type Visit = (from: number, to: number, king: number, piece: number | null, loneKing: number) => void

const orthogonal = [[0, 1], [0, -1], [1, 0], [-1, 0]]
const diagonals = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
const allDirections = [...orthogonal, ...diagonals]

const inside = (file: number, rank: number) => file >= 0 && file < 8 && rank >= 0 && rank < 8
const fileOf = (square: number) => square & 7
const rankOf = (square: number) => square >> 3
const squareAt = (file: number, rank: number) => rank * 8 + file

export const kingMoves = Array.from({ length: 64 }, (_, square) =>
  allDirections
    .map(([dx, dy]) => [fileOf(square) + dx, rankOf(square) + dy])
    .filter(([file, rank]) => inside(file, rank))
    .map(([file, rank]) => squareAt(file, rank)),
)

function touches(first: number, second: number) {
  return Math.abs(fileOf(first) - fileOf(second)) <= 1 &&
    Math.abs(rankOf(first) - rankOf(second)) <= 1
}

export function pieceAttacks(type: Heavy, king: number, piece: number, target: number) {
  const dx = fileOf(target) - fileOf(piece)
  const dy = rankOf(target) - rankOf(piece)
  if (dx && dy && (type === 'r' || Math.abs(dx) !== Math.abs(dy))) return false

  const step = squareAt(Math.sign(dx), Math.sign(dy))
  for (let square = piece + step; square !== target; square += step) {
    if (square === king) return false
  }
  return true
}

export function legalPosition(type: Heavy, king: number, piece: number, loneKing: number, attackerTurn: boolean) {
  return (type === 'r' || type === 'q') &&
    mateIndex(type, king, piece, loneKing, attackerTurn) >= 0 &&
    piece !== king && piece !== loneKing && !touches(king, loneKing) &&
    (!attackerTurn || !pieceAttacks(type, king, piece, loneKing))
}

export function visitMoves(
  type: Heavy, king: number, piece: number, loneKing: number, attackerTurn: boolean, visit: Visit,
) {
  if (attackerTurn) {
    for (const to of kingMoves[king]) {
      if (to !== piece && !touches(to, loneKing)) visit(king, to, to, piece, loneKing)
    }
    for (const [dx, dy] of type === 'r' ? orthogonal : allDirections) {
      let file = fileOf(piece) + dx
      let rank = rankOf(piece) + dy
      while (inside(file, rank)) {
        const to = squareAt(file, rank)
        if (to === king || to === loneKing) break
        visit(piece, to, king, to, loneKing)
        file += dx
        rank += dy
      }
    }
    return
  }

  for (const to of kingMoves[loneKing]) {
    if (touches(to, king)) continue
    if (to === piece) {
      visit(loneKing, to, king, null, to)
    } else if (!pieceAttacks(type, king, piece, to)) {
      visit(loneKing, to, king, piece, to)
    }
  }
}
