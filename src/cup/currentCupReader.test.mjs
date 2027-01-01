import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canPlayWinter, watchCurrentCups } from './currentCupReader.ts'

const start = Date.parse('2027-01-01T12:00:00Z')
const iso = time => new Date(time).toISOString()
const cup = (id, close, open = true) => ({
  id, grade: 3, title: 'Bilgi Kupası',
  opensAt: iso(start - 1000), closesAt: iso(start + close), open, maxScore: 6,
  rows: [{ rank: 1, display_name: 'Örnek A', score: 0, mine: true },
    { rank: 1, display_name: 'Örnek B', score: 0, mine: false }],
})

function environment(t) {
  const window = new EventTarget()
  const document = Object.assign(new EventTarget(), { hidden: false })
  const navigator = { onLine: true }
  const timers = new Map()
  const stops = []
  t.after(() => stops.forEach(stop => stop()))
  let now = start
  let id = 0
  window.setTimeout = (callback, delay) => {
    const handle = ++id
    timers.set(handle, { callback, time: now + delay })
    return handle
  }
  window.clearTimeout = handle => timers.delete(handle)
  for (const [name, value] of Object.entries({ window, document, navigator })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original)
      else delete globalThis[name]
    })
  }
  t.mock.method(Date, 'now', () => now)
  const flush = async () => { await Promise.resolve(); await Promise.resolve() }

  return {
    window, document, navigator, flush,
    track(watch) { stops.push(watch.stop) },
    async advance(ms) {
      const end = now + ms
      while (timers.size) {
        const [handle, timer] = [...timers].sort((a, b) => a[1].time - b[1].time)[0]
        if (timer.time > end) break
        now = timer.time
        timers.delete(handle)
        timer.callback()
        await flush()
      }
      now = end
    },
  }
}

test('Kapanışta okur, sıfır puanlı eşit sırayı korur ve yeni kupayı kendiliğinden yükler', async t => {
  const env = environment(t)
  const snapshots = []
  const open = cup('first', 2000)
  const closed = cup('first', 2000, false)
  const next = { ...cup('second', 120_000), rows: [] }
  const responses = [[open], [closed], [next], []]
  const watch = watchCurrentCups(async () => responses.shift(), result => snapshots.push(result))
  env.track(watch)
  await env.flush()
  assert.deepEqual(snapshots, [{ status: 'ready', cups: [open] }])
  await env.advance(2499)
  assert.equal(snapshots.length, 1)
  await env.advance(1)
  assert.deepEqual(snapshots.at(-1), { status: 'ready', cups: [closed] })
  await env.advance(30_000)
  assert.deepEqual(snapshots.at(-1), { status: 'ready', cups: [next] })
  await env.advance(30_000)
  assert.deepEqual(snapshots.at(-1), { status: 'ready', cups: [] })
})

test('Gizli sekmede ve çevrimdışıyken istek yapmaz, dönüşte tek istek gönderir', async t => {
  const env = environment(t)
  env.document.hidden = true
  env.navigator.onLine = false
  const snapshots = []
  let calls = 0
  let receive
  const watch = watchCurrentCups(() => {
    calls++
    return new Promise(resolve => { receive = resolve })
  }, result => snapshots.push(result))
  env.track(watch)
  assert.equal(calls, 0)
  env.document.hidden = false
  env.document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(calls, 0)
  assert.deepEqual(snapshots, [{ status: 'error' }])
  env.navigator.onLine = true
  env.window.dispatchEvent(new Event('online'))
  env.window.dispatchEvent(new Event('focus'))
  assert.equal(calls, 1)
  receive([])
  await env.flush()
  assert.deepEqual(snapshots.at(-1), { status: 'ready', cups: [] })
})

test('Hata sonrası elle yeniden denenir. Durdurulan isteğin verisi yeni oturuma ulaşmaz', async t => {
  const env = environment(t)
  const snapshots = []
  let calls = 0
  let receive
  const watch = watchCurrentCups(async () => {
    if (++calls === 1) throw new Error('ağ')
    return new Promise(resolve => { receive = resolve })
  }, result => snapshots.push(result))
  env.track(watch)
  await env.flush()
  assert.deepEqual(snapshots, [{ status: 'error' }])
  void watch.refresh()
  assert.equal(calls, 2)
  watch.stop()
  receive([cup('old', 60_000)])
  await env.flush()
  await env.advance(60_000)
  assert.deepEqual(snapshots, [{ status: 'error' }])
  assert.equal(calls, 2)
})

test('Teslim, sonuç ve yarış girişi aynı öğrenciye açık güncel kupayla eşleşmeli', () => {
  const ready = { ...cup('new', 120_000), entry: 'winter' }
  assert.equal(canPlayWinter(ready, 'new', 3), true)
  assert.equal(canPlayWinter(ready, 'old', 3), false)
  assert.equal(canPlayWinter(ready, 'new', 4), false)
  assert.equal(canPlayWinter(null, 'new', 3), false)
  for (const delta of [{ open: false }, { entry: 'homework' }, { entry: 'unavailable' }, { entry: undefined }]) {
    assert.equal(canPlayWinter({ ...ready, ...delta }, 'new', 3), false)
  }
})
