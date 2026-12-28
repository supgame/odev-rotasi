import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

let vite, initialBoard, mangalaMove, computerPit, moveFrames, confirmedFrames, MangalaBoard
before(async () => {
  vite = await createServer({ appType: 'custom', envFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null } })
  ;({ initialBoard, mangalaMove, computerPit, moveFrames } = await vite.ssrLoadModule('/src/student/mangalaRules.ts'))
  ;({ confirmedFrames } = await vite.ssrLoadModule('/src/student/useMangalaPlayback.ts'))
  ;({ MangalaBoard } = await vite.ssrLoadModule('/src/student/MangalaBoard.tsx'))
})
after(() => vite?.close())

const total = board => board.reduce((sum, count) => sum + count, 0)
const owns = (host, pit) => host ? pit >= 0 && pit <= 5 : pit >= 7 && pit <= 12
const store = host => host ? 6 : 13
const opponentStore = host => host ? 13 : 6
const nextPit = (pit, host) => {
  let next = (pit + 1) % 14
  if (next === opponentStore(host)) next = (next + 1) % 14
  return next
}

test('başlangıç tahtası iki taraf için 48 taş ve beklenen kuyuları içerir', () => {
  const board = initialBoard()
  assert.deepEqual(board, [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0])
  assert.equal(total(board), 48)
  assert.deepEqual(initialBoard(), board)
})

test('iki yönde tek taş, normal dağıtım ve hazineye son taş ekleyince ek hamle verir', () => {
  for (const host of [true, false]) {
    const ownStore = store(host)
    const one = Array(14).fill(0)
    one[host ? 0 : 7] = 1
    for (let i = host ? 1 : 8; i < (host ? 6 : 13); i++) one[i] = 1
    one[host ? 8 : 1] = 42
    const single = mangalaMove(one, host, host ? 0 : 7)
    assert.equal(single.board[host ? 0 : 7], 0)
    assert.equal(single.board[host ? 1 : 8], 2)
    assert.equal(single.extraTurn, false)
    assert.equal(total(single.board), 48)

    const spread = Array(14).fill(0)
    spread[host ? 0 : 7] = 7
    spread[host ? 8 : 1] = 41
    const result = mangalaMove(spread, host, host ? 0 : 7)
    assert.deepEqual(result.board.slice(host ? 1 : 8, host ? 6 : 13), [1, 1, 1, 1, 1])
    assert.equal(result.board[ownStore], 1)
    assert.equal(result.extraTurn, true)
    assert.equal(total(result.board), 48)
  }
})

test('iki yönde çift kuyuyu alma, boş kuyu karşısını alma ve son hamlede süpürme korunur', () => {
  for (const host of [true, false]) {
    const evenBoard = Array(14).fill(0)
    evenBoard[host ? 0 : 7] = 8
    evenBoard[host ? 7 : 0] = 1
    evenBoard[host ? 8 : 1] = 39
    const even = mangalaMove(evenBoard, host, host ? 0 : 7)
    assert.equal(even.capture, 'even')
    assert.equal(even.board[store(host)], 3)
    assert.equal(even.board[host ? 7 : 0], 0)
    assert.equal(total(even.board), 48)

    const emptyBoard = Array(14).fill(0)
    emptyBoard[host ? 0 : 7] = 2
    emptyBoard[host ? 11 : 4] = 3
    emptyBoard[host ? 7 : 0] = 43
    const empty = mangalaMove(emptyBoard, host, host ? 0 : 7)
    assert.equal(empty.capture, 'empty')
    assert.equal(empty.board[store(host)], 4)
    assert.equal(total(empty.board), 48)

    const finalBoard = Array(14).fill(0)
    finalBoard[host ? 5 : 12] = 1
    finalBoard[host ? 7 : 0] = 47
    const finished = { board: finalBoard, move: mangalaMove(finalBoard, host, host ? 5 : 12) }
    assert.equal(finished.move.finished, true)
    assert.equal(total(finished.move.board), 48)
    assert.ok(finished.move.steps.some(step => step.kind === 'sweep'))
  }
})

test('dağıtımda her adımın yönü, elde ve yerde kalan taş sayıları doğru', () => {
  for (const host of [true, false]) {
    const board = initialBoard()
    const pit = host ? 0 : 7
    const result = mangalaMove(board, host, pit)
    const sow = result.steps.filter(step => step.kind === 'sow')
    assert.equal(sow.length, board[pit] - 1)
    assert.equal(sow[0].from, pit)
    assert.equal(sow[0].count, board[pit] - 1)
    for (let i = 0; i < sow.length; i++) {
      assert.equal(sow[i].to, nextPit(i ? sow[i - 1].to : pit, host))
      assert.equal(sow[i].count, board[pit] - i - 1)
      if (i) assert.equal(sow[i].from, sow[i - 1].to)
    }
    const frames = moveFrames(board, result.steps)
    assert.equal(frames.length, result.steps.length * 2)
    for (const frame of frames) {
      assert.equal(total(frame.board) + (frame.flight?.count ?? 0), 48)
      assert.ok(frame.duration >= 0)
    }
    assert.deepEqual(frames.at(-1).board, result.board)
    assert.equal(frames.at(-1).flight, null)
    assert.equal(total(frames.at(-1).board), 48)
  }
})

