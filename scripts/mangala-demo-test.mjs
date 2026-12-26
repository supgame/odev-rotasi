import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const data = new Map()
const key = 'odevrotasi_demo_v1'
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: name => data.get(name) ?? null,
  setItem: (name, value) => data.set(name, value),
  removeItem: name => data.delete(name),
} })
let vite, api, mangalaMove, initialBoard, weekMonday, rankScores
before(async () => {
  vite = await createServer({ appType: 'custom', envFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null } })
  ;({ weekMonday, rankScores } = await vite.ssrLoadModule('/src/student/mangalaLeague.ts'))
  ;({ mockApi: api } = await vite.ssrLoadModule('/src/data/mock.ts'))
  ;({ mangalaMove, initialBoard } = await vite.ssrLoadModule('/src/data/demoSocial.ts'))
})
after(() => vite?.close())
const fails = (promise, code) => assert.rejects(promise, error => error.message === code)
const db = () => JSON.parse(data.get(key))
const persist = value => data.set(key, JSON.stringify(value))
const min = 60_000
const empty = () => Array(14).fill(0)
const move = (board, pit, host = true) => mangalaMove(board, host, pit)

async function demo() {
  data.clear()
  const { students } = await api.roster('DOGANLI')
  const people = Object.fromEntries(students.map(student => [student.display_name, student.id]))
  const login = id => api.login('DOGANLI', id, db().students.find(student => student.id === id).pin)
  const [ali, elif, ayse, mert] = await Promise.all([people.Ali, people.Elif, people.Ayşe, people.Mert].map(login))
  return { ...people, ali, elif, ayse, mert }
}
const state = token => api.social(token, { action: 'state' })
const fund = (id, stars) => {
  const saved = db()
  saved.students.find(student => student.id === id).stars_bonus = stars
  persist(saved)
}
const act = (token, action, game) => api.social(token, { action, game })
const invite = (token, target) => api.social(token, { action: 'invite', target })

test('Mangala taş dağıtma, tek taş, hazine, çift, karşı kuyu, rakip hazineyi atlama', () => {
  assert.deepEqual(initialBoard(), [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0])
  const board = initialBoard()
  const standard = move(board, 3)
  assert.deepEqual(standard.board, [4, 4, 4, 1, 5, 5, 1, 4, 4, 4, 4, 4, 4, 0])
  assert.equal(standard.extraTurn, true)
  assert.deepEqual(board, initialBoard())
  const single = initialBoard(); single[0] = 1
  assert.deepEqual(move(single, 0).board.slice(0, 2), [0, 5])
  const even = initialBoard(); even[5] = 3; even[7] = 3
  assert.equal(move(even, 5).board[7], 0)
  assert.equal(move(even, 5).board[6], 5)
  const capture = initialBoard(); capture[0] = 1; capture[1] = 0
  assert.equal(move(capture, 0).board[11], 0)
  assert.equal(move(capture, 0).board[6], 5)
  const wrap = initialBoard(); wrap[5] = 11
  assert.equal(move(wrap, 5).board[13], 0)
  assert.equal(move(wrap, 5).board[2], 5)
  const guestWrap = initialBoard(); guestWrap[12] = 11
  assert.equal(move(guestWrap, 12, false).board[6], 0)
  assert.equal(move(guestWrap, 12, false).board[9], 5)
  for (const pit of [-1, 1.5, 6, 7, 13]) assert.throws(() => move(board, pit), /HAMLE_GECERSIZ/)
  const emptyPit = initialBoard(); emptyPit[0] = 0
  assert.throws(() => move(emptyPit, 0), /HAMLE_GECERSIZ/)
})

test('kuyularını ilk boşaltan taraf kalan taşları toplar; iki taraf için simetrik', () => {
  for (const host of [true, false]) {
    const board = empty()
    board[host ? 5 : 12] = 1
    board[host ? 7 : 0] = 4
    board[6] = 20; board[13] = 23
    const result = move(board, host ? 5 : 12, host)
    assert.equal(result.finished, true)
    assert.ok(result.board.every((n, index) => index === 6 || index === 13 || n === 0))
    assert.equal(result.board[host ? 6 : 13], (host ? 20 : 23) + 5)
    assert.equal(result.board.reduce((a, b) => a + b), 48)
  }
  // Tam maçlar: iki taraf da hamle yapar ve 48 taş her adımda korunur.
  for (let n = 0; n < 20; n++) {
    let board = initialBoard(), host = n % 2 === 0, ended = false
    for (let turn = 0; turn < 500 && !ended; turn++) {
      const start = host ? 0 : 7
      const pits = Array.from({ length: 6 }, (_, i) => start + i).filter(i => board[i] > 0)
      const result = move(board, pits[(n + turn) % pits.length], host)
      board = result.board
      assert.equal(board.reduce((a, b) => a + b), 48)
      assert.ok(board.every(v => Number.isInteger(v) && v >= 0))
      if (!result.extraTurn) host = !host
      ended = result.finished
    }
    assert.equal(ended, true)
  }
})

