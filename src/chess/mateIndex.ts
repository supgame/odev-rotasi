// Kareler a1=0, b1=1, a2=8 düzeninde numaralanır.
export function mateIndex(
  type: 'r' | 'q',
  king: number,
  piece: number,
  loneKing: number,
  attackerTurn: boolean,
): number {
  if (
    !Number.isInteger(king) || king < 0 || king > 63 ||
    !Number.isInteger(piece) || piece < 0 || piece > 63 ||
    !Number.isInteger(loneKing) || loneKing < 0 || loneKing > 63
  ) return -1

  // Önce şahı a1–d4 çeyreğine, sonra a1–a4–d4 üçgenine yansıt.
  const reflectFiles = (king & 7) >= 4 ? 7 : 0
  const reflectRanks = (king >> 3) >= 4 ? 56 : 0
  const reflect = reflectFiles | reflectRanks
  const reflectedKing = king ^ reflect
  let kingFile = reflectedKing & 7
  let kingRank = reflectedKing >> 3
  let pieceSquare = piece ^ reflect
  let loneKingSquare = loneKing ^ reflect

  if (kingFile > kingRank) {
    const originalRank = kingRank
    kingRank = kingFile
    kingFile = originalRank
    pieceSquare = ((pieceSquare & 7) << 3) | (pieceSquare >> 3)
    loneKingSquare = ((loneKingSquare & 7) << 3) | (loneKingSquare >> 3)
  }

  const kingSlot = kingRank * (kingRank + 1) / 2 + kingFile
  const typeOffset = type === 'q' ? 10 : 0
  return (((typeOffset + kingSlot) * 64 + pieceSquare) * 64 + loneKingSquare) * 2 + Number(attackerTurn)
}
