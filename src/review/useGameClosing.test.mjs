import assert from 'node:assert/strict'
import { test } from 'node:test'
import { iceContestReader, iceContestStatus, otherMatchEnd } from './useGameClosing.ts'

const minute = 60_000
const serverStart = Date.parse('2026-12-28T16:59:00Z')
const iso = (time) => new Date(time).toISOString()
const prize = ({ finish = 2_000, server = 0, final = false, winners = [] } = {}) => ({
  closes_at: iso(serverStart + finish),
  server_now: iso(serverStart + server),
  final,
  winners,
})

function environment(t) {
  const window = new EventTarget()
  const document = Object.assign(new EventTarget(), { hidden: false })
  const navigator = { onLine: true }
  const timers = new Map()
  const stops = []
  t.after(() => stops.forEach(stop => stop()))
  let now = 0
  let sequence = 0
  window.setTimeout = (run, delay) => {
    const id = ++sequence
    timers.set(id, { run, at: now + delay })
    return id
  }
  window.clearTimeout = id => timers.delete(id)
  for (const [name, value] of Object.entries({ window, document, navigator })) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, value })
    t.after(() => descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete globalThis[name])
  }
  t.mock.method(performance, 'now', () => now)
  const flush = async () => { await Promise.resolve(); await Promise.resolve() }
  return {
    window, document, navigator, flush,
    track(reader) { stops.push(reader.stop) },
    async advance(ms) {
      const until = now + ms
      while (timers.size) {
        const [id, timer] = [...timers].sort((a, b) => a[1].at - b[1].at)[0]
        if (timer.at > until) break
        now = timer.at
        timers.delete(id)
        timer.run()
        await flush()
      }
      now = until
      await flush()
    },
  }
}

for (const skew of [-60 * minute, 60 * minute]) {
  test('Cihaz saati ' + (skew < 0 ? 'geri' : 'ileri') + ' olsa da kapanış ve kesin kupa sunucuyu izler', async (t) => {
    const env = environment(t)
    t.mock.method(Date, 'now', () => serverStart + skew)
    const seen = []
    let reads = 0
    const final = prize({ server: 2_000, final: true, winners: [{ rank: 1, display_name: 'Örnek', mine: true, stars: 6 }] })
    let resolveFinal
    const later = new Promise(resolve => { resolveFinal = resolve })
    let resolveFirst
    const first = new Promise(resolve => { resolveFirst = resolve })
    const reader = iceContestReader('A', async () => ++reads === 1 ? first : later, state => seen.push(state))
    env.track(reader)
    reader.update({ active: true, targetClosesAt: final.closes_at })
    await env.advance(400)
    assert.equal(reads, 1)
    assert.deepEqual(seen, [])
    resolveFirst(prize())
    await env.flush()
    assert.equal(seen.at(-1).closedFor, undefined)
    await env.advance(1_999)
    assert.equal(reads, 1)
    await env.advance(1)
    assert.equal(reads, 2)
    assert.equal(seen.at(-1).closedFor, Date.parse(final.closes_at))
    assert.equal(seen.at(-1).prizes.final, false)
    resolveFinal(final)
    await env.flush()
    assert.equal(seen.at(-1).prizes, final)
    env.window.dispatchEvent(new Event('focus'))
    await env.advance(20 * minute)
    assert.equal(reads, 2)
  })
}

test('Pasif ekranda örnek korunur ve süre dolar; okuma etkin ekrana dönünce yapılır', async (t) => {
  const env = environment(t)
  let reads = 0
  const seen = []
  const reader = iceContestReader('A', async () => ++reads === 1 ? prize() : prize({ server: 3_000, final: true }),
    state => seen.push(state))
  env.track(reader)
  reader.update({ active: false })
  await env.advance(250)
  assert.equal(reads, 0)
  reader.update({ active: true })
  await env.advance(0)
  assert.equal(reads, 1)
  reader.update({ active: false })
  await env.advance(3_000)
  assert.equal(reads, 1)
  assert.equal(seen.at(-1).closedFor, Date.parse(prize().closes_at))
  reader.update({ active: true })
  await env.advance(0)
  assert.equal(reads, 2)
  assert.equal(seen.at(-1).prizes.final, true)
})

