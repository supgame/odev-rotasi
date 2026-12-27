import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mateDistances } from '../src/chess/mateHistory.ts'
import { legalPosition, pieceAttacks, visitMoves } from '../src/chess/mateMoves.ts'

// Kaynak tabloda birleştirilen sekiz simetriyi burada gerçek yönleriyle aç.
// Tekrarları ekledikten sonra her konumun mat süresi, tüm yasal ardıllardan
// hesaplanan en kısa kazanca veya en uzun savunmaya eşit olmalı.
const stateCount = 64 ** 3 * 2
const encode = (king, piece, lone, attack) => (((king * 64 + piece) * 64 + lone) * 2) + Number(attack)

function verifyBellman(type, blocked, horizon) {
  const actual = mateDistances(type, blocked, horizon)
  const values = Float64Array.from({ length: stateCount }, (_, key) => actual(key))
  const cuts = new Set(blocked)
  let visited = 0
  for (let key = 0; key < stateCount; key++) {
    const king = Math.floor(key / 8192)
    const piece = Math.floor(key / 128) % 64
    const lone = Math.floor(key / 2) % 64
    const attack = key % 2 === 1
    if (!legalPosition(type, king, piece, lone, attack)) {
      assert.equal(values[key], Infinity, `Geçersiz ${type} ${key}`)
      continue
    }
    let count = 0
    let expected = attack ? Infinity : 0
    visitMoves(type, king, piece, lone, attack, (_from, _to, nextKing, nextPiece, nextLone) => {
      count++
      const child = nextPiece === null ? Infinity : values[encode(nextKing, nextPiece, nextLone, !attack)]
      expected = attack ? Math.min(expected, child) : Math.max(expected, child)
    })
    if (count === 0) {
      expected = !attack && pieceAttacks(type, king, piece, lone) ? 0 : Infinity
    } else {
      expected = cuts.has(key) || expected >= horizon ? Infinity : expected + 1
    }
    assert.equal(values[key], expected, `Mat süresi ${type} ${key}`)
    visited++
  }
  return visited
}

function seededPositions(type, count, limit, seed) {
  let state = seed
  const positions = new Set()
  const value = mateDistances(type, [], limit)
  while (positions.size < count) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const key = state >>> 13
    const distance = value(key)
    if (distance > 0 && distance <= limit) positions.add(key)
  }
  return [...positions]
}

test('tekrar ve 50 hamleyle güncellenen mat süreleri tüm yasal ardıllarla tutarlı', () => {
  const nearLimit = verifyBellman('q', [112414, 112431], 5)
  const queen = verifyBellman('q', seededPositions('q', 12, 15, 81), 30)
  const rook = verifyBellman('r', seededPositions('r', 20, 28, 198), 44)
  assert.equal(nearLimit, queen)
  assert.equal(queen + rook, 767564)
})
