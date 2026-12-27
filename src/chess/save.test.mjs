import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lessons } from './lessons.ts'
import { dailyCompletionDay, dailyIndex, dailyRefreshDelay, dailyVisitAt, istanbulDay, notebookStore, saveFeedback, untilMidnight } from './save.ts'

function shelf(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem(key) { return data.has(key) ? data.get(key) : null },
    setItem(key, value) { data.set(key, String(value)) },
  }
}

function fakeLocks() {
  const queues = new Map()
  const active = new Set()
  const calls = []
  return {
    calls, active,
    request(key, run) {
      calls.push(key)
      const result = (queues.get(key) ?? Promise.resolve()).then(async () => {
        assert.equal(active.has(key), false)
        active.add(key)
        try { return await run() } finally { active.delete(key) }
      })
      queues.set(key, result.catch(() => {}))
      return result
    },
  }
}

test('öğrenci kayıtları ve öğretmen önizlemesi birbirinden yalıtılır', async () => {
  const local = shelf()
  globalThis.window = { localStorage: local, navigator: { locks: fakeLocks() } }
  try {
    const alice = notebookStore('alice')
    const bob = notebookStore('bob')
    const previewShelf = shelf()
    const preview = notebookStore('alice', previewShelf)
    assert.equal((await alice.update({ badges: ['at'], sound: false }, alice.read())).status, 'saved')
    assert.deepEqual(alice.read().badges, ['at'])
    assert.deepEqual(bob.read(), { badges: [], sound: true })
    assert.equal((await preview.update({ badges: ['rok'], sound: true }, preview.read())).status, 'saved')
    assert.deepEqual(preview.read().badges, ['rok'])
    assert.deepEqual(alice.read().badges, ['at'])
    assert.equal(local.data.has('rota:chess:v1:alice'), true)
    assert.equal(local.data.has('rota:chess:v1:bob'), false)
    assert.equal(previewShelf.data.has('rota:chess:v1:alice'), true)
  } finally {
    delete globalThis.window
  }
})

test('okuma bozuk JSON ve yasadışı/bozuk maç verisini onarır, geçerli rozetleri tutar', () => {
  const storeShelf = shelf({
    'rota:chess:v1:kid': JSON.stringify({
      badges: ['at', 'uydurma', 7], sound: false,
      match: { mode: 'computer', side: 'w', level: 'steady', moves: ['e2e4', 'e7e5', 'e2e5'] },
    }),
  })
  const store = notebookStore('kid', storeShelf)
  assert.deepEqual(store.read(), { badges: ['at'], sound: false })
  storeShelf.setItem('rota:chess:v1:kid', '{broken')
  assert.deepEqual(store.read(), { badges: ['at'], sound: false })
  storeShelf.setItem('rota:chess:v1:kid', JSON.stringify({ badges: ['fil'], sound: true,
    match: { mode: 'computer', side: 'w', level: 'steady', moves: ['e2e4', 'e7e5'] } }))
  assert.deepEqual(store.read().match.moves, ['e2e4', 'e7e5'])
})

test('geçmişi olmayan bozuk kayıt boş açılır ve onarım beklemez', () => {
  const store = notebookStore('kid', shelf({ 'rota:chess:v1:kid': '{broken' }))
  assert.deepEqual(store.read(), { badges: [], sound: true })
  assert.equal(store.needsRepair(), false)
})

test('eşzamanlı yazma aynı öğrencinin rozetlerini birleştirir ve bozuk eski JSON kırılmaz', async () => {
  const key = 'rota:chess:v1:kid'
  const s = shelf({ [key]: JSON.stringify({ badges: ['at'], sound: true }) })
  const store = notebookStore('kid', s)
  assert.equal((await store.update({ badges: ['rok'], sound: false }, store.read())).status, 'saved')
  assert.deepEqual(store.read().badges, ['at', 'rok'])
  s.setItem(key, '{broken')
  assert.equal((await store.update({ badges: ['fil'], sound: true }, store.read())).status, 'saved')
  assert.deepEqual(store.read().badges, ['fil', 'at', 'rok'])
})

test('aşırı uzun maç yazılmaz ve aşırı büyük kayıt okunmaz', async () => {
  const key = 'rota:chess:v1:kid'
  const s = shelf()
  const store = notebookStore('kid', s)
  const huge = { mode: 'pair', side: 'w', level: 'easy', moves: Array(1201).fill('e2e4') }
  assert.equal((await store.update({ badges: [], sound: true, match: huge }, store.read())).status, 'error')
  s.setItem(key, 'x'.repeat(24_001))
  assert.deepEqual(store.read(), { badges: [], sound: true })
})

const pair = (...moves) => ({ mode: 'pair', side: 'w', level: 'easy', moves })

test('eski sekmedeki ses ve görev güncellemeleri son maçı ve ayarı korur', async () => {
  const storage = shelf()
  const first = notebookStore('kid', storage)
  const second = notebookStore('kid', storage)
  const old = second.read()
  const game = pair('e2e4')
  assert.equal((await first.update({ match: game, badges: ['at'] }, first.read())).status, 'saved')

  const muted = await second.update({ sound: false }, old)
  assert.deepEqual(muted, { status: 'saved', book: { match: game, badges: ['at'], sound: false } })
  const completed = await first.update({ badges: ['rok', 'at', 'olmayan'] }, old)
  assert.deepEqual(completed, { status: 'saved', book: { match: game, badges: ['at', 'rok'], sound: false } })
  assert.deepEqual(second.read(), completed.book)
})

test('eski maçın hamlesi ve silinmesi reddedilir, son geçerli defter döner', async () => {
  const storage = shelf()
  const first = notebookStore('kid', storage)
  const second = notebookStore('kid', storage)
  const firstMove = await first.update({ match: pair('e2e4') }, first.read())
  assert.equal(firstMove.status, 'saved')
  const old = second.read()
  const latest = await first.update({ match: pair('e2e4', 'e7e5'), badges: ['at'], sound: false }, firstMove.book)
  assert.equal(latest.status, 'saved')

  for (const match of [pair('e2e4', 'c7c5'), undefined]) {
    assert.deepEqual(await second.update({ match }, old), { status: 'conflict', book: latest.book })
  }
  const sameLength = { ...latest.book, match: pair('e2e4', 'c7c5') }
  assert.deepEqual(await second.update({ match: pair('e2e4', 'c7c5', 'g1f3'), sound: true }, sameLength),
    { status: 'conflict', book: latest.book })
  assert.deepEqual(second.read(), latest.book)
  const cleared = await second.update({ match: undefined }, latest.book)
  assert.deepEqual(cleared, { status: 'saved', book: { badges: ['at'], sound: false } })
  assert.deepEqual(first.read(), cleared.book)
})

test('öğretmen önizlemesindeki güncellemeler öğrenci kaydına ulaşmaz', async () => {
  const local = shelf()
  globalThis.window = { localStorage: local, navigator: { locks: fakeLocks() } }
  try {
    const student = notebookStore('kid')
    const preview = notebookStore('kid', shelf())
    const saved = await student.update({ match: pair('d2d4'), badges: ['at'] }, student.read())
    const tried = await preview.update({ match: pair('e2e4'), badges: ['fil'], sound: false }, preview.read())
    assert.equal(saved.status, 'saved')
    assert.equal(tried.status, 'saved')
    assert.deepEqual(student.read(), saved.book)
    assert.deepEqual(preview.read(), tried.book)
  } finally {
    delete globalThis.window
  }
})

