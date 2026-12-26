import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const data = new Map()
const key = 'odevrotasi_demo_v2'
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: name => data.get(name) ?? null,
  setItem: (name, value) => data.set(name, value),
  removeItem: name => data.delete(name),
} })
let vite, api, mangalaMove, initialBoard
before(async () => {
  vite = await createServer({ appType: 'custom', envFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null } })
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

test('davet, kabulde ayırma, sürüm, yetki, hamle, vazgeçme ve yeni maç', async t => {
  const { Ali, Elif, Mert, ali, elif, mert, ayse } = await demo()
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  await fails(invite(ali, 'yok'), 'ARKADAS_YOK')
  await fails(invite(ali, Ali), 'ARKADAS_YOK')
  fund(Ali, 2); fund(Elif, 2)
  const { game: pending } = await invite(ali, Elif)
  assert.equal(pending.stake, 2)
  assert.deepEqual(pending.board, initialBoard())
  assert.equal(pending.status, 'pending')
  assert.equal((await state(ali)).stars, 2)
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
  assert.equal('league' in await state(ali), false)
  assert.equal(end.winner, Elif)
  assert.equal((await state(elif)).stars, 4)
  await fails(act(ali, 'resign', game.id), 'OYUN_YOK')
  await fails(invite(ali, Mert), 'YILDIZ_YETERSIZ')
  fund(Ali, 4)
  const { game: newGame } = await invite(ali, Mert)
  assert.equal((await state(ali)).game.id, newGame.id)
  assert.equal((await state(elif)).game.id, end.id)
  t.mock.timers.tick(5 * min)
  assert.equal((await state(ali)).game, null)
  assert.equal((await state(elif)).game, null)
  assert.equal((await state(ali)).stars, 2)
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
  assert.equal((await state(ali)).expired_game, game.id)
  assert.equal((await state(elif)).expired_game, game.id)
})

test('iki tarafın yıldızı kabulde kontrol edilir, ret ve iptal kesinti yapmaz', async () => {
  const { Ali, Elif, ali, elif } = await demo()
  fund(Ali, 1)
  await fails(invite(ali, Elif), 'YILDIZ_YETERSIZ')
  fund(Ali, 2)
  const { game } = await invite(ali, Elif)
  await fails(act(elif, 'accept', game.id), 'YILDIZ_YETERSIZ')
  fund(Elif, 2); fund(Ali, 1)
  await fails(act(elif, 'accept', game.id), 'OYUN_BASLAYAMADI')
  assert.equal((await state(elif)).game.status, 'pending')
  await act(elif, 'decline', game.id)
  assert.equal((await state(ali)).stars, 1)
  assert.equal((await state(elif)).stars, 2)
})

test('ödev ve hafta şartı yok, her maç net ±2, beraberlikte iade, geçmiş bakiye korunur', async t => {
  const { Ali, Elif, ali, elif } = await demo()
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  await api.social(ali, { action: 'touch' })
  const seed = db()
  seed.social.fees.push({ game: 'old', student: Elif, paid: 2 })
  seed.social.rewards = [{ game: 'older', student: Ali, week: '2026-12-21' }]
  persist(seed)
  fund(Elif, 6); fund(Ali, 2)
  const before = (await api.home(ali)).goal.current
  const balances = async () => [(await state(ali)).stars, (await state(elif)).stars]
  assert.deepEqual(await balances(), [4, 4])
  const finish = async own => {
    const { game } = await invite(ali, Elif)
    await act(elif, 'accept', game.id)
    const saved = db()
    Object.assign(saved.social.games[0], { turn: Ali, board: [0,0,0,0,0,1,own-2,1,0,0,0,0,0,48-own] })
    persist(saved)
    return api.social(ali, { action: 'move', game: game.id, pit: 5, version: 1 })
  }
  assert.equal((await finish(24)).game.winner, null)
  assert.deepEqual(await balances(), [4, 4])
  const lost = await finish(18)
  assert.equal(lost.game.winner, Elif)
  assert.deepEqual(await balances(), [2, 6])
  await fails(api.social(ali, { action: 'move', game: lost.game.id, pit: 5, version: 1 }), 'OYUN_YOK')
  assert.equal((await finish(33)).game.winner, Ali)
  assert.deepEqual(await balances(), [4, 4])
  await finish(30)
  t.mock.timers.tick(8 * 86400_000)
  assert.deepEqual(await balances(), [6, 2])
  assert.equal((await api.home(ali)).goal.current, before)
  assert.equal(db().social.transfers.length, 3)
  assert.equal(db().social.rewards.length, 1)
  assert.equal(db().social.scores, undefined)
  assert.equal('league' in await state(ali), false)
})

test('eski davetle kesinti yok, devam eden ücretsiz maç yıldızsız kapanır', async () => {
  const { Ali, Elif, ali, elif } = await demo()
  fund(Ali, 2); fund(Elif, 2)
  const { game } = await invite(ali, Elif)
  const old = db()
  delete old.social.games[0].stake
  persist(old)
  await fails(act(elif, 'accept', game.id), 'GUNCELLE')
  old.social.games[0].status = 'playing'
  persist(old)
  assert.equal((await state(ali)).game.stake, 0)
  assert.equal((await act(ali, 'resign', game.id)).stars, 2)
  assert.equal((await state(elif)).stars, 2)
})

test('aktif maçta yıldız kaynağı kalkarsa borç ya da karşılıksız kazanç yok', async () => {
  const { Ali, Elif, ali, elif } = await demo()
  fund(Ali, 2); fund(Elif, 2)
  const { game } = await invite(ali, Elif)
  await act(elif, 'accept', game.id)
  fund(Ali, 0)
  assert.equal((await state(ali)).stars, 0)
  const end = await act(ali, 'resign', game.id)
  assert.equal(end.game.stake, 0)
  assert.equal((await state(elif)).stars, 2)
  assert.deepEqual(db().social.transfers, [])
})

test('rakip silinince ana sayfa bir sonraki etkinlik sorgusunu beklemeden ayrılanı gösterir', async () => {
  const { Ali, Elif, ali, elif } = await demo()
  fund(Ali, 5); fund(Elif, 3)
  const { game } = await invite(ali, Elif)
  await act(elif, 'accept', game.id)
  assert.equal((await api.home(ali)).me.stars, 3)
  await api.tDeleteStudent(Elif)
  assert.equal((await api.home(ali)).me.stars, 5)
})

test('eski demo bir kez taşınır, eski sekme yıldızlı davet ve ayrılan bakiyeyi değiştiremez', async () => {
  const { Ali, Elif, ali, elif } = await demo()
  const legacy = 'odevrotasi_demo_v1'
  fund(Ali, 5); fund(Elif, 5)
  const old = db()
  old.tasks = [{ id: 'test-task', recipients: [] }]
  data.set(legacy, JSON.stringify(old))
  data.delete(key)
  const { game } = await invite(ali, Elif)
  assert.equal(data.has(legacy), false)
  assert.deepEqual(db().tasks, old.tasks)
  assert.deepEqual(db().students, old.students)
  data.set(legacy, JSON.stringify({ ...old, social: { games: [] } }))
  assert.equal(JSON.parse(data.get(legacy)).social.games.length, 0)
  assert.equal((await state(elif)).game.id, game.id)
  assert.equal((await act(elif, 'accept', game.id)).stars, 3)
  data.set(legacy, JSON.stringify({ ...old, purchases: [{ student_id: Ali, price_paid: 5 }] }))
  assert.equal((await state(ali)).stars, 3)
  const { resetDemo } = await vite.ssrLoadModule('/src/data/mock.ts')
  resetDemo()
  assert.equal(data.has(legacy) || data.has(key), false)
})

test('canlı bağdaştırıcı bütün Mangala işlemlerini yeni sürümle gönderir', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.match(String(url), /\/rpc\/student_social$/)
    calls.push(JSON.parse(init.body))
    return Response.json({ seen: {}, stars: 4, game: null })
  })
  const { makeSupabaseApi } = await vite.ssrLoadModule('/src/data/supabaseApi.ts')
  const live = makeSupabaseApi('https://test.invalid', 'anon', 'TEST')
  for (const r of [{ action: 'state' }, { action: 'touch' }, { action: 'invite', target: 'b' },
    ...['accept', 'decline', 'cancel', 'resign'].map(action => ({ action, game: 'g' })),
    { action: 'move', game: 'g', pit: 0, version: 1 }]) await live.social('a', r)
  assert.deepEqual(calls.map(c => c.p_action), ['state2', 'touch2', 'invite2', 'accept2', 'decline2', 'cancel2', 'resign2', 'move2'])
  assert.equal(calls[2].p_target, 'b')
  assert.deepEqual(calls.at(-1), { p_token: 'a', p_action: 'move2', p_target: null, p_game: 'g', p_pit: 0, p_version: 1 })
})