test('demo etkinlik yalnız touch ile yazılır ve İstanbul günleriyle sınıflandırılır', async t => {
  const { ali, elif, ayse, Elif, Ayşe } = await demo()
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-23T20:50:00Z') })
  await fails(state('invalid'), 'OTURUM_YOK')
  await fails(api.social(ali, { action: 'unknown' }), 'ISLEM_GECERSIZ')
  assert.deepEqual((await state(ali)).seen, {})
  assert.deepEqual((await api.social(elif, { action: 'touch' })).seen, {})
  assert.deepEqual((await state(ali)).seen, { [Elif]: 'recent' })
  t.mock.timers.tick(5 * min + 1)
  assert.deepEqual((await state(ali)).seen, { [Elif]: 'today' })
  await api.social(ayse, { action: 'touch' })
  t.mock.timers.tick(7 * min) // İstanbul'da 24 Aralık, iki farklı sınıf düzeyi aynı sınıf kaydında.
  assert.deepEqual((await state(ali)).seen, { [Elif]: 'yesterday', [Ayşe]: 'yesterday' })
  t.mock.timers.tick(24 * 60 * min)
  assert.deepEqual((await state(ali)).seen, { [Elif]: 'older', [Ayşe]: 'older' })
})

test('ücretsiz davet ve kabul, sürüm, yetki, hamle, çekilme ve yeni maç', async t => {
  const { Ali, Elif, Mert, ali, elif, mert, ayse } = await demo()
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  await fails(invite(ali, 'yok'), 'ARKADAS_YOK')
  await fails(invite(ali, Ali), 'ARKADAS_YOK')
  const { game: pending } = await invite(ali, Elif)
  assert.deepEqual(pending.board, initialBoard())
  assert.equal(pending.status, 'pending')
  assert.equal((await state(ali)).stars, 0)
  assert.deepEqual((await state(elif)).game, pending)
  assert.equal((await state(mert)).game, null)
  await fails(invite(ali, Mert), 'OYUN_MESGUL')
  await fails(invite(mert, Ali), 'OYUN_MESGUL')
  await fails(act(ali, 'accept', pending.id), 'OYUN_YOK')
  await fails(act(ayse, 'accept', pending.id), 'OYUN_YOK')
  const goalBefore = (await api.home(ali)).goal.current
  const { game } = await act(elif, 'accept', pending.id)
  assert.equal(game.status, 'playing')
  assert.equal(game.version, 1)
  assert.equal((await api.home(ali)).me.stars, 0)
  assert.equal((await api.home(ali)).goal.current, goalBefore)
  assert.equal((await api.home(elif)).me.stars, 0)
  await fails(act(elif, 'accept', game.id), 'OYUN_YOK')
  assert.equal((await state(ali)).stars, 0)
  const hostTurn = game.turn === Ali
  const [playing, waiting] = hostTurn ? [ali, elif] : [elif, ali]
  const pit = hostTurn ? 0 : 7
  const request = { action: 'move', game: game.id, pit, version: game.version }
  await fails(api.social(waiting, request), 'SIRA_SENDE_DEGIL')
  await fails(api.social(playing, { ...request, pit: hostTurn ? 7 : 0 }), 'HAMLE_GECERSIZ')
  const { game: next } = await api.social(playing, request)
  assert.equal(next.version, 2)
  assert.deepEqual(next.board, move(initialBoard(), pit, hostTurn).board)
  await fails(api.social(playing, request), 'OYUN_GUNCELLENDI')
  const { game: end } = await act(ali, 'resign', game.id)
  assert.equal(end.status, 'finished')
  assert.equal(end.reason, 'resign')
  assert.deepEqual((await state(ali)).league.scores, [])
  assert.equal(end.winner, Elif)
  assert.equal((await state(elif)).stars, 0)
  const { game: newGame } = await invite(ali, Mert)
  assert.equal((await state(ali)).game.id, newGame.id)
  assert.equal((await state(elif)).game.id, end.id)
  t.mock.timers.tick(5 * min)
  assert.equal((await state(ali)).game, null)
  assert.equal((await state(elif)).game, null)
  assert.equal((await state(ali)).stars, 0)
})