test('depo erişimi veya yazımı başarısız olursa oyun bellekte sürer', async () => {
  const storage = shelf()
  const stored = notebookStore('kid', storage)
  const expected = (await stored.update({ match: pair('e2e4'), badges: ['at'] }, stored.read())).book
  function fail() { throw new Error('Depo kapalı') }
  const patch = { match: pair('e2e4', 'e7e5') }

  for (const blocked of [{ ...storage, getItem: fail }, { ...storage, setItem: fail }]) {
    const store = notebookStore('kid', blocked)
    const result = await store.update(patch, expected)
    assert.deepEqual(result, { status: 'error', writeFailed: true, book: { ...expected, ...patch } })
    assert.deepEqual(await store.update({ sound: false }, result.book),
      { status: 'error', writeFailed: true, book: { ...expected, ...patch, sound: false } })
    assert.deepEqual(stored.read(), expected)
  }
})

test('bozuk güncel maç son geçerli önbelleği düşürmez ve önbellek dışarıdan değiştirilemez', async () => {
  const key = 'rota:chess:v1:kid'
  const storage = shelf()
  const store = notebookStore('kid', storage)
  const match = pair('e2e4')
  const saved = await store.update({ match, badges: ['at'] }, store.read())
  match.moves.push('e2e5')
  saved.book.match.moves.push('e2e5')
  saved.book.badges.push('rok')
  const read = store.read()
  read.match.moves.push('e2e5')
  read.badges.push('rok')
  assert.deepEqual(store.read(), { match: pair('e2e4'), badges: ['at'], sound: true })

  storage.setItem(key, JSON.stringify({ match, badges: ['at'], sound: false }))
  const recovered = await store.update({ badges: ['rok'] }, read)
  assert.deepEqual(recovered, { status: 'saved', book: { match: pair('e2e4'), badges: ['at', 'rok'], sound: false } })
  assert.deepEqual(store.read(), recovered.book)
})

const key = 'rota:chess:v1:kid'
const opening = { match: pair('e2e4'), badges: ['at'], sound: true }
const secondMove = pair('e2e4', 'e7e5')
const thirdMove = pair('e2e4', 'e7e5', 'g1f3')

for (const field of ['badges', 'sound']) {
  test('diğer sekmede silinen maç ' + field + ' alanı onarılırken geri gelmez', async () => {
    const before = { ...opening, sound: false }
    const disk = shelf({ [key]: JSON.stringify(before) })
    const first = notebookStore('kid', disk)
    const second = notebookStore('kid', disk)
    const stale = first.read()
    assert.deepEqual(stale.match, opening.match)
    assert.equal((await second.update({ match: undefined }, second.read())).status, 'saved')
    const written = JSON.parse(disk.getItem(key))
    disk.setItem(key, JSON.stringify({ ...written, [field]: null }))
    const fixed = await first.update({}, stale)
    assert.deepEqual(fixed, { status: 'saved', book: { badges: ['at'], sound: false } })
    const fresh = notebookStore('kid', disk)
    assert.deepEqual(fresh.read(), fixed.book)
    assert.equal(fresh.needsRepair(), false)
    assert.equal((await first.update({ match: secondMove }, stale)).status, 'conflict')
    assert.equal(fresh.read().match, undefined)
    assert.equal((await fresh.update({ match: pair('d2d4') }, fresh.read())).status, 'saved')
    assert.deepEqual(first.read().match, pair('d2d4'))
  })
}

test('geçerli maçın yanında bozulan rozet ve ses alanları yeniden yazımda korunur', async () => {
  const before = { ...opening, sound: false }
  const disk = shelf({ [key]: JSON.stringify(before) })
  const store = notebookStore('kid', disk)
  assert.deepEqual(store.read(), before)
  disk.setItem(key, JSON.stringify({ ...before, badges: 'bozuk', sound: 'bozuk' }))

  const recovered = store.read()
  assert.equal(store.needsRepair(), true)
  const saved = await store.update({ badges: ['rok'] }, recovered)
  assert.deepEqual({ recovered, saved }, {
    recovered: before,
    saved: { status: 'saved', book: { ...before, badges: ['at', 'rok'] } },
  })
  assert.equal(store.needsRepair(), false)
  assert.deepEqual(notebookStore('kid', disk).read(), saved.book)
})

test('maç, ses ve kısmi rozet verisi farklı okumalarda kurtarılır', async () => {
  const disk = shelf({ [key]: JSON.stringify({ ...opening, sound: false }) })
  const store = notebookStore('kid', disk)
  store.read()
  function replace(value) { disk.setItem(key, JSON.stringify(value)) }

  replace({ match: secondMove, badges: ['fil', 'olmayan', 7], sound: true })
  assert.deepEqual(store.read(), { match: secondMove, badges: ['fil', 'at'], sound: true })
  assert.equal(store.needsRepair(), true)

  replace({ badges: ['rok', null], sound: false })
  assert.deepEqual(store.read(), { match: secondMove, badges: ['fil', 'at', 'rok'], sound: false })

  replace({ match: thirdMove, badges: ['vezir'], sound: null })
  const recovered = { match: thirdMove, badges: ['vezir'], sound: false }
  assert.deepEqual(store.read(), recovered)
  assert.equal(store.needsRepair(), true)
  disk.setItem(key, '{bozuk')
  assert.deepEqual(store.read(), recovered)
  assert.deepEqual(await store.update({}, store.read()), { status: 'saved', book: recovered })
  assert.equal(store.needsRepair(), false)
  assert.deepEqual(notebookStore('kid', disk).read(), recovered)
})

test('anahtar silinince bekleyen işlem silinmiş maçı, sesi ve eski rozeti yeniden kaydetmez', async () => {
  const disk = shelf({ [key]: JSON.stringify({ ...opening, sound: false }) })
  const storage = { ...disk, setItem() { throw Error('Kota doldu') } }
  const store = notebookStore('kid', storage)
  const setItem = disk.setItem
  const before = store.read()
  const failed = await store.update({ match: secondMove }, before)
  assert.equal(failed.status, 'error')
  assert.equal((await store.update({ badges: ['rok'] }, failed.book)).status, 'error')

  disk.data.delete(key)
  assert.deepEqual(store.read(), { match: secondMove, badges: ['rok'], sound: true })
  assert.equal(store.needsRepair(), false)
  disk.setItem(key, '{bozuk')
  storage.setItem = setItem
  const result = await store.update({}, store.read())
  const book = { badges: ['rok'], sound: true }
  assert.deepEqual(result, { status: 'conflict', book })
  assert.deepEqual(notebookStore('kid', disk).read(), book)
})

test('kilitte bekleyen eski hamle, diğer sekmenin kısmen bozuk yeni kaydını ezmez', async () => {
  const disk = shelf({ [key]: JSON.stringify({ ...opening, sound: false }) })
  const locks = fakeLocks()
  globalThis.window = { localStorage: disk, navigator: { locks } }
  try {
    const first = notebookStore('kid')
    const old = first.read()
    const latest = { match: secondMove, badges: ['fil', 'at'], sound: true }
    const gate = Promise.withResolvers()
    const remote = locks.request(key, async () => {
      await gate.promise
      disk.setItem(key, JSON.stringify({ ...latest, badges: ['fil', 'bozuk'] }))
    })
    const stale = first.update({ match: pair('e2e4', 'c7c5'), badges: ['rok'], sound: false }, old)
    await Promise.resolve()
    gate.resolve()
    await remote
    assert.deepEqual(await stale, { status: 'conflict', book: latest })
    assert.equal(first.needsRepair(), true)
    assert.deepEqual(await first.update({}, first.read()), { status: 'saved', book: latest })
    assert.equal(first.needsRepair(), false)
    assert.deepEqual(notebookStore('kid').read(), latest)
  } finally { delete globalThis.window }
})