test('Çevrimdışı/kapalı sekme istek yapmaz, hata ardından gelen çevrimiçi ve odak tek okumayla toparlar', async (t) => {
  const env = environment(t)
  const seen = []
  let reads = 0
  env.document.hidden = true
  const open = prize({ finish: 30 * minute })
  const reader = iceContestReader('A', async () => {
    if (++reads === 1) throw new Error('bağlantı')
    return open
  }, state => seen.push(state))
  env.track(reader)
  reader.update({ active: true, targetClosesAt: open.closes_at })
  await env.advance(minute)
  assert.equal(reads, 0)
  env.document.hidden = false
  env.document.dispatchEvent(new Event('visibilitychange'))
  await env.flush()
  assert.equal(reads, 1)
  // İlk saat bilgisi yokken giriş açılmaz.
  assert.deepEqual(seen, [])
  env.navigator.onLine = false
  env.window.dispatchEvent(new Event('offline'))
  await env.advance(2 * minute)
  assert.equal(reads, 1)
  env.navigator.onLine = true
  env.window.dispatchEvent(new Event('online'))
  env.window.dispatchEvent(new Event('focus'))
  env.document.dispatchEvent(new Event('visibilitychange'))
  await env.advance(0)
  assert.equal(reads, 2)
  assert.equal(seen.at(-1).prizes, open)
  await env.advance(1_000)
  assert.equal(reads, 2)
})

test('Boş yanıt hedefsiz ekranda bekler, hedef tanınınca ve bağlantı dönünce yeniden okunur', async (t) => {
  const env = environment(t)
  let reads = 0
  const reader = iceContestReader('A', async () => { reads++; return null }, () => {})
  env.track(reader)
  reader.update({ active: true })
  await env.advance(0)
  assert.equal(reads, 1)
  env.window.dispatchEvent(new Event('focus'))
  await env.advance(15 * minute)
  assert.equal(reads, 1)
  reader.update({ active: true, targetClosesAt: prize().closes_at })
  await env.advance(0)
  assert.equal(reads, 2)
  env.navigator.onLine = false
  env.window.dispatchEvent(new Event('offline'))
  await env.advance(2_000)
  env.navigator.onLine = true
  env.window.dispatchEvent(new Event('online'))
  env.window.dispatchEvent(new Event('focus'))
  await env.advance(2_999)
  assert.equal(reads, 2)
  await env.advance(1)
  assert.equal(reads, 3)
  await env.advance(minute - 1)
  assert.equal(reads, 3)
  await env.advance(1)
  assert.equal(reads, 4)
  reader.update({ active: false })
  await env.advance(20 * minute)
  assert.equal(reads, 4)
})

test('İlk istek sürerken hedef tanınırsa boş yanıt kısa aralıktan sonra yeniden okunur', async (t) => {
  const env = environment(t)
  let reads = 0
  let resolveFirst
  const first = new Promise(resolve => { resolveFirst = resolve })
  const reader = iceContestReader('A', async () => ++reads === 1 ? first : null, () => {})
  env.track(reader)
  reader.update({ active: true })
  await env.advance(2_000)
  reader.update({ active: true, targetClosesAt: prize().closes_at })
  resolveFirst(null)
  await env.flush()
  await env.advance(2_999)
  assert.equal(reads, 1)
  await env.advance(1)
  assert.equal(reads, 2)
})

test('Vade öncesi başlayan gecikmiş okuma oyunu yeniden açmaz ve sonuca hemen tekrar bakar', async (t) => {
  const env = environment(t)
  const seen = []
  const open = prize({ finish: 10_000 })
  const stale = prize({ finish: 10_000, server: 8_000 })
  const final = prize({ finish: 10_000, server: 72_000, final: true })
  let resolveStale
  let reads = 0
  const reader = iceContestReader('A', async () => {
    switch (++reads) {
      case 1: return open
      case 2: return new Promise(resolve => { resolveStale = resolve })
      case 3: return stale
      default: return final
    }
  }, state => seen.push(state))
  env.track(reader)
  reader.update({ active: true, targetClosesAt: open.closes_at })
  await env.advance(8_000)
  env.window.dispatchEvent(new Event('focus'))
  assert.equal(reads, 2)
  await env.advance(2_000)
  const closedFor = Date.parse(open.closes_at)
  assert.equal(seen.at(-1).closedFor, closedFor)
  await env.advance(2_000)
  resolveStale(stale)
  await env.advance(0)
  await env.flush()
  assert.equal(reads, 3)
  assert.equal(seen.at(-1).closedFor, closedFor)
  assert.equal(seen.at(-1).prizes.final, false)
  await env.advance(minute - 1)
  assert.equal(reads, 3)
  await env.advance(1)
  assert.equal(reads, 4)
  assert.equal(seen.at(-1).prizes, final)
  assert.ok(seen.slice(1).every(state => state.closedFor === closedFor))
})