test('iki sekmede kabul ile alışveriş ve durum ile pes etme aynı kilidi alır', async t => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'window')
  t.after(() => { if (old) Object.defineProperty(globalThis, 'window', old); else delete globalThis.window })
  // İki bağımsız istemci aynı tarayıcının Web Locks kuyruğunu paylaşır.
  const names = []
  let queue = Promise.resolve()
  const request = (name, job) => {
    names.push(name)
    const result = queue.then(job)
    queue = result.catch(() => {})
    return result
  }
  Object.defineProperty(globalThis, 'window', { value: { navigator: { locks: { request } } }, configurable: true })
  const other = (await vite.ssrLoadModule('/src/data/mock.ts?second-tab')).mockApi
  const item = (await api.shop()).find(x => x.price >= 2)
  for (const first of ['buy', 'accept']) {
    const { Ali, Elif, ali, elif } = await demo()
    fund(Ali, item.price); fund(Elif, 2)
    const { game } = await invite(ali, Elif)
    const buy = () => api.buy(ali, item.id, item.price)
    const accept = () => other.social(elif, { action: 'accept', game: game.id })
    names.length = 0
    const results = await Promise.allSettled(first === 'buy' ? [buy(), accept()] : [accept(), buy()])
    assert.deepEqual(names, [key, key])
    assert.equal(results[0].status, 'fulfilled')
    assert.equal(results[1].reason.message, first === 'buy' ? 'OYUN_BASLAYAMADI' : 'YETERSIZ_YILDIZ')
    assert.equal(db().purchases.some(p => p.item_id === item.id), first === 'buy')
    if (first === 'accept') {
      names.length = 0
      await Promise.all([state(ali), other.social(elif, { action: 'resign', game: game.id }), state(ali)])
      assert.deepEqual(names, [key, key, key])
      assert.equal(db().social.games[0].status, 'finished')
      assert.equal(db().social.transfers.length, 1)
      assert.equal((await state(ali)).stars, item.price + 2)
      assert.equal((await state(elif)).stars, 0)
    }
  }
})