for (const blocked of ['getItem', 'setItem']) {
  test(blocked + ' hatasında iki hamle korunur ve ilk ses veya rozet değişikliğinde kaydedilir', async () => {
    for (const patch of [{ sound: false }, { badges: ['rok'] }]) {
      const disk = shelf({ [key]: JSON.stringify(opening) })
      const storage = { ...disk }
      const store = notebookStore('kid', storage)
      const initial = store.read()
      storage[blocked] = () => { throw new Error('Depo kapalı') }
      const first = await store.update({ match: secondMove }, initial)
      const second = await store.update({ match: thirdMove }, first.book)
      assert.equal(first.status, 'error')
      assert.equal(second.status, 'error')
      assert.deepEqual(second.book.match, thirdMove)
      second.book.match.moves.length = 0
      assert.deepEqual(store.read().match, thirdMove)
      assert.deepEqual(JSON.parse(disk.getItem(key)), opening)

      storage[blocked] = disk[blocked]
      disk.setItem(key, JSON.stringify({ ...opening, badges: ['fil', 'at'] }))
      const saved = await store.update(patch, store.read())
      assert.equal(saved.status, 'saved')
      assert.deepEqual(saved.book, {
        match: thirdMove, sound: patch.sound ?? true, badges: ['fil', 'at', ...(patch.badges ?? [])],
      })
      assert.deepEqual(JSON.parse(disk.getItem(key)), saved.book)
    }
  })
}

test('depo düzelince diğer sekmenin yeni maçı korunur, bekleyen rozet ve ses kaybolmaz', async () => {
  const disk = shelf({ [key]: JSON.stringify(opening) })
  const storage = { ...disk, setItem() { throw new Error('Kota doldu') } }
  const store = notebookStore('kid', storage)
  const moved = await store.update({ match: secondMove }, store.read())
  const solved = await store.update({ badges: ['rok'] }, moved.book)
  const muted = await store.update({ sound: false }, solved.book)
  const other = pair('e2e4', 'c7c5')
  disk.setItem(key, JSON.stringify({ ...opening, match: other }))
  storage.setItem = disk.setItem
  const result = await store.update({ badges: ['fil'] }, muted.book)
  assert.deepEqual(result, { status: 'conflict', book: { match: other, badges: ['fil', 'at', 'rok'], sound: false } })
  assert.deepEqual(JSON.parse(disk.getItem(key)), result.book)
  const resumed = await store.update({ match: pair(...other.moves, 'g1f3') }, result.book)
  assert.equal(resumed.status, 'saved')
})

test('Web Locks iki sekmenin oku-karşılaştır-yaz işlemini aynı anahtarda sıralar', async () => {
  const disk = shelf({ [key]: JSON.stringify(opening) })
  const locks = fakeLocks()
  const log = []
  const localStorage = {
    getItem(k) { log.push(['oku', k, locks.active.has(k)]); return disk.getItem(k) },
    setItem(k, text) { log.push(['yaz', k, locks.active.has(k)]); disk.setItem(k, text) },
  }
  globalThis.window = { localStorage, navigator: { locks } }
  try {
    const alice = notebookStore('kid')
    const bob = notebookStore('kid')
    const before = alice.read()
    const stale = bob.read()
    log.length = 0
    const [first, second, badges, mute] = await Promise.all([
      alice.update({ match: secondMove, badges: ['rok'] }, before),
      bob.update({ match: pair('e2e4', 'c7c5') }, stale),
      bob.update({ badges: ['fil'] }, stale),
      alice.update({ sound: false }, before),
    ])
    assert.deepEqual([first.status, second.status, badges.status, mute.status], ['saved', 'conflict', 'saved', 'saved'])
    assert.deepEqual(second.book, first.book)
    assert.deepEqual(locks.calls, Array(4).fill(key))
    assert.equal(log.length, 7)
    assert.ok(log.every(([, k, locked]) => locked && k === key))
    assert.deepEqual(JSON.parse(disk.getItem(key)), { match: secondMove, badges: ['fil', 'at', 'rok'], sound: false })
  } finally { delete globalThis.window }
})

test('kilit bekleyen oyuncu, ses ve bilgisayar hamlesi sırayla işlenir, girdiler kopyalanır', async () => {
  const disk = shelf()
  const locks = fakeLocks()
  globalThis.window = { localStorage: disk, navigator: { locks } }
  try {
    const gate = Promise.withResolvers()
    const held = locks.request(key, () => gate.promise)
    const store = notebookStore('kid')
    const initial = store.read()
    const human = { ...initial, match: pair('e2e4') }
    const first = store.update({ match: human.match }, initial)
    const muted = store.update({ sound: false }, human)
    const computer = store.update({ match: secondMove }, { ...human, sound: false })
    human.match.moves.length = 0
    await Promise.resolve()
    assert.equal(disk.getItem(key), null)
    gate.resolve()
    await held
    const saved = await Promise.all([first, muted, computer])
    assert.ok(saved.every(result => result.status === 'saved'))
    assert.deepEqual(saved[0].book.match, opening.match)
    assert.deepEqual(store.read(), { match: secondMove, badges: [], sound: false })
  } finally { delete globalThis.window }
})

test('kilit reddedilirse kilitsiz yazılmaz, öğretmen denemesi çalışır ve öğrenci yeniden deneyebilir', async () => {
  const disk = shelf()
  const locks = { request() { return Promise.reject(new Error('Kilit engelli')) } }
  globalThis.window = { localStorage: disk, navigator: { locks } }
  try {
    const student = notebookStore('kid')
    const preview = notebookStore('kid', shelf())
    const failed = await student.update({ match: opening.match }, student.read())
    assert.equal(failed.status, 'error')
    assert.equal(disk.getItem(key), null)
    assert.equal((await preview.update({ badges: ['at'] }, preview.read())).status, 'saved')
    globalThis.window.navigator.locks = fakeLocks()
    const retry = await student.update({ sound: false }, failed.book)
    assert.deepEqual(retry, { status: 'saved', book: { match: opening.match, badges: [], sound: false } })
  } finally { delete globalThis.window }
})

test('kilit reddi diskten okunabilen farklı dalı gösterir ve bekleyen tercihleri korur', async () => {
  const disk = shelf({ [key]: JSON.stringify(opening) })
  const locks = fakeLocks()
  globalThis.window = { localStorage: disk, navigator: { locks } }
  try {
    const a = notebookStore('kid')
    const b = notebookStore('kid')
    const gate = Promise.withResolvers()
    window.navigator.locks = { request: () => gate.promise }
    const local = pair('e2e4', 'c7c5')
    const before = a.read()
    const moved = a.update({ match: local }, before)
    await Promise.resolve()
    gate.reject(Error('Kilit engeli'))
    const first = await moved
    assert.equal(first.status, 'error')
    assert.deepEqual(first.book.match, local)

    window.navigator.locks = { request: async () => { throw Error('Kilit engeli') } }
    const muted = await a.update({ sound: false, badges: ['rok'] }, first.book)
    const nextGate = Promise.withResolvers()
    window.navigator.locks = { request: () => nextGate.promise }
    const later = a.update({ match: pair(...local.moves, 'g1f3') }, muted.book)
    await Promise.resolve()
    window.navigator.locks = locks
    const other = await b.update({ match: secondMove, badges: ['fil'] }, b.read())
    nextGate.reject(Error('Kilit engeli'))
    const rejected = await later

    assert.equal(rejected.status, 'conflict')
    const feedback = saveFeedback(rejected, local)
    assert.match(feedback.message, /Diğer sekmede maç değişti/)
    assert.equal(feedback.writeFailed, true)
    assert.deepEqual(rejected.book, { match: secondMove, sound: false, badges: ['fil', 'at', 'rok'] })
    assert.deepEqual(a.read(), rejected.book)
    assert.deepEqual(b.read(), other.book)
    assert.deepEqual(await a.update({}, a.read()), { status: 'saved', book: rejected.book })
    assert.deepEqual(b.read(), rejected.book)
  } finally { delete globalThis.window }
})

