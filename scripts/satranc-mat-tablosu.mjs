import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { mateIndex } from '../src/chess/mateIndex.ts'
import { legalPosition, pieceAttacks, visitMoves } from '../src/chess/mateMoves.ts'

const kingSquares = [0, 8, 9, 16, 17, 18, 24, 25, 26, 27]
const stateCount = 2 * kingSquares.length * 64 * 64 * 2
const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const invalid = -2
const draw = -1

const fileOf = square => square & 7
const rankOf = square => square >> 3
const squareAt = (file, rank) => rank * 8 + file
const squareName = square => String.fromCharCode(97 + fileOf(square)) + (rankOf(square) + 1)
const squareNumber = name => squareAt(name.charCodeAt(0) - 97, Number(name[1]) - 1)

const symmetries = [false, true].flatMap(swap =>
  [false, true].flatMap(flipFile =>
    [false, true].map(flipRank =>
      Array.from({ length: 64 }, (_, square) => {
        const file = swap ? rankOf(square) : fileOf(square)
        const rank = swap ? fileOf(square) : rankOf(square)
        return squareAt(flipFile ? 7 - file : file, flipRank ? 7 - rank : rank)
      }),
    ),
  ),
)

export function mateSteps(type, king, piece, loneKing, attackerTurn) {
  if (!legalPosition(type, king, piece, loneKing, attackerTurn)) return null

  const codes = []
  visitMoves(type, king, piece, loneKing, attackerTurn, (from, to) => {
    codes.push(squareName(from) + squareName(to))
  })
  return { check: !attackerTurn && pieceAttacks(type, king, piece, loneKing), codes }
}

function forEachState(visit) {
  for (const type of ['r', 'q']) {
    for (const king of kingSquares) {
      for (let piece = 0; piece < 64; piece += 1) {
        for (let loneKing = 0; loneKing < 64; loneKing += 1) {
          for (const attackerTurn of [false, true]) {
            const key = mateIndex(type, king, piece, loneKing, attackerTurn)
            if (legalPosition(type, king, piece, loneKing, attackerTurn)) {
              visit(key, type, king, piece, loneKing, attackerTurn)
            }
          }
        }
      }
    }
  }
}

function solve() {
  const distances = new Int8Array(stateCount).fill(invalid)
  const remaining = new Uint8Array(stateCount)
  const queue = new Int32Array(stateCount)
  let queued = 0

  // Önce gelen kenarların sayısını bul. İkinci taramada öncülleri kesintisiz bir dizide tut.
  const predecessorStarts = new Int32Array(stateCount + 1)
  forEachState((key, type, king, piece, loneKing, attackerTurn) => {
    assert.equal(distances[key], invalid)
    distances[key] = draw
    visitMoves(type, king, piece, loneKing, attackerTurn, (_from, _to, nextKing, nextPiece, nextLoneKing) => {
      remaining[key] += 1
      if (nextPiece !== null) {
        const successor = mateIndex(type, nextKing, nextPiece, nextLoneKing, !attackerTurn)
        predecessorStarts[successor + 1] += 1
      }
    })

    if (!attackerTurn && remaining[key] === 0 && pieceAttacks(type, king, piece, loneKing)) {
      distances[key] = 0
      queue[queued++] = key
    }
  })

  for (let key = 0; key < stateCount; key += 1) {
    predecessorStarts[key + 1] += predecessorStarts[key]
  }

  const predecessors = new Int32Array(predecessorStarts[stateCount])
  const offsets = predecessorStarts.slice(0, stateCount)
  forEachState((key, type, king, piece, loneKing, attackerTurn) => {
    visitMoves(type, king, piece, loneKing, attackerTurn, (_from, _to, nextKing, nextPiece, nextLoneKing) => {
      if (nextPiece === null) return
      const successor = mateIndex(type, nextKing, nextPiece, nextLoneKing, !attackerTurn)
      assert.notEqual(distances[successor], invalid)
      predecessors[offsets[successor]++] = key
    })
  })

  // Kuyruk kısa uzaklıktan başlar. Güçlü taraf ilk kazanan çocuğu seçebilir.
  // Savunan tarafın kaybı ancak son kurtuluş hamlesi elenince kesinleşir.
  for (let next = 0; next < queued; next += 1) {
    const successor = queue[next]
    const distance = distances[successor] + 1
    for (let edge = predecessorStarts[successor]; edge < predecessorStarts[successor + 1]; edge += 1) {
      const predecessor = predecessors[edge]
      if (distances[predecessor] !== draw) continue
      const attackerTurn = (predecessor & 1) === 1
      if (!attackerTurn && --remaining[predecessor] !== 0) continue
      assert.ok(distance < alphabet.length)
      distances[predecessor] = distance
      queue[queued++] = predecessor
    }
  }

  return distances
}