test('ret/iptal sonrası yönlü davet bekleme süresi, davet ve hamle süresi', async t => {
  const { Ali, Elif, Mert, ali, elif } = await demo()
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  fund(Ali, 5); fund(Elif, 5)
  let { game } = await invite(ali, Elif)
  await act(elif, 'decline', game.id)
  await fails(invite(ali, Mert), 'DAVET_BEKLE')
  await fails(invite(ali, Elif), 'DAVET_BEKLE')
  ;({ game } = await invite(elif, Ali))
  await act(elif, 'cancel', game.id)
  t.mock.timers.tick(30_000)
  ;({ game } = await invite(ali, Mert))
  await act(ali, 'cancel', game.id)
  t.mock.timers.tick(90_000)
  ;({ game } = await invite(ali, Elif))
  t.mock.timers.tick(5 * min)
  await fails(act(elif, 'accept', game.id), 'OYUN_YOK')
  ;({ game } = await invite(ali, Elif))
  ;({ game } = await act(elif, 'accept', game.id))
  const hostTurn = game.turn === Ali
  t.mock.timers.tick(24 * 60 * min - min)
  ;({ game } = await api.social(hostTurn ? ali : elif, { action: 'move', game: game.id, pit: hostTurn ? 0 : 7, version: game.version }))
  t.mock.timers.tick(min)
  assert.equal((await state(ali)).game.id, game.id)
  t.mock.timers.tick(24 * 60 * min - min)
  assert.equal((await state(ali)).game, null)
  assert.equal((await state(ali)).stars, 5)
})

test('İstanbul pazartesisi, yıl geçişi ve paylaşılan sıra', () => {
  assert.equal(weekMonday(Date.parse('2026-12-27T20:59:59.999Z')), '2026-12-21')
  assert.equal(weekMonday(Date.parse('2026-12-27T21:00:00Z')), '2026-12-28')
  assert.equal(weekMonday(Date.parse('2027-01-01T12:00:00+03:00')), '2026-12-28')
  const input = [{ id: 'c', best: 19 }, { id: 'a', best: 32 }, { id: 'b', best: 32 }]
  assert.deepEqual(rankScores(input).map(x => [x.id, x.rank]), [['a', 1], ['b', 1], ['c', 3]])
  assert.equal(input[0].id, 'c')
  assert.deepEqual(rankScores([]), [])
})

test('gerçek demo teslimi, iki tarafın rekoru, haftalık özel ödül ve eski ücret', async t => {
  const { Ali, Elif, ali, elif } = await demo()
  const start = Date.parse('2026-12-27T20:45:00Z')
  t.mock.timers.enable({ apis: ['Date'], now: start })
  await state(ali)
  const seed = db()
  const hw = seed.assignments.find(a => a.grade === 3)
  hw.opens_at = new Date(start - 60_000).toISOString()
  hw.closes_at = new Date(start + 3600_000).toISOString()
  seed.social.fees.push({ game: 'old', student: Elif, paid: 2 })
  persist(seed)
  fund(Elif, 2)
  const finish = async own => {
    const { game } = await invite(ali, Elif)
    await act(elif, 'accept', game.id)
    const saved = db()
    Object.assign(saved.social.games[0], { turn: Ali, board: [0,0,0,0,0,1,own-2,1,0,0,0,0,0,48-own] })
    persist(saved)
    return await api.social(ali, { action: 'move', game: game.id, pit: 5, version: 1 })
  }
  assert.equal((await finish(12)).league.reward, 'homework')
  assert.equal((await state(elif)).stars, 0)
  const result = await api.submit(elif, hw.id, { q1: 1, q2: 0, q3: 1, q4: 0, q5: 0 })
  t.mock.timers.tick(1)
  assert.equal((await state(elif)).league.reward, 'ready')
  const goal = (await api.home(elif)).goal.current
  assert.equal((await finish(24)).game.winner, null)
  assert.equal((await state(elif)).league.reward, 'ready')
  const lost = await finish(20)
  assert.equal(lost.game.rewarded, false)
  assert.equal(lost.league.reward, 'homework')
  const won = await state(elif)
  assert.equal(won.game.rewarded, true)
  assert.equal(won.league.reward, 'earned')
  assert.equal(won.stars, result.stars_earned + 2)
  assert.equal((await api.home(elif)).goal.current, goal)
  assert.deepEqual(won.league.scores, [{ id: Elif, best: 36 }, { id: Ali, best: 24 }])
  await fails(api.social(ali, { action: 'move', game: lost.game.id, pit: 5, version: 1 }), 'OYUN_YOK')
  await finish(19)
  assert.equal((await state(elif)).game.rewarded, false)
  assert.equal((await state(elif)).stars, won.stars)
  t.mock.timers.tick(15 * min)
  assert.deepEqual((await state(elif)).league, { week: '2026-12-28', reward: 'homework', scores: [] })
  assert.equal((await api.home(elif)).me.stars, won.stars)
})