test('kilit reddi okunamayan, bozuk, tabanda kalan ve aynı zincirde ilerleyen diskte yerel hamleyi korur', async () => {
  const saved = match => JSON.stringify({ ...opening, match })
  for (const record of [undefined, '{bozuk', saved(pair('e2e5')), saved(opening.match), saved(secondMove), saved(thirdMove)]) {
    const disk = shelf({ [key]: JSON.stringify(opening) })
    const localStorage = { ...disk }
    const locks = { request: async () => { throw Error('Kilit engeli') } }
    globalThis.window = { localStorage, navigator: { locks } }
    try {
      const a = notebookStore('kid')
      const first = await a.update({ match: secondMove }, a.read())
      if (record) disk.setItem(key, record)
      else localStorage.getItem = () => { throw Error('Okuma engeli') }
      const second = await a.update({ match: thirdMove }, first.book)
      assert.equal(second.status, 'error')
      assert.deepEqual(second.book.match, thirdMove)
      assert.deepEqual(a.read().match, thirdMove)
      assert.equal(saveFeedback(second, thirdMove).conflict, false)
      assert.equal(disk.getItem(key), record ?? saved(opening.match))
    } finally { delete globalThis.window }
  }
})

const badMatchRecords = [
  ['bozuk JSON', '{bozuk', ['at'], false],
  ['defter alanları olmayan JSON', '{}', ['at'], false],
  ['yasadışı maç', JSON.stringify({ match: pair('e2e5'), badges: ['fil'], sound: true }), ['fil', 'at'], true],
]

for (const [label, record, badges, sound] of badMatchRecords) {
  test(label + ' bekleyen hamleyi yeniden denemede, ses ve rozet yazımında düşürmez', async () => {
    for (const patch of [{}, { sound: false }, { badges: ['rok'] }]) {
      const disk = shelf({ [key]: JSON.stringify({ ...opening, sound: false }) })
      const gate = Promise.withResolvers()
      globalThis.window = { localStorage: disk, navigator: { locks: { request: () => gate.promise } } }
      try {
        const store = notebookStore('kid')
        const match = pair('e2e4', 'c7c5')
        const writing = store.update({ match }, store.read())
        await Promise.resolve()
        disk.setItem(key, record)
        gate.reject(Error('Kilit engeli'))
        const failed = await writing
        assert.equal(failed.status, 'error')
        assert.deepEqual(failed.book.match, match)
        assert.deepEqual(store.read().match, match)
        assert.equal(disk.getItem(key), record)

        window.navigator.locks = fakeLocks()
        const result = await store.update(patch, store.read())
        const book = { match, sound: patch.sound ?? sound, badges: [...badges, ...(patch.badges ?? [])] }
        assert.deepEqual(result, { book, status: 'saved' })
        assert.deepEqual(JSON.parse(disk.getItem(key)), book)
      } finally { delete globalThis.window }
    }
  })

  test(label + ' ilk maç yazımında ve bekleyen ses veya rozeti kurtarırken yerel maçı korur', async () => {
    for (const patch of [{ match: secondMove }, { sound: false, badges: ['rok'] }]) {
      const disk = shelf({ [key]: JSON.stringify({ ...opening, sound: false }) })
      const store = notebookStore('kid', disk)
      const before = store.read()
      if (!patch.match) {
        const write = disk.setItem
        disk.setItem = () => { throw Error('Kota doldu') }
        assert.equal((await store.update(patch, before)).status, 'error')
        disk.setItem = write
      }
      disk.setItem(key, record)
      const expected = patch.match ? before : store.read()
      assert.deepEqual(expected.match, opening.match)
      const result = await store.update(patch.match ? patch : {}, expected)
      const book = { match: patch.match ?? opening.match, sound: patch.sound ?? sound, badges: [...badges, ...(patch.badges ?? [])] }
      assert.deepEqual(result, { book, status: 'saved' })
      assert.deepEqual(JSON.parse(disk.getItem(key)), book)
    }
  })
}

test('yeniden yazım geçerli biçimde silinen maçı açmaz ve yeni geçerli maçı ezmez', async () => {
  for (const remote of [undefined, pair('d2d4')]) {
    const disk = shelf({ [key]: JSON.stringify(opening) })
    const storage = { ...disk, setItem() { throw Error('Kota doldu') } }
    const a = notebookStore('kid', storage)
    const b = notebookStore('kid', disk)
    const moved = await a.update({ match: secondMove }, a.read())
    assert.equal((await a.update({ sound: false, badges: ['rok'] }, moved.book)).status, 'error')
    await b.update({ match: remote, badges: ['fil'] }, b.read())
    storage.setItem = disk.setItem
    const result = await a.update({}, a.read())
    const book = { ...(remote ? { match: remote } : {}), sound: false, badges: ['fil', 'at', 'rok'] }
    assert.deepEqual(result, { book, status: 'conflict' })
    assert.deepEqual(b.read(), book)
  }
})

for (const [label, record] of badMatchRecords) test(label + ' son kayıtlı maçı menü okumasında ve ses yazımında düşürmez', async () => {
  const disk = shelf({ [key]: JSON.stringify(opening) })
  const a = notebookStore('kid', disk)
  const b = notebookStore('kid', disk)
  const sicilian = pair('e2e4', 'c7c5')
  assert.equal((await a.update({ match: sicilian }, a.read())).status, 'saved')
  disk.setItem(key, record)
  assert.deepEqual(a.read().match, sicilian)
  const muted = await a.update({ sound: false }, a.read())
  assert.equal(muted.status, 'saved')
  assert.deepEqual(b.read().match, sicilian)
  assert.equal(b.read().sound, false)

  assert.equal((await b.update({ match: secondMove }, b.read())).status, 'saved')
  assert.deepEqual(a.read().match, secondMove)
  disk.setItem(key, record)
  assert.deepEqual(a.read().match, secondMove)
  assert.deepEqual(await a.update({ match: pair(...sicilian.moves, 'g1f3') }, muted.book),
    { status: 'conflict', book: a.read() })
  assert.deepEqual(a.read().match, secondMove)
})

test('geçerli maçsız defter maçı, anahtarın kaldırılması tüm defteri sıfırlar', () => {
  for (const deleted of [true, false]) {
    const disk = shelf({ [key]: JSON.stringify(opening) })
    const a = notebookStore('kid', disk)
    assert.deepEqual(a.read().match, opening.match)
    const latest = deleted ? { badges: [], sound: true } : { badges: ['fil'], sound: false }
    if (deleted) disk.data.delete(key)
    else disk.setItem(key, JSON.stringify(latest))
    assert.deepEqual(a.read(), latest)
    assert.equal(a.needsRepair(), false)
    disk.setItem(key, '{bozuk')
    assert.deepEqual(a.read(), latest)
    assert.equal(a.needsRepair(), !deleted)
  }
})