test('bilgisayar geçerli, kendi tarafındaki dolu kuyuyu seçer; sabit rastgelelikle tam maç biter', () => {
  const opening = initialBoard()
  const openingPit = computerPit(opening, () => 0)
  assert.ok(owns(false, openingPit))
  assert.ok(opening[openingPit] > 0)

  // İki taraf da ilk dolu kuyuyu oynasın.
  let board = initialBoard()
  let hostTurn = true
  let turns = 0
  while (board.slice(0, 6).some(Boolean) && board.slice(7, 13).some(Boolean) && turns++ < 500) {
    const pit = hostTurn
      ? board.slice(0, 6).findIndex(count => count > 0)
      : computerPit(board, () => 0)
    const move = mangalaMove(board, hostTurn, pit)
    const frames = moveFrames(board, move.steps)
    for (const frame of frames) assert.equal(total(frame.board) + (frame.flight?.count ?? 0), 48)
    assert.deepEqual(frames.at(-1).board, move.board)
    assert.equal(total(move.board), 48)
    board = move.board
    if (!move.extraTurn || move.finished) hostTurn = !hostTurn
  }
  assert.ok(turns < 500, 'maç makul sayıda hamlede tamamlanmalı')
  assert.ok(board.slice(0, 6).every(count => count === 0) || board.slice(7, 13).every(count => count === 0))
  assert.equal(total(board), 48)
})

test('arkadaş maçında aynı yanıtla gelen iki doğrulanmış hamle sırayla gösterilir', () => {
  for (const hostTurn of [true, false]) {
    const start = { version: 1, hostTurn, board: initialBoard(), finished: false }
    const first = mangalaMove(start.board, hostTurn, hostTurn ? 3 : 10)
    const second = mangalaMove(first.board, hostTurn, hostTurn ? 0 : 7)
    const end = { version: 3, hostTurn: !hostTurn, board: second.board, finished: false }
    assert.deepEqual(confirmedFrames(start, end), [
      ...moveFrames(start.board, first.steps), ...moveFrames(first.board, second.steps),
    ])
    assert.deepEqual(confirmedFrames(start, { ...end, version: 5 }), [])
    assert.deepEqual(confirmedFrames(start, { ...end, resigned: true }), [])
    assert.deepEqual(confirmedFrames(start, { ...end, board: initialBoard() }), [])
  }
})

test('son taş, karşı kuyudan alma ve el sonu animasyonları sunucudaki sonuçla biter', () => {
  for (const [board, pit, from, to] of [
    [[1,0,4,4,4,4,7,4,4,4,4,4,4,0], 0, 11, 6],
    [[4,4,4,4,4,3,2,3,4,4,4,4,4,0], 5, 7, 6],
    [[0,0,0,0,0,1,26,2,4,0,0,0,0,15], 5, 8, 6],
  ]) {
    const start = { version: 5, hostTurn: true, board, finished: false }
    const move = mangalaMove(board, true, pit)
    const frames = confirmedFrames(start, {
      board: move.board, version: 6, hostTurn: move.finished || move.extraTurn, finished: move.finished,
    })
    assert.ok(frames.some(f => f.flight?.from === from && f.flight.to === to))
    assert.deepEqual(frames.at(-1).board, move.board)
    for (const f of frames) assert.equal(total(f.board) + (f.flight?.count ?? 0), 48)
  }
})

test('kalede 24, 25, 26 ve 48 taşın her biri çizilir', () => {
  for (const count of [24,25,26,48]) {
    const board = Array(14).fill(0)
    board[6] = count
    const html = renderToStaticMarkup(createElement(MangalaBoard, { board, host: true, enabled: false, flight: null, landed: null }))
    assert.equal(html.match(/class="mangala-board-pebble"/g).length, count)
  }
})

test('üst üste gelen iki ek sırada aynı taş aktarımları gerçekleşmişse iki kale girişi de görünür', () => {
  const before = { hostTurn: false, version: 22, finished: false, board: [1,5,0,2,0,3,15,0,0,1,3,3,1,14] }
  const after = { ...before, version: 24, board: [1,5,0,2,0,3,15,0,0,1,3,1,1,16] }
  const frames = confirmedFrames(before, after)
  assert.deepEqual(frames.filter(f => f.landed === 13).map(f => f.board[13]), [15, 16])
  assert.deepEqual(frames.at(-1).board, after.board)
})

test('aynı son konuma çıkan iki kuyu yalnız onaylanan hamlenin kendi yolunu gösterir', () => {
  const before = { version: 47, board: [0,0,0,3,1,0,14,1,0,0,0,0,0,29], hostTurn: true, finished: false }
  const end = { version: 48, board: [0,0,0,0,0,0,16,0,0,0,0,0,0,32], hostTurn: true, finished: true }
  assert.deepEqual(confirmedFrames(before, end), [])
  for (const confirmedPit of [3, 4]) {
    const frames = confirmedFrames(before, { ...end, confirmedPit })
    assert.equal(frames[0].flight.from, confirmedPit)
    assert.deepEqual(frames.at(-1).board, end.board)
  }
  assert.deepEqual(confirmedFrames(before, { ...end, confirmedPit: 0 }), [])
})