test('Ödül yanıtı boşaldığında eski saat yeni oturumun kapanışına taşınmaz', async (t) => {
  const env = environment(t)
  const published = []
  const open = prize()
  let reads = 0
  const first = iceContestReader('A', async () => ++reads === 1 ? open : null,
    state => published.push(['A', state]))
  first.update({ active: true, targetClosesAt: open.closes_at })
  await env.advance(2_000)
  assert.equal(published.at(-1)[1].prizes, null)
  first.stop()
  const second = iceContestReader('B', async () => null, state => published.push(['B', state]))
  env.track(second)
  second.update({ active: true, targetClosesAt: open.closes_at })
  await env.advance(2 * minute)
  assert.ok(published.filter(([token]) => token === 'B').every(([, state]) => state.prizes === null && state.closedFor === undefined))
})

test('Oturum değişince eski kupalar ve eski oturum hatası yeni ekrana taşınmaz', async (t) => {
  const env = environment(t)
  const published = []
  const expired = []
  let stale
  const first = iceContestReader('A', () => new Promise((_, reject) => { stale = reject }), state => published.push(['A', state]))
  first.update({ active: true, onSessionExpired: () => expired.push('A') })
  await env.advance(0)
  first.stop()
  const second = iceContestReader('B', async () => prize({ server: 2_000, final: true }), state => published.push(['B', state]))
  env.track(second)
  second.update({ active: true, onSessionExpired: () => expired.push('B') })
  await env.advance(0)
  stale(new Error('OTURUM_YOK'))
  await env.flush()
  assert.deepEqual(expired, [])
  assert.deepEqual(published.map(([token]) => token), ['B'])
})


for (const emptyFirst of [false, true]) {
  test('Yoldayken vadesi geçen ilk açık yanıtla yeni oyuna izin verilmez' + (emptyFirst ? ' (ilk okuma boş)' : ''), async t => {
    const env = environment(t)
    const seen = []
    let reads = 0
    const open = prize({ finish: 10_000, server: 8_000 })
    const final = prize({ finish: 10_000, server: 12_100, final: true })
    const end = Date.parse(open.closes_at)
    let stale, fresh
    const reader = iceContestReader('A', async () => {
      if (++reads === 1 && emptyFirst) return null
      if (reads === (emptyFirst ? 2 : 1)) return new Promise(resolve => { stale = resolve })
      return new Promise(resolve => { fresh = resolve })
    }, state => seen.push(state))
    env.track(reader)
    reader.update({ active: true })
    await env.advance(0)
    if (emptyFirst) await env.advance(5_000)
    reader.update({ active: true, targetClosesAt: open.closes_at })
    await env.advance(4_000)
    stale(open)
    await env.advance(0)
    assert.equal(reads, emptyFirst ? 3 : 2)
    assert.equal(seen.at(-1).checkingFor, end)
    assert.equal(seen.at(-1).prizes.final, false)
    fresh(final)
    await env.advance(0)
    assert.equal(seen.at(-1).checkingFor, undefined)
    assert.equal(seen.at(-1).closedFor, end)
    assert.equal(seen.at(-1).prizes, final)
  })
}

test('Yavaş ilk örnek daha yeni bir açık yanıtla doğrulanırsa maç açılır', async t => {
  const env = environment(t)
  const seen = []
  let reads = 0, delayed
  const valid = prize({ finish: 10_000, server: 9_000 })
  const reader = iceContestReader('A', async () => {
    if (++reads === 1) return new Promise(resolve => { delayed = resolve })
    return valid
  }, state => seen.push(state))
  env.track(reader)
  reader.update({ active: true, targetClosesAt: valid.closes_at })
  await env.advance(4_000)
  delayed(prize({ finish: 10_000, server: 8_000 }))
  await env.advance(0)
  await env.flush()
  assert.equal(reads, 2)
  assert.equal(seen.at(-1).checkingFor, undefined)
  assert.equal(seen.at(-1).closedFor, undefined)
  assert.equal(seen.at(-1).prizes, valid)
})

test('Her iki yanıt da geciktiğinde vade aralığında yeni giriş kapalı kalır', async t => {
  const env = environment(t)
  const seen = []
  const first = prize({ finish: 10_000, server: 500 })
  const finish = Date.parse(first.closes_at)
  const waiting = []
  const reader = iceContestReader('A', () => new Promise(resolve => waiting.push(resolve)), state => seen.push(state))
  env.track(reader)
  reader.update({ active: true, targetClosesAt: first.closes_at })
  await env.advance(3_500)
  waiting[0](first)
  await env.advance(4_500)
  env.window.dispatchEvent(new Event('focus'))
  await env.advance(1_500)
  assert.equal(seen.at(-1).checkingFor, finish)
  assert.equal(seen.at(-1).closedFor, undefined)
  await env.advance(2_500)
  waiting[1](prize({ finish: 10_000, server: 8_000 }))
  await env.advance(0)
  assert.equal(waiting.length, 3)
  assert.equal(seen.at(-1).checkingFor, finish)
  waiting[2](prize({ finish: 10_000, server: 12_000, final: true }))
  await env.advance(0)
  assert.equal(seen.at(-1).closedFor, finish)
  assert.equal(seen.at(-1).checkingFor, undefined)
})