test('kazananın eski yıldızları geri alınsa da kaybedenin iki yıldızı aktarılır', async () => {
  const { Ali, Elif, ali, elif } = await demo()
  fund(Ali, 10); fund(Elif, 10)
  const { game } = await invite(ali, Elif)
  await act(elif, 'accept', game.id)
  fund(Ali, 0)
  const end = await act(elif, 'resign', game.id)
  assert.equal(end.game.stake, 2)
  assert.equal(end.stars, 8)
  assert.equal((await state(ali)).stars, 2)
  assert.deepEqual(db().social.transfers, [{ game: game.id, winner: Ali, loser: Elif }])
})

test('önceki demodaki bireysel teslimin dosyası taşındıktan sonra okunur ve silinir', async t => {
  const { Ali } = await demo()
  const media = 'data:audio/webm;base64,YQ=='
  const expiresAt = Date.now() + 60_000
  const old = db()
  old.teacher = true
  old.tasks = [{ id: 'eski', kind: 'audio', recipients: [{
    student_id: Ali, submitted_at: new Date().toISOString(), expires_at: new Date(expiresAt).toISOString(),
  }] }]
  data.set('odevrotasi_demo_v1', JSON.stringify(old))
  data.delete(key)
  const files = new Map([['odevrotasi_demo_v1_task_eski_' + Ali, { media, expiresAt }]])
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB')
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'indexedDB', previous)
    else delete globalThis.indexedDB
  })
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: {
    open() {
      const request = { result: {
        close() {},
        transaction() {
          const tx = { objectStore: () => ({
            get: id => ({ result: files.get(id) }),
            delete: id => ({ result: files.delete(id) }),
          }) }
          queueMicrotask(() => tx.oncomplete())
          return tx
        },
      } }
      queueMicrotask(() => request.onsuccess())
      return request
    },
  } })
  assert.equal(await api.tTaskMedia('eski', Ali), media)
  assert.ok(data.has(key))
  await api.tDeleteTask('eski')
  assert.equal(files.size, 0)
  await fails(api.tTaskMedia('eski', Ali), 'MEDYA_YOK')
})