const beginnerBadges = lessons.slice(0, 6).map(lesson => lesson.id)

test('Günün hamlesi ilk altı rozet alınana dek altı görevi eşit döndürür', () => {
  const first = istanbulDay(new Date('2026-12-31T10:00:00Z'))
  const missingOne = [...beginnerBadges.slice(0, 5), ...lessons.slice(6).map(lesson => lesson.id)]
  for (const badges of [[], missingOne]) {
    const rotation = Array.from({ length: 18 }, (_, i) => dailyIndex(first + i, badges))
    assert.deepEqual(rotation, [4, 5, 0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 0, 1, 2, 3])
  }
})

test('İlk altı rozet alınınca önceki 18 günlük sıra korunur', () => {
  const rokDay = istanbulDay(new Date('2026-12-31T10:00:00Z'))
  for (const badges of [beginnerBadges, lessons.map(lesson => lesson.id)]) {
    const rotation = Array.from({ length: 18 }, (_, i) => dailyIndex(rokDay + i, badges))
    assert.deepEqual(rotation, [10, 11, 12, 13, 14, 15, 16, 17, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    assert.equal(lessons[rotation[0]].id, 'rok')
    assert.equal(lessons[rotation[2]].id, 'gecerken')
  }
})

test('Günün hamlesi İstanbul gece yarısında, yıl değişiminde ve uzun uykudan sonra yenilenir', () => {
  const last = new Date('2026-12-31T20:59:59.999Z')
  const midnight = new Date('2026-12-31T21:00:00.000Z')
  const wake = new Date('2027-01-02T08:15:00.000Z')
  assert.equal(untilMidnight(last), 1)
  assert.equal(untilMidnight(midnight), 86_400_000)
  assert.equal(untilMidnight(wake), (12 * 60 + 45) * 60_000)
  assert.equal(istanbulDay(midnight), istanbulDay(last) + 1)
  assert.equal(istanbulDay(wake), istanbulDay(last) + 2)
  assert.deepEqual([last, midnight, wake].map(date => dailyIndex(istanbulDay(date), [])), [4, 5, 0])
  assert.deepEqual([last, midnight, wake].map(date => dailyIndex(istanbulDay(date), beginnerBadges)), [10, 11, 12])
})

test('Günün hamlesi menü saati yenilenmeden tıklanırsa o anın gününü ve son defteri kullanır', async () => {
  const last = new Date('2026-12-31T20:59:59.999Z')
  const midnight = new Date('2026-12-31T21:00:00.000Z')
  const complete = { badges: beginnerBadges, sound: true }
  const menu = dailyVisitAt(complete, last)
  assert.equal(lessons[menu.index].id, 'rok')
  const afterMidnight = dailyVisitAt(complete, midnight)
  assert.equal(afterMidnight.day, menu.day + 1)
  assert.equal(lessons[afterMidnight.index].id, 'terfi')

  const disk = shelf({ [key]: JSON.stringify({ ...complete, badges: beginnerBadges.slice(0, 5) }) })
  const first = notebookStore('kid', disk)
  const otherTab = notebookStore('kid', disk)
  const stale = first.read()
  assert.equal(lessons[dailyVisitAt(stale, midnight).index].id, 'capraz')
  await otherTab.update({ badges: ['capraz'] }, otherTab.read())
  assert.equal(lessons[dailyVisitAt(first.read(), midnight).index].id, 'terfi')
})

test('Gün yenilemesi gece yarısına yetişir ve cihaz saati değişince gecikmeyi yeniden hesaplar', () => {
  const before = new Date('2026-12-31T20:59:59.999Z')
  const after = new Date('2026-12-31T21:00:00.000Z')
  assert.equal(dailyRefreshDelay(before), 1)
  assert.equal(dailyRefreshDelay(after), 60_000)
  assert.equal(dailyRefreshDelay(new Date('2026-12-31T20:59:55Z')), 5_000)
})

const pinDay = istanbulDay(new Date('2027-01-01T10:00:00Z'))
const missingCross = { badges: beginnerBadges.slice(0, 5), sound: true }
const completeBeginning = { badges: beginnerBadges, sound: true }
const crossVisit = { day: pinDay, index: dailyIndex(pinDay, missingCross.badges) }

function solveDaily(store, visit, day, badge, book = store.read()) {
  return store.update({ badges: [badge] }, book, dailyCompletionDay(visit, day, badge))
}

test('Altıncı günlük rozet aynı deftere yazılır, kulübü açınca ve sayfayı yenileyince gece yarısına kadar görünür', async () => {
  const disk = shelf({ [key]: JSON.stringify(missingCross) })
  const first = notebookStore('kid', disk)
  assert.equal(lessons[crossVisit.index].id, 'capraz')
  const saved = await solveDaily(first, crossVisit, pinDay, 'capraz')
  assert.deepEqual(saved, { status: 'saved', book: { ...completeBeginning, pinnedDay: pinDay } })
  assert.deepEqual([...disk.data.keys()], [key])
  assert.deepEqual(JSON.parse(disk.getItem(key)), { ...completeBeginning, pinnedDay: pinDay, noMatch: true })

  for (const [book, date, expected] of [
    [first.read(), '2027-01-01T12:00:00Z', 'capraz'],
    [notebookStore('kid', disk).read(), '2027-01-01T20:59:59.999Z', 'capraz'],
    [notebookStore('kid', disk).read(), '2027-01-01T21:00:00.000Z', 'gecerken'],
    [notebookStore('kid', shelf(Object.fromEntries(disk.data))).read(), '2027-01-03T08:00:00Z', 'catal'],
  ]) {
    const index = dailyIndex(istanbulDay(new Date(date)), book.badges, book.pinnedDay)
    assert.equal(lessons[index].id, expected)
  }
  assert.equal(dailyIndex(pinDay, saved.book.badges), 11)
})

test('31 Aralık ve 2 Ocak: önceden çözülmüş ya da erken gelen günlük, Görev Yolu’nda alınan altıncı rozeti sabitlemez', async () => {
  const cases = [
    ['2026-12-31T10:00:00Z', 'vezir', 'capraz', 'rok', true],
    ['2027-01-02T10:00:00Z', 'piyon', 'kale', 'gecerken', false],
  ]
  for (const [date, dailyBadge, lastBadge, unlocked, alreadySolved] of cases) {
    const day = istanbulDay(new Date(date))
    const prior = beginnerBadges.filter(id => id !== lastBadge && (alreadySolved || id !== dailyBadge))
    const disk = shelf({ [key]: JSON.stringify({ badges: prior, sound: true }) })
    const store = notebookStore('kid', disk)
    const visit = { day, index: dailyIndex(day, prior) }
    assert.equal(lessons[visit.index].id, dailyBadge)
    assert.equal((await solveDaily(store, visit, day, dailyBadge)).book.pinnedDay, undefined)
    assert.equal((await store.update({ badges: [lastBadge] }, store.read())).book.pinnedDay, undefined)
    const reopened = notebookStore('kid', disk).read()
    assert.deepEqual(reopened, completeBeginning)
    assert.equal(lessons[dailyIndex(day, reopened.badges, reopened.pinnedDay)].id, unlocked)
  }
})

test('Gece yarısını aşan veya o günün yanlış dizininden açılan günlük ders yeni günü sabitlemez', async () => {
  const afterMidnight = istanbulDay(new Date('2027-01-01T21:00:00Z'))
  for (const [visit, solvedDay] of [[crossVisit, afterMidnight], [{ ...crossVisit, day: afterMidnight }, afterMidnight]]) {
    const disk = shelf({ [key]: JSON.stringify(missingCross) })
    const store = notebookStore('kid', disk)
    await solveDaily(store, visit, solvedDay, 'capraz')
    const reopened = notebookStore('kid', disk).read()
    assert.deepEqual(reopened, completeBeginning)
    assert.equal(lessons[dailyIndex(solvedDay, reopened.badges, reopened.pinnedDay)].id, 'gecerken')
  }
})

test('Yan sekmedeki normal rozet önce işlenirse eski günlük ziyaret onu yeniden sabitlemez', async () => {
  const disk = shelf({ [key]: JSON.stringify(missingCross) })
  globalThis.window = { localStorage: disk, navigator: { locks: fakeLocks() } }
  try {
    const first = notebookStore('kid')
    const second = notebookStore('kid')
    const visiting = second.read()
    const routed = first.update({ badges: ['capraz'] }, first.read())
    const daily = solveDaily(second, crossVisit, pinDay, 'capraz', visiting)
    assert.equal((await routed).status, 'saved')
    assert.deepEqual(await daily, { status: 'saved', book: completeBeginning })
    assert.deepEqual(notebookStore('kid').read(), completeBeginning)
  } finally {
    delete globalThis.window
  }
})

test('Yan sekmede gelen beşinci rozetle günlük sabitlenir, eski ses ve maç yazıları aynı defteri korur', async () => {
  const prior = { ...missingCross, badges: missingCross.badges.filter(id => id !== 'piyon') }
  const disk = shelf({ [key]: JSON.stringify(prior) })
  const first = notebookStore('kid', disk)
  const second = notebookStore('kid', disk)
  const visiting = second.read()
  const stale = first.read()
  await first.update({ badges: ['piyon'], sound: false }, stale)
  const completed = await solveDaily(second, crossVisit, pinDay, 'capraz', visiting)
  assert.deepEqual(completed.book, { ...completeBeginning, pinnedDay: pinDay, sound: false })
  const match = pair('e2e4')
  await first.update({ match }, stale)
  const muted = await second.update({ sound: true }, completed.book)
  assert.deepEqual(muted.book, { ...completeBeginning, pinnedDay: pinDay, match })
  assert.deepEqual(notebookStore('kid', disk).read(), muted.book)
})

test('Bekleyen günlük yazısı yeniden denenirken altıncı rozetin kaynağı ve komşu alanlar korunur', async () => {
  for (const dailyIsLast of [false, true]) {
    const prior = dailyIsLast ? missingCross : { ...missingCross, badges: missingCross.badges.filter(id => id !== 'piyon') }
    const disk = shelf({ [key]: JSON.stringify(prior) })
    let blocked = true
    const first = notebookStore('kid', {
      ...disk,
      setItem(k, value) {
        if (blocked) throw new Error('Yazım kapalı')
        disk.setItem(k, value)
      },
    })
    const second = notebookStore('kid', disk)
    const result = await solveDaily(first, crossVisit, pinDay, 'capraz')
    assert.equal(result.writeFailed, true)
    assert.equal(result.book.pinnedDay, dailyIsLast ? pinDay : undefined)
    assert.deepEqual(second.read(), prior)
    if (!dailyIsLast) {
      const route = await first.update({ badges: ['piyon'] }, first.read())
      assert.deepEqual(route.book, completeBeginning)
    }
    const match = pair('e2e4')
    await second.update({ match, sound: false }, second.read())
    const expected = { ...completeBeginning, match, sound: false, ...(dailyIsLast ? { pinnedDay: pinDay } : {}) }
    assert.deepEqual(first.read(), expected)
    blocked = false
    assert.deepEqual(await first.update({}, first.read()), { status: 'saved', book: expected })
    assert.deepEqual(notebookStore('kid', disk).read(), expected)
  }
})

for (const operation of ['getItem', 'setItem']) {
  test(operation + ' engelinde bekleyen erken günlüğü yan sekmenin normal rozeti sabitlemez', async () => {
    const prior = { ...missingCross, badges: missingCross.badges.filter(id => id !== 'piyon') }
    const disk = shelf({ [key]: JSON.stringify(prior) })
    let blocked = false
    const daily = notebookStore('kid', {
      ...disk,
      [operation](...args) {
        if (blocked) throw new Error('Depo kapalı')
        return disk[operation](...args)
      },
    })
    const route = notebookStore('kid', disk)
    const visiting = daily.read()
    blocked = true
    const first = await solveDaily(daily, crossVisit, pinDay, 'capraz', visiting)
    assert.equal(first.writeFailed, true)
    assert.equal(first.book.pinnedDay, undefined)
    await route.update({ badges: ['piyon'] }, route.read())
    blocked = false
    assert.deepEqual(daily.read(), completeBeginning)
    await daily.update({}, daily.read())
    assert.deepEqual(notebookStore('kid', disk).read(), completeBeginning)
  })
}

test('Bekleyen normal beşinci rozeti takip eden günlük altıncı rozet aynı işlemde yazılır', async () => {
  const prior = { ...missingCross, badges: missingCross.badges.filter(id => id !== 'piyon') }
  const disk = shelf({ [key]: JSON.stringify(prior) })
  let blocked = true
  const store = notebookStore('kid', {
    ...disk,
    setItem(k, value) {
      if (blocked) throw new Error('Yazım kapalı')
      disk.setItem(k, value)
    },
  })
  const fifth = await store.update({ badges: ['piyon'] }, store.read())
  assert.equal(fifth.writeFailed, true)
  assert.deepEqual(notebookStore('kid', disk).read(), prior)
  blocked = false
  assert.deepEqual(await solveDaily(store, crossVisit, pinDay, 'capraz', fifth.book),
    { status: 'saved', book: { ...completeBeginning, pinnedDay: pinDay } })
  assert.deepEqual(notebookStore('kid', disk).read(), { ...completeBeginning, pinnedDay: pinDay })
})

test('Öğretmen önizlemesindeki günlük sabitleme asıl öğrenci defterine geçmez', async () => {
  const disk = shelf({ [key]: JSON.stringify(missingCross) })
  globalThis.window = { localStorage: disk, navigator: { locks: fakeLocks() } }
  try {
    const fake = shelf({ [key]: JSON.stringify(missingCross) })
    const preview = notebookStore('kid', fake)
    assert.equal((await solveDaily(preview, crossVisit, pinDay, 'capraz')).book.pinnedDay, pinDay)
    assert.deepEqual(notebookStore('kid').read(), missingCross)
    assert.deepEqual(notebookStore('other-kid').read(), { badges: [], sound: true })
    assert.deepEqual([...disk.data.keys()], [key])
  } finally {
    delete globalThis.window
  }
})

test('Bozuk sabitleme değeri temiz açılışı etkilemez, son bilinen değer ve komşu alanlar onarılır', async () => {
  for (const pinnedDay of [null, '20454', { day: pinDay }, pinDay + 0.5, 1e20]) {
    const match = pair('e2e4')
    const valid = { ...completeBeginning, pinnedDay: pinDay, match }
    const disk = shelf({ [key]: JSON.stringify(valid) })
    const cached = notebookStore('kid', disk)
    assert.deepEqual(cached.read(), valid)
    disk.setItem(key, JSON.stringify({ ...valid, pinnedDay, sound: false }))
    assert.deepEqual(notebookStore('kid', disk).read(), { ...completeBeginning, match, sound: false })
    const recovered = { ...valid, sound: false }
    assert.deepEqual(cached.read(), recovered)
    assert.equal(cached.needsRepair(), true)
    const repaired = await cached.update({}, cached.read())
    assert.deepEqual(repaired, { status: 'saved', book: recovered })
    assert.equal(cached.needsRepair(), false)
  }
})

test('Defter silinince günlük sabitleme ve eski rozetler komşu yazıyla geri gelmez', async () => {
  const valid = { ...completeBeginning, pinnedDay: pinDay }
  const disk = shelf({ [key]: JSON.stringify(valid) })
  const store = notebookStore('kid', disk)
  const stale = store.read()
  disk.data.delete(key)
  assert.deepEqual(await store.update({ sound: false }, stale),
    { status: 'saved', book: { badges: [], sound: false } })
  assert.deepEqual(notebookStore('kid', disk).read(), { badges: [], sound: false })
  assert.equal(dailyIndex(pinDay, [], stale.pinnedDay), dailyIndex(pinDay, []))

  disk.setItem(key, JSON.stringify({ ...missingCross, pinnedDay: pinDay }))
  assert.deepEqual(notebookStore('kid', disk).read(), missingCross)
  const routed = await store.update({ badges: ['capraz'] }, store.read())
  assert.deepEqual(routed.book, completeBeginning)
  assert.equal(dailyIndex(pinDay, routed.book.badges, routed.book.pinnedDay), 11)
})

test('Anahtar silinince bekleyen günlük işlem yalnız kendi yeni rozetini geri yazabilir', async () => {
  const disk = shelf({ [key]: JSON.stringify(missingCross) })
  let blocked = true
  const store = notebookStore('kid', {
    ...disk,
    setItem(k, value) {
      if (blocked) throw new Error('Yazım kapalı')
      disk.setItem(k, value)
    },
  })
  const first = await solveDaily(store, crossVisit, pinDay, 'capraz')
  assert.equal(first.book.pinnedDay, pinDay)
  assert.equal(first.writeFailed, true)
  disk.data.delete(key)
  blocked = false
  const saved = await store.update({ sound: false }, first.book)
  assert.deepEqual(saved, { status: 'saved', book: { badges: ['capraz'], sound: false } })
  assert.deepEqual(notebookStore('kid', disk).read(), saved.book)
})

test('Web Locks yoksa yazım IndexedDB readwrite işlemi içinde gerçekleşir', async () => {
  let active = false
  const steps = []
  const indexedDB = {
    open() {
      const open = {
        result: {
          createObjectStore(name) { steps.push(['create', name]) },
          transaction(name, mode) {
            steps.push(['tx', name, mode])
            return { objectStore: () => ({
              get(k) {
                steps.push(['get', k])
                const request = {}
                queueMicrotask(() => {
                  active = true
                  try { request.onsuccess() } finally { active = false }
                })
                return request
              },
            }) }
          },
          close() { steps.push(['close']) },
        },
      }
      queueMicrotask(() => { open.onupgradeneeded(); open.onsuccess() })
      return open
    },
  }
  const disk = shelf()
  const localStorage = {
    getItem(k) { assert.equal(active, true); return disk.getItem(k) },
    setItem(k, text) { assert.equal(active, true); disk.setItem(k, text) },
  }
  globalThis.window = { localStorage, indexedDB }
  try {
    const store = notebookStore('kid')
    const saved = await store.update({ match: secondMove }, { badges: [], sound: true })
    assert.equal(saved.status, 'saved')
    assert.deepEqual(steps, [['create', 'locks'], ['tx', 'locks', 'readwrite'], ['get', key], ['close']])
    assert.deepEqual(JSON.parse(disk.getItem(key)), saved.book)
    delete globalThis.window.indexedDB
    const failed = await store.update({ match: thirdMove }, saved.book)
    assert.equal(failed.status, 'error')
    assert.deepEqual(store.read().match, thirdMove)
    assert.deepEqual(JSON.parse(disk.getItem(key)), saved.book)
  } finally { delete globalThis.window }
})

test('diğer sekmede maç değişirken yazım hâlâ engelliyse iki uyarı da görünür ve rozet ile ses kurtarılır', async () => {
  for (const [first, next] of [[{ badges: ['rok'] }, { sound: false }], [{ sound: false }, { badges: ['rok'] }]]) {
    const disk = shelf({ [key]: JSON.stringify(opening) })
    const blocked = { ...disk, setItem() { throw new Error('Kota doldu') } }
    const a = notebookStore('kid', blocked)
    const b = notebookStore('kid', disk)
    const failed = await a.update({ match: secondMove }, a.read())
    const other = await b.update({ match: pair('e2e4', 'c7c5') }, b.read())
    const result = await a.update(first, failed.book)
    assert.equal(result.status, 'conflict')
    assert.equal(result.writeFailed, true)
    assert.deepEqual(result.book.match, other.book.match)
    const warning = saveFeedback(result, failed.book.match)
    assert.equal(warning.conflict, true)
    assert.equal(warning.writeFailed, true)
    assert.match(warning.message, /Diğer sekmede maç değişti/)
    assert.match(warning.message, /kayıt yapılamadı/)
    assert.match(warning.message, /Kapatırsan/)
    const stillBlocked = await a.update(next, result.book)
    assert.equal(stillBlocked.status, 'error')
    assert.equal(saveFeedback(stillBlocked, result.book.match).writeFailed, true)
    assert.deepEqual(b.read(), other.book)

    blocked.setItem = disk.setItem
    const recovered = await a.update({ badges: ['fil'] }, stillBlocked.book)
    assert.deepEqual(saveFeedback(recovered, other.book.match), { conflict: false, writeFailed: false, message: '' })
    assert.deepEqual(b.read(), { match: other.book.match, badges: ['fil', 'at', 'rok'], sound: false })
  }
})

test('iki oyuncu aynı konumdan aynı hamleyi yazarsa iki tahta da açık kalır', async () => {
  const localStorage = shelf({ [key]: JSON.stringify({ ...opening, match: secondMove }) })
  globalThis.window = { localStorage, navigator: { locks: fakeLocks() } }
  try {
    const a = notebookStore('kid'), b = notebookStore('kid')
    const same = [a.read(), b.read()]
    const updates = await Promise.all([
      a.update({ match: thirdMove, sound: false }, same[0]),
      b.update({ match: thirdMove, badges: ['rok'] }, same[1]),
    ])
    for (const result of updates) {
      assert.equal(result.status, 'saved')
      assert.deepEqual(saveFeedback(result, thirdMove), { conflict: false, writeFailed: false, message: '' })
    }
    assert.deepEqual(a.read(), { match: thirdMove, sound: false, badges: ['at', 'rok'] })
    assert.deepEqual(a.read(), b.read())
  } finally { delete globalThis.window }
})

test('ilk okuma engelinden sonra ses düğmesiyle maçı kurtarmak sekme çatışması değildir', async () => {
  const disk = shelf({ [key]: JSON.stringify(opening) })
  const storage = { ...disk, getItem() { throw Error('Depo engeli') } }
  const a = notebookStore('kid', storage)
  const unavailable = a.read()
  assert.equal(unavailable.match, undefined)
  storage.getItem = disk.getItem
  const saved = await a.update({ sound: false }, unavailable)
  assert.deepEqual(saved.book, { ...opening, sound: false })
  assert.deepEqual(saveFeedback(saved, unavailable.match), { conflict: false, writeFailed: false, message: '' })
  // Aktif bir maçta farklı konum gelirse uyarı hâlâ zorunlu.
  assert.equal(saveFeedback(saved, pair('d2d4')).conflict, true)
})

for (const blocked of ['getItem', 'setItem']) {
  test(blocked + ' düzelirken öbür sekmede aynı ara hamle diske yazılmışsa takip eden hamle korunur', async () => {
    for (const followup of [{ sound: false }, { badges: ['rok'] }, { match: pair(...thirdMove.moves, 'b8c6') }]) {
      const disk = shelf({ [key]: JSON.stringify(opening) })
      const flaky = { ...disk }
      const a = notebookStore('kid', flaky)
      const b = notebookStore('kid', disk)
      const before = a.read()
      flaky[blocked] = () => { throw Error('Depo engeli') }
      const one = await a.update({ match: secondMove }, before)
      const muted = await a.update({ sound: false }, one.book)
      const two = await a.update({ match: thirdMove }, muted.book)
      assert.equal(two.status, 'error')
      await b.update({ match: secondMove, badges: ['kale'] }, b.read())
      flaky[blocked] = disk[blocked]
      const recovered = await a.update(followup, two.book)
      assert.equal(recovered.status, 'saved')
      assert.deepEqual(b.read().match, followup.match ?? thirdMove)
      assert.equal(b.read().sound, false)
      assert.ok(b.read().badges.includes('kale'))
      assert.deepEqual(a.read(), b.read())
    }
  })
}

test('ara konum istisnası başka bir dala, toplu değişime, geri almaya veya yeni maça izin vermez', async () => {
  for (const [chain, remote] of [
    [[secondMove, thirdMove], pair('e2e4', 'c7c5')],
    [[thirdMove], secondMove],
    [[secondMove, opening.match, secondMove, thirdMove], secondMove],
    [[secondMove, thirdMove], pair()],
    [[secondMove, thirdMove], pair(...thirdMove.moves, 'b8c6')],
    [[secondMove, thirdMove], undefined],
    [[secondMove, thirdMove], { ...secondMove, round: crypto.randomUUID() }],
  ]) {
    const disk = shelf({ [key]: JSON.stringify(opening) })
    const flaky = { ...disk, setItem() { throw Error('Kota') } }
    const store = notebookStore('kid', flaky)
    for (const match of chain) assert.equal((await store.update({ match }, store.read())).status, 'error')
    disk.setItem(key, JSON.stringify({ ...opening, match: remote }))
    flaky.setItem = disk.setItem
    const recovery = await store.update({ sound: false }, store.read())
    assert.equal(recovery.status, 'conflict')
    assert.deepEqual(recovery.book.match, remote)
    assert.equal(recovery.book.sound, false)
  }
})

test('iki yeni maç aynı hamlelerle de ayırt edilir, ilk hamle beklenirken kayıt devam ettirilebilir', async () => {
  const { newMatch } = await import('./match.ts')
  const disk = shelf()
  const store = notebookStore('kid', disk)
  const match = newMatch({ side: 'b', level: 'strong', mode: 'computer' })
  const active = (await store.update({ match }, store.read())).book
  assert.deepEqual(notebookStore('kid', disk).read().match, match)
  assert.equal(active.match.moves.length, 0)
  const fresh = newMatch(match)
  assert.notEqual(fresh.round, match.round)
  assert.equal((await store.update({ match: fresh }, active)).status, 'saved')
  const stale = await store.update({ match: { ...match, moves: ['e2e4'] } }, active)
  assert.equal(stale.status, 'conflict')
  assert.deepEqual(stale.book.match, fresh)
  assert.equal(newMatch({ ...match, mode: 'pair' }).side, 'w')
  for (const round of [1234, null, ' ', 'x'.repeat(92)]) {
    assert.equal((await store.update({ match: { ...fresh, round } }, store.read())).status, 'error')
  }
})

test('öbür sekme son hamleyi geri aldıysa bekleyen ileri zincir onu kendiliğinden yeniden oynamaz', async () => {
  const { newMatch, undoMatch } = await import('./match.ts')
  const disk = shelf()
  const b = notebookStore('kid', disk)
  const initial = newMatch(pair())
  assert.equal(undoMatch(initial), initial)
  const first = { ...initial, moves: opening.match.moves }
  await b.update({ match: first }, b.read())
  const flaky = { ...disk, setItem() { throw Error('Kota') } }
  const a = notebookStore('kid', flaky)
  for (const moves of [secondMove.moves, thirdMove.moves]) {
    const match = { ...initial, moves }
    assert.equal((await a.update({ match }, a.read())).status, 'error')
    assert.equal((await b.update({ match }, b.read())).status, 'saved')
  }
  const undone = undoMatch(b.read().match)
  assert.deepEqual(undone.moves, secondMove.moves)
  assert.notEqual(undone.round, initial.round)
  await b.update({ match: undone }, b.read())
  flaky.setItem = disk.setItem
  const recovered = await a.update({ sound: false }, a.read())
  assert.equal(recovered.status, 'conflict')
  assert.deepEqual(b.read().match, undone)
  assert.equal(b.read().sound, false)
})

test('bekleyen ses ve rozet başka sekmeden gelen maç ve rozetleri kapatmaz', async () => {
  const disk = shelf()
  const storage = { ...disk, setItem() { throw Error('Kota') } }
  const a = notebookStore('kid', storage)
  const b = notebookStore('kid', disk)
  const mine = await a.update({ sound: false, badges: ['rok'] }, a.read())
  assert.equal(mine.status, 'error')
  await b.update({ match: pair('d2d4'), badges: ['at'] }, b.read())
  storage.setItem = disk.setItem
  const menu = a.read()
  assert.deepEqual(menu, { match: pair('d2d4'), badges: ['at', 'rok'], sound: false })
  assert.equal(b.read().sound, true)
  storage.getItem = () => { throw Error('Kapalı') }
  assert.deepEqual(a.read(), menu)
  storage.getItem = disk.getItem
  const next = pair('d2d4','d7d5')
  const recovered = await a.update({ match: next }, menu)
  assert.equal(recovered.status, 'saved')
  assert.deepEqual(b.read(), { ...menu, match: next })
})

test('kilit süresi dolmuş eski işlem geç kalmış hamleyi yazamaz, yeniden deneme sırayı sürdürür', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const disk = shelf({ [key]: JSON.stringify(opening) })
  const gate = Promise.withResolvers()
  const locks = { request: (_name, run) => gate.promise.then(run) }
  globalThis.window = { localStorage: disk, navigator: { locks } }
  try {
    const store = notebookStore('kid')
    const old = store.read()
    const result = store.update({ match: secondMove }, old)
    await Promise.resolve()
    t.mock.timers.tick(8000)
    const late = await result
    assert.equal(late.writeFailed, true)
    assert.deepEqual(late.book.match, secondMove)
    assert.deepEqual(JSON.parse(disk.getItem(key)).match, old.match)
    locks.request = async (_name, run) => run()
    const retried = await store.update({}, late.book)
    assert.equal(retried.status, 'saved')
    assert.deepEqual(retried.book.match, secondMove)
    const newer = await store.update({ match: thirdMove }, retried.book)
    assert.equal(newer.status, 'saved')
    gate.resolve()
    await Promise.resolve()
    assert.deepEqual(JSON.parse(disk.getItem(key)).match, thirdMove)
  } finally { delete globalThis.window }
})