test('İlk zaman isteği kesilirse tekrar denemeden önce yeni maç açılmaz', async t => {
  const env = environment(t)
  const seen = []
  const final = prize({ finish: 2_000, server: 2_001, final: true })
  let calls = 0
  const reader = iceContestReader('A', async () => {
    if (++calls === 1) throw new Error('ağ')
    return final
  }, state => seen.push(state))
  env.track(reader)
  reader.update({ active: true, targetClosesAt: final.closes_at })
  await env.advance(1_999)
  assert.equal(calls, 1)
  assert.deepEqual(seen, [])
  await env.advance(1)
  assert.equal(calls, 2)
  assert.equal(seen.at(-1).closedFor, Date.parse(final.closes_at))
})

test('Yalnız bu haftaki kupalı hedefte boş veya yanlış zaman yanıtı maçı açamaz', async t => {
  const env = environment(t)
  const target = '2026-12-28T17:00:00Z'
  const right = prize({ finish: minute, server: 45_000 })
  const other = prize({ finish: 1_000, server: 2_000, final: true })
  const states = []
  let reads = 0
  const reader = iceContestReader('A', async () => [null, other, right][reads++],
    snapshot => states.push(iceContestStatus(true, target, snapshot)))
  env.track(reader)
  reader.update({ active: true, targetClosesAt: target })
  await env.advance(0)
  assert.equal(states.at(-1).checking, true)
  assert.equal(states.at(-1).prizes, null)
  await env.advance(5_000)
  env.window.dispatchEvent(new Event('focus'))
  await env.advance(0)
  assert.equal(reads, 2)
  assert.equal(states.at(-1).checking, true)
  await env.advance(5_000)
  env.window.dispatchEvent(new Event('online'))
  await env.advance(0)
  assert.equal(reads, 3)
  assert.equal(states.at(-1).checking, false)
  assert.equal(states.at(-1).prizes, right)
  assert.equal(iceContestStatus(false, target).checking, false)
  assert.equal(iceContestStatus(true, other.closes_at, { prizes: null }).checking, false)
  assert.equal(iceContestStatus(true, target, { prizes: other }).checking, true)
  assert.equal(iceContestStatus(true, target, { prizes: right, closedFor: Date.parse(target) }).resultsPending, true)
})

test('Eski ek paket kendi saatinde kapanır, bu kupa ve öğretmen örneği cihaz saatini kullanmaz', () => {
  assert.equal(otherMatchEnd(true, '2026-12-28T20:00:00+03:00'), Infinity)
  assert.equal(otherMatchEnd(true, '2026-12-28T17:00:00Z'), Infinity)
  assert.equal(otherMatchEnd(false, '2026-12-27T17:00:00Z'), Infinity)
  assert.equal(otherMatchEnd(true, '2026-12-27T17:00:00Z'), Date.parse('2026-12-27T17:00:00Z'))
  assert.equal(otherMatchEnd(true, undefined), Infinity)
})

for (const [label, fields] of [
  ['saat bozuk', { server_now: 'geçersiz', final: true }],
  ['bitiş bozuk', { closes_at: '', final: true }],
  ['erken kesin sonuç', { final: true }],
  ['bitişte açık görünen maç', { server_now: iso(serverStart + minute), final: false }],
]) {
  test('Hedef tanınmadan gelen geçersiz yanıt sonraki maçı kilitlemez · ' + label, async t => {
    const env = environment(t)
    const open = prize({ finish: minute, server: 100 })
    const seen = []
    let calls = 0
    const reader = iceContestReader('A', async () => ++calls === 1 ? { ...open, ...fields } : open,
      state => seen.push(state))
    env.track(reader)
    reader.update({ active: true })
    await env.advance(0)
    assert.equal(seen.at(-1).prizes, null)
    assert.equal(seen.at(-1).closedFor, undefined)
    assert.equal(iceContestStatus(true, open.closes_at, seen.at(-1)).checking, true)
    reader.update({ active: true, targetClosesAt: open.closes_at })
    await env.advance(5_000)
    assert.equal(calls, 2)
    assert.deepEqual(iceContestStatus(true, open.closes_at, seen.at(-1)),
      { prizes: open, checking: false, closed: false, resultsPending: false })
  })
}