test('iki demo kopyası kotaya sığmıyorsa eski kayıt korunur, boş yer açılınca taşınır', async t => {
  const { Ali, Elif, ali } = await demo()
  fund(Ali, 5)
  const legacy = 'odevrotasi_demo_v1'
  const old = db()
  old.teacher = true
  data.set(legacy, JSON.stringify(old))
  data.delete(key)
  let limit = legacy.length + data.get(legacy).length + 32
  t.mock.method(globalThis.localStorage, 'setItem', (k, v) => {
    const size = [...data].reduce((sum, [name, value]) => name === k ? sum : sum + name.length + value.length, 0)
    if (size + k.length + v.length > limit) throw new DOMException('Kota', 'QuotaExceededError')
    data.set(k, v)
  })
  const name = 'A'.repeat(old.cls.name.length)
  await api.tSaveClass({ name })
  assert.equal((await api.tClass()).name, name)
  assert.equal(data.has(key), false)
  const saved = data.get(legacy)
  await assert.rejects(api.tSaveClass({ name: 'X'.repeat(128) }), /Deneme kaydedilemedi/)
  await fails(invite(ali, Elif), 'DEMO_DEPOLAMA')
  assert.equal(data.get(legacy), saved)
  limit = Infinity
  assert.equal((await api.tClass()).name, name)
  assert.equal(data.has(legacy), false)
  assert.equal(db().cls.name, name)
  assert.equal((await invite(ali, Elif)).game.stake, 2)
})

test('kota v2 kopyasına yetmezken önceki ücretsiz maçta hamle ve pes mümkündür', async t => {
  const { Ali, Elif, ali, elif } = await demo()
  fund(Ali, 5); fund(Elif, 5)
  const { game } = await invite(ali, Elif)
  await act(elif, 'accept', game.id)
  const old = db()
  delete old.social.games[0].stake
  old.social.games[0].turn = Ali
  const legacy = 'odevrotasi_demo_v1'
  data.set(legacy, JSON.stringify(old))
  data.delete(key)
  const limit = legacy.length + data.get(legacy).length + 256
  t.mock.method(globalThis.localStorage, 'setItem', (k, v) => {
    const size = [...data].reduce((sum, [name, value]) => name === k ? sum : sum + name.length + value.length, 0)
    if (size + k.length + v.length > limit) throw new DOMException('Kota', 'QuotaExceededError')
    data.set(k, v)
  })
  const moved = await api.social(ali, { action: 'move', game: game.id, pit: 0, version: 1 })
  assert.equal(moved.game.version, 2)
  assert.equal(moved.game.stake, 0)
  const end = await act(elif, 'resign', game.id)
  assert.equal(end.game.winner, Ali)
  assert.equal(end.stars, 5)
  assert.equal((await state(ali)).stars, 5)
  assert.equal(data.has(key), false)
  await fails(invite(ali, Elif), 'DEMO_DEPOLAMA')
})

for (const version of ['v1', 'v2']) test('bozuk deneme kaydı açılabilir ve sıfırlanabilir • ' + version, async () => {
  const { resetDemo } = await vite.ssrLoadModule('/src/data/mock.ts')
  data.clear()
  data.set('odevrotasi_demo_' + version, '{?')
  assert.ok((await api.roster('DOGANLI')).students.length)
  data.clear()
  data.set('odevrotasi_demo_' + version, '{?')
  resetDemo()
  assert.equal(data.size, 0)
})