function testMoves() {
  const steps = (type, king, piece, loneKing, attackerTurn) =>
    mateSteps(type, squareNumber(king), squareNumber(piece), squareNumber(loneKing), attackerTurn)
  assert.equal(steps('r', 'e2', 'e2', 'e6', true), null)
  assert.equal(steps('r', 'e2', 'a1', 'e3', false), null)
  assert.equal(steps('r', 'e2', 'a6', 'e6', true), null)
  assert.equal(steps('q', 'e2', 'a2', 'h2', true)?.check, false)

  const rook = steps('r', 'a3', 'a1', 'e6', true)
  assert.deepEqual(rook.codes.filter(code => code.startsWith('a1')).sort(),
    ['a1a2', 'a1b1', 'a1c1', 'a1d1', 'a1e1', 'a1f1', 'a1g1', 'a1h1'])
  assert.deepEqual(steps('r', 'c5', 'h6', 'h8', false), { check: true, codes: ['h8g8', 'h8g7'] })

  const queen = steps('q', 'c3', 'a1', 'e6', true)
  assert.ok(queen.codes.includes('a1b2'))
  assert.ok(!queen.codes.includes('a1d4'))
  assert.ok(!queen.codes.includes('a1h2'))

  const capture = steps('r', 'a1', 'h7', 'h8', false)
  assert.deepEqual(capture, { check: true, codes: ['h8h7', 'h8g8'] })
  assert.deepEqual(steps('q', 'f6', 'g7', 'h8', false), { check: true, codes: [] })
  assert.deepEqual(steps('q', 'f7', 'g6', 'h8', false), { check: false, codes: [] })
}

function verify(distances) {
  const distance = (type, king, piece, loneKing, attackerTurn) =>
    distances[mateIndex(type, squareNumber(king), squareNumber(piece), squareNumber(loneKing), attackerTurn)]

  assert.equal(distance('r', 'e2', 'a1', 'e6', true), 25)
  assert.equal(distance('q', 'e2', 'a1', 'e6', true), 15)
  assert.equal(distance('q', 'e5', 'g5', 'h7', true), 3)
  assert.equal(distance('q', 'f6', 'g7', 'h8', false), 0)
  assert.equal(distance('q', 'f7', 'g6', 'h8', false), draw)
  assert.equal(distance('r', 'a1', 'h7', 'h8', false), draw)

  forEachState((key, type, king, piece, loneKing, attackerTurn) => {
    for (const transform of symmetries) {
      const reflected = mateIndex(type, transform[king], transform[piece], transform[loneKing], attackerTurn)
      assert.equal(distances[reflected], distances[key])
    }

    let bestWin = Infinity
    let longestDefense = draw
    let hasDraw = false
    visitMoves(type, king, piece, loneKing, attackerTurn, (_from, _to, nextKing, nextPiece, nextLoneKing) => {
      const child = nextPiece === null ? draw : distances[mateIndex(type, nextKing, nextPiece, nextLoneKing, !attackerTurn)]
      if (child === draw) {
        hasDraw = true
      } else {
        bestWin = Math.min(bestWin, child)
        longestDefense = Math.max(longestDefense, child)
      }
    })

    if (attackerTurn) {
      assert.equal(distances[key], bestWin === Infinity ? draw : bestWin + 1, `Konum ${key}`)
    } else if (longestDefense >= 0 && !hasDraw) {
      assert.equal(distances[key], longestDefense + 1, `Konum ${key}`)
    } else {
      const checkmate = !hasDraw && pieceAttacks(type, king, piece, loneKing)
      assert.equal(distances[key], checkmate ? 0 : draw, `Konum ${key}`)
    }
  })
}

function compile(distances) {
  const encoded = Array.from(distances, distance => {
    if (distance === draw) return '-'
    if (distance === invalid) return '_'
    return alphabet[distance]
  }).join('')
  const lines = encoded.match(/.{1,90}/g)
  return '// node scripts/satranc-mat-tablosu.mjs\nexport const mateData: string =\n' +
    lines.map(line => `  '${line}'`).join(' +\n') + '\n'
}

function main() {
  const mode = process.argv[2]
  assert.ok(process.argv.length <= 3 && (mode === undefined || mode === '--check'),
    'Kullanım: node scripts/satranc-mat-tablosu.mjs [--check]')
  testMoves()
  const distances = solve()
  verify(distances)

  const target = new URL('../src/chess/mateData.ts', import.meta.url)
  const expected = compile(distances)
  if (mode === '--check') {
    if (readFileSync(target, 'utf8') !== expected) {
      throw new Error('Mat tablosu güncel değil. Yeniden üretmek için --check olmadan çalıştırın.')
    }
  } else {
    writeFileSync(target, expected)
  }
  console.log(`Mat tablosu: ${distances.length} konum, ${Buffer.byteLength(expected)} bayt`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