test('bozuk v2 ile sağlam v1 birlikteyse sınıf kurtarılır, eski oturumlar açılmaz', async () => {
  const { ali } = await demo()
  const original = db()
  original.teacher = true
  data.set('odevrotasi_demo_v1', JSON.stringify(original))
  data.set(key, '{?')
  const roster = await api.roster('DOGANLI')
  assert.deepEqual(roster.students.map(s => s.id).sort(), original.students.map(s => s.id).sort())
  assert.equal(db().teacher, false)
  assert.deepEqual(db().sessions, {})
  await fails(state(ali), 'OTURUM_YOK')
  assert.equal(data.has('odevrotasi_demo_v1'), false)
})

test('geçersiz görev listesi iki kayıt sürümünün sıfırlanmasını engellemez', async () => {
  const { resetDemo } = await vite.ssrLoadModule('/src/data/mock.ts')
  data.clear()
  data.set(key, JSON.stringify({ students: [], tasks: {} }))
  data.set('odevrotasi_demo_v1', JSON.stringify({ students: [], tasks: [null, { recipients: {} }] }))
  resetDemo()
  assert.equal(data.size, 0)
})

for (const [broken, full] of [['{?', false], ['{"students":[],"tasks":[]}', false], ['{'.repeat(1024), true]])
test('tek kopyalık alanda bozuk yeni kayıttan eski sınıfa güvenli dönüş • ' + (full ? 'tam kota' : broken), async t => {
  const { Ali, ali } = await demo()
  const legacy = 'odevrotasi_demo_v1'
  const old = db()
  old.teacher = true
  if (full) old.sessions = {}
  data.set(legacy, JSON.stringify(old))
  data.set(key, broken)
  const limit = legacy.length + data.get(legacy).length + (full ? key.length + broken.length : 512)
  t.mock.method(globalThis.localStorage, 'setItem', (k, v) => {
    const size = [...data].reduce((sum, [name, value]) => name === k ? sum : sum + name.length + value.length, 0)
    if (size + k.length + v.length > limit) throw new DOMException('Kota', 'QuotaExceededError')
    data.set(k, v)
  })
  assert.ok((await api.roster('DOGANLI')).students.some(s => s.id === Ali))
  assert.equal(data.has(key), false)
  assert.equal(await api.teacherIsIn(), false)
  await fails(state(ali), 'OTURUM_YOK')
  const token = await api.login('DOGANLI', Ali, old.students.find(s => s.id === Ali).pin)
  assert.equal((await api.home(token)).me.id, Ali)
  await fails(state(ali), 'OTURUM_YOK')
})

test('tam kota ve tek karakter bozuk v2 ile eski eksik PIN, oturumlar kapandıktan sonra yenilenir', async t => {
  const { Ali } = await demo()
  const legacy = 'odevrotasi_demo_v1'
  const original = db()
  original.sessions = {}
  original.teacher = true
  original.students.find(s => s.id === Ali).pin = null
  data.set(legacy, JSON.stringify(original))
  data.set(key, '{')
  const limit = legacy.length + data.get(legacy).length + key.length + 1
  t.mock.method(globalThis.localStorage, 'setItem', (k, v) => {
    const size = [...data].reduce((sum, [name, value]) => name === k ? sum : sum + name.length + value.length, 0)
    if (size + k.length + v.length > limit) throw new DOMException('Kota', 'QuotaExceededError')
    data.set(k, v)
  })
  const first = await api.roster('DOGANLI')
  assert.ok(first.students.find(s => s.id === Ali).has_pin)
  const saved = JSON.parse(data.get(legacy))
  const pin = saved.students.find(s => s.id === Ali).pin
  assert.match(pin, /^[1-9][0-9]{4}$/)
  assert.equal(saved.teacher, false)
  assert.deepEqual(saved.sessions, {})
  assert.equal(data.has(key), false)
  assert.equal((await api.tStudents()).find(s => s.id === Ali).pin, pin)
})
