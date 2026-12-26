import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after, before } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

// Örnek veri: gerçek öğrenci ya da ödev bilgisi değildir. Ağ istekleri taklittir.
let vite, HomeScreen, whenOpen, rememberOpening, single, mockApi, makeSupabaseApi
before(async () => {
  vite = await createServer({ appType: 'custom', envFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null } })
  ;({ HomeScreen } = await vite.ssrLoadModule('/src/student/HomeScreen.tsx'))
  ;({ whenOpen, rememberOpening, single } = await vite.ssrLoadModule('/src/student/assignmentOpening.ts'))
  ;({ mockApi } = await vite.ssrLoadModule('/src/data/mock.ts'))
  ;({ makeSupabaseApi } = await vite.ssrLoadModule('/src/data/supabaseApi.ts'))
})
after(() => vite?.close())

const base = {
  me: { id: 's', display_name: 'Deneme', animal: '🐱', equipped: {}, gender: 'kiz', grade: 3, stars: 0 },
  owned: [], assignment: null, my_result: null, past: [], classmates: [],
  goal: { target: 300, current: 0, reward: '' },
}
const question = { id: 'q1', type: 'tf', text: 'GİZLİ SORU', options: ['Doğru', 'Yanlış'] }
const assignment = { id: 'a1', title: 'Toplama', closes_at: '2030-01-10T12:00:00Z', questions: [question] }
const noop = () => {}
const common = (change, error = '') => {
  const html = renderToStaticMarkup(h(HomeScreen, {
    home: { ...base, ...change }, error, onRetry: noop, onStart: noop, onShowResult: noop, onShop: noop, onLogout: noop,
    token: 't', mediaDrafts: new Map(),
  }))
  // Hemen arkasındaki bağımsız Mangala bölümünün düğmelerini ödevden ayır.
  const start = html.indexOf('hw-common-title')
  const end = html.indexOf('</section>', start)
  assert.ok(start >= 0 && end > start)
  return html.slice(start, end)
}

test('planlı ödev tek satırda Türkiye saatiyle görünür, Başla ve Yeni çıkmaz', () => {
  for (const [at, day, clock] of [
    ['2026-12-18T12:00:00+00:00', '18 Aralık Cuma', '15.00'],
    ['2026-12-18T21:30:00+00:00', '19 Aralık Cumartesi', '00.30'], // UTC'de önceki gün
    ['2027-01-03T06:05:00+00:00', '3 Ocak Pazar', '09.05'],
  ]) {
    const html = common({ next_opens_at: at })
    assert.equal(html.split('Haftalık tekrar').length, 2)
    assert.ok(html.includes(`${day} günü açılacak`), html)
    assert.ok(html.includes(`Saat ${clock}</time>`), html)
    assert.doesNotMatch(html, /Başla|Yeni<|hw-alert|açık ortak ödev yok/)
  }
  assert.match(common({ next_opens_at: '2026-12-18T12:00:00Z' }, 'Bağlantı yok'), /Haftalık tekrar[^]*Yeniden dene/)
})

test('planlı konular ayrı satırda, ortak açılış tek ve düğmesiz', () => {
  const html = common({
    next_opens_at: '2026-12-18T21:30:00Z',
    next_topics: ['Saat okuma', 'Büyük harflerin kullanımı'],
  })
  assert.match(html, /<li[^>]*>Saat okuma<\/li><li[^>]*>Büyük harflerin kullanımı<\/li>/)
  assert.match(html, /19 Aralık Cumartesi günü açılacak/)
  assert.equal((html.match(/<time/g) ?? []).length, 1)
  assert.match(html, /Saat 00.30<\/time>/)
  assert.doesNotMatch(html, /<button|! Yeni|Haftalık tekrar/)
})

test('açık ödevin teslim saati ve konuya göre doğrulanmış taslak ilerlemesi', (t) => {
  const weekly = {
    ...assignment,
    title: 'Matematik ve Türkçe 18.12.26–19.12.26 Saat okuma / Büyük harflerin kullanımı',
    closes_at: '2026-12-18T21:30:00Z',
    questions: [
      { ...question, id: 'q1', text: 'Matematik · Bir' },
      { ...question, id: 'q2', text: 'Matematik · İki' },
      { ...question, id: 'q3', text: 'Türkçe · Üç' },
      { ...question, id: 'q4', text: 'Türkçe · Dört' },
    ],
  }
  let draft = { answers: { q1: 0, q2: 9, q3: 0, silindi: 0 }, i: 2 }
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (key) => key === 'odev-rotasi:taslak:s:a1' ? JSON.stringify(draft) : null }, configurable: true,
  })
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
    else delete globalThis.localStorage
  })
  const partial = common({ assignment: weekly })
  assert.equal((partial.match(/Son teslim/g) ?? []).length, 1)
  assert.match(partial, /19 Ara · 00.30/)
  assert.match(partial, /Saat okuma<small>1\/2 soru işaretlendi<\/small>[^]*?>Devam et/)
  assert.match(partial, /Büyük harflerin kullanımı<small>1\/2 soru işaretlendi<\/small>[^]*?>Devam et/)
  draft = { answers: { q1: 0, q2: 1 }, i: 0 }
  const mixed = common({ assignment: weekly })
  assert.match(mixed, /Saat okuma<small>2\/2 soru işaretlendi<\/small>[^]*?>Kontrol et/)
  assert.match(mixed, /Büyük harflerin kullanımı<\/span>[^]*?>Başla/)
  draft = { answers: { q1: 0, q2: 1, q3: 0, q4: 1 }, i: 3 }
  const fullyMarked = common({ assignment: weekly })
  assert.equal((fullyMarked.match(/Kontrol et/g) ?? []).length, 2)
  assert.doesNotMatch(fullyMarked, /Tamamladın/)
  const submitted = common({ assignment: weekly, my_result: { correct: 2, total: 4, stars_earned: 2, items: [] } })
  assert.match(submitted, /Tamamladın/)
  assert.doesNotMatch(submitted, /Başla|Devam et|Kontrol et/)
})

test('açık ödev ve boş durum eskisi gibi', () => {
  const open = common({ assignment, next_opens_at: '2026-12-18T12:00:00Z' })
  assert.match(open, /Başla/)
  assert.match(open, /Yeni/)
  assert.doesNotMatch(open, /açılacak/)
  assert.match(common({}), /takvimine ulaşılamadı[^]*Yeniden dene/)
  assert.doesNotMatch(common({}), /açık ortak ödev yok/)
  for (const change of [{ next_opens_at: null }]) {
    assert.match(common(change), /Şu an açık ortak ödev yok\./)
    assert.doesNotMatch(common(change), /Haftalık tekrar/)
  }
})

// --- Saat bekleme ---
const MINUTE = 60_000
function watch(t, { at, once, ready = () => true }) {
  const add = { window: new EventTarget(), document: new EventTarget() }
  const old = { window: globalThis.window, document: globalThis.document }
  Object.assign(globalThis, add)
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 })
  const calls = []
  const stop = whenOpen(at, ready, () => calls.push(Date.now()), once)
  t.after(() => { stop(); Object.assign(globalThis, old) })
  return { calls, stop, pass: (ms) => { for (let left = ms; left > 0; left -= 1000) t.mock.timers.tick(Math.min(left, 1000)) } }
}

test('saat gelmeden istek yok, gelince bir kez bakar ve durdurulunca susar', (t) => {
  const { calls, pass, stop } = watch(t, { at: 10 * MINUTE })
  window.dispatchEvent(new Event('focus'))
  pass(10 * MINUTE - 1000)
  assert.deepEqual(calls, [])
  pass(1000)
  assert.deepEqual(calls, [10 * MINUTE])
  stop()
  window.dispatchEvent(new Event('focus'))
  pass(60 * MINUTE)
  assert.equal(calls.length, 1)
})

test('setTimeout sınırını aşan uzun bekleyiş erken istek atmaz', (t) => {
  const at = 40 * 24 * 60 * MINUTE
  const { calls } = watch(t, { at })
  for (let i = 0; i < 40 * 24 * 60 - 1; i++) t.mock.timers.tick(MINUTE)
  assert.equal(calls.length, 0)
  t.mock.timers.tick(MINUTE)
  assert.deepEqual(calls, [at])
})

test('ödev açılmadıysa istekler seyrekleşir, art arda dönüşler istek yağdırmaz', (t) => {
  const { calls, pass } = watch(t, { at: 1000 })
  pass(60.5 * MINUTE)
  const gaps = calls.slice(1).map((time, i) => time - calls[i])
  assert.deepEqual(gaps.slice(0, 4), [15_000, 30_000, 60_000, 120_000])
  assert.ok(gaps.length > 4 && gaps.slice(4).every((gap) => gap === 120_000), String(gaps))
  const before = calls.length
  for (let i = 0; i < 20; i++) {
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
  }
  assert.equal(calls.length, before + 1)
})

test('uykudan dönünce zamanlayıcıyı beklemeden bakar', (t) => {
  const { calls } = watch(t, { at: 5 * MINUTE })
  t.mock.timers.setTime(3 * 60 * MINUTE) // saat ilerledi, zamanlayıcılar uykudaydı
  assert.equal(calls.length, 0)
  document.dispatchEvent(new Event('visibilitychange'))
  window.dispatchEvent(new Event('focus'))
  assert.deepEqual(calls, [3 * 60 * MINUTE])
})

test('sekme gizliyken ya da kayıt sürerken beklenir, bitince bakılır', (t) => {
  let busy = true
  const { calls, pass } = watch(t, { at: 1000, ready: () => !busy })
  pass(10 * MINUTE)
  window.dispatchEvent(new Event('focus'))
  assert.equal(calls.length, 0)
  busy = false
  pass(5000)
  assert.equal(calls.length, 1)
})

test('tek seferlik bakış yinelenmez', (t) => {
  const { calls, pass } = watch(t, { at: 2000, once: true })
  pass(60 * MINUTE)
  window.dispatchEvent(new Event('focus'))
  assert.deepEqual(calls, [2000])
})

test('saat öğrenilemezse son bilinen kalır; kesin yok, açık ödev ve başka öğrenci siler', () => {
  const at = '2030-01-01T12:00:00Z'
  const last = rememberOpening(null, 's', false, at)
  assert.deepEqual(last, { id: 's', at })
  assert.equal(rememberOpening(last, 's', false, undefined), last)
  assert.equal(rememberOpening(last, 's', false, null), null)
  assert.equal(rememberOpening(last, 's', true, undefined), null)
  assert.equal(rememberOpening(last, 'x', false, undefined), null)
  assert.equal(rememberOpening(null, 's', false, undefined), null)
})

test('süren okuma varken ikinci istek çıkmaz, hata da kilidi bırakır', async () => {
  let calls = 0, finish
  const read = single(() => { calls++; return new Promise((ok, fail) => { finish = { ok, fail } }) })
  const first = read()
  assert.equal(read(), first)
  assert.equal(calls, 1)
  assert.equal(read.busy(), true)
  finish.fail(new Error('ağ yok'))
  await assert.rejects(first, /ağ yok/)
  assert.equal(read.busy(), false)
  const second = read()
  assert.equal(calls, 2)
  finish.ok()
  await second
})

// --- Veri katmanı ---
async function live(t, respond) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const name = new URL(input instanceof Request ? input.url : input).pathname.split('/').pop()
    calls.push([name, JSON.parse(init.body)])
    return respond(name, init)
  })
  const result = await makeSupabaseApi('https://test.invalid', 'anon-test', 'TEST').home('T')
  return { result, names: calls.map(([name]) => name), calls }
}

const combinedRpc = 'student_home_with_schedule'
const absent = () => Response.json({ code: 'PGRST202', message: 'yok' }, { status: 404 })
const unauthorized = () => Response.json({ code: 'P0001', message: 'OTURUM_YOK' }, { status: 400 })

test('canlı: ilk ziyarette planlı, tam saatinde açılan veya boş ödev tek yanıtta gelir', async (t) => {
  const at = '2026-12-18T12:00:00+00:00'
  const topics = ['Saat okuma', 'Büyük harflerin kullanımı']
  for (const expected of [
    { ...base, next_opens_at: at, next_topics: topics },
    { ...base, next_opens_at: at },
    { ...base, assignment },
    { ...base, next_opens_at: null },
  ]) {
    const result = await live(t, (name) => {
      assert.equal(name, combinedRpc)
      return Response.json(expected)
    })
    assert.deepEqual(result.calls, [[combinedRpc, { p_token: 'T' }]])
    assert.deepEqual(result.result, expected)
  }
})

test('canlı: 0033 kurulmadıysa öğrenci ekranı ve 0030 çalışır', async (t) => {
  const at = '2026-12-18T12:00:00+00:00'
  const legacy = (next, home = base) => live(t, (name) => {
    if (name === combinedRpc) return absent()
    if (name === 'student_home') return Response.json(home)
    assert.equal(name, 'next_assignment_open')
    return next()
  })
  const planned = await legacy(() => Response.json(at))
  assert.deepEqual(planned.result, { ...base, next_opens_at: at })
  assert.deepEqual(planned.calls, [[combinedRpc, { p_token: 'T' }], ['student_home', { p_token: 'T' }], ['next_assignment_open', { p_token: 'T' }]])
  assert.deepEqual((await legacy(() => Response.json(null))).result, { ...base, next_opens_at: null })
  const open = await legacy(() => assert.fail('saat istenmemeliydi'), { ...base, assignment })
  assert.deepEqual(open.names, [combinedRpc, 'student_home'])
  assert.deepEqual(open.result, { ...base, assignment })
  for (const next of [
    absent,
    () => Response.json({ message: 'x' }, { status: 400 }),
    () => { throw new TypeError('ağ yok') },
    () => Response.json('infinity'),
  ]) assert.deepEqual((await legacy(next)).result, base)
})

test('canlı: oturum hataları gizlenmez; 0033 ağ hatası eski sunucu sayılmaz', async (t) => {
  await assert.rejects(live(t, (name) => {
    assert.equal(name, combinedRpc)
    return unauthorized()
  }), /OTURUM_YOK/)
  await assert.rejects(live(t, (name) => {
    assert.equal(name, combinedRpc)
    throw new TypeError('ağ yok')
  }), /ağ yok/)
  await assert.rejects(live(t, (name) => {
    if (name === combinedRpc) return absent()
    assert.equal(name, 'student_home')
    return unauthorized()
  }), /OTURUM_YOK/)
  await assert.rejects(live(t, (name) => {
    if (name === combinedRpc) return absent()
    if (name === 'student_home') return Response.json(base)
    assert.equal(name, 'next_assignment_open')
    return unauthorized()
  }), /OTURUM_YOK/)
})

test('canlı: eski sunucuda yanıt vermeyen saat isteği ekranı bekletmez', async (t) => {
  const hang = (init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)))
  const timeout = AbortSignal.timeout.bind(AbortSignal)
  const waits = []
  t.mock.method(AbortSignal, 'timeout', (ms) => { waits.push(ms); return timeout(20) }) // testi bekletme
  const alive = setTimeout(noop, 2000) // AbortSignal.timeout süreci ayakta tutmaz
  assert.deepEqual((await live(t, (name, init) => {
    if (name === combinedRpc) return absent()
    if (name === 'student_home') return Response.json(base)
    return hang(init)
  })).result, base)
  clearTimeout(alive)
  assert.deepEqual(waits, [4000])
})

test('demo: planlı, açık, yok ve diğer sınıf', async (t) => {
  const data = new Map()
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) }
  const old = globalThis.localStorage
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true })
  t.after(() => Object.defineProperty(globalThis, 'localStorage', { value: old, configurable: true, writable: true }))
  const { students } = await mockApi.roster('')
  const pins = new Map(JSON.parse(data.get('odevrotasi_demo_v1')).students.map((s) => [s.id, s.pin]))
  const enter = (grade) => { const { id } = students.find((s) => s.grade === grade); return mockApi.login('', id, pins.get(id)) }
  const [third, fourth] = [await enter(3), await enter(4)]
  for (const a of await mockApi.tAssignments()) await mockApi.tDeleteAssignment(a.id)
  const from = (hours) => new Date(Date.now() + hours * 3600e3).toISOString()
  const save = (opens_at, title = 'GİZLİ BAŞLIK') => mockApi.tSaveAssignment({
    grade: 3, title, opens_at, closes_at: from(200), questions: [{ ...question, answer: 0 }],
  })

  assert.equal((await mockApi.home(third)).next_opens_at, null)
  const soon = from(5)
  await save(from(50)); await save(soon)
  const planned = await mockApi.home(third)
  assert.equal(planned.next_opens_at, soon)
  assert.equal(planned.assignment, null)
  assert.doesNotMatch(JSON.stringify(planned), /GİZLİ/)
  assert.equal((await mockApi.home(fourth)).next_opens_at, null)
  for (const title of [
    'Matematik ve Türkçe 18.12.26–19.12.26 Boş / ',
    'Matematik ve Türkçe 18.12.26–19.12.26 Bir / İki / Üç',
    'Matematik ve Türkçe 18.12.26–19.12.26 Bir / İki\n',
  ]) {
    const earlier = from(3)
    await save(earlier, title)
    const malformed = await mockApi.home(third)
    assert.equal(malformed.next_opens_at, earlier)
    assert.equal(malformed.next_topics, undefined)
    await mockApi.tDeleteAssignment((await mockApi.tAssignments()).find((a) => a.opens_at === earlier).id)
  }
  const earliest = from(2)
  const title = 'Matematik ve Türkçe 18.12.26–19.12.26 Saat okuma / Büyük harflerin kullanımı'
  await save(earliest, title)
  const weekly = await mockApi.home(third)
  assert.equal(weekly.next_opens_at, earliest)
  assert.deepEqual(weekly.next_topics, ['Saat okuma', 'Büyük harflerin kullanımı'])
  assert.equal(weekly.assignment, null)
  assert.doesNotMatch(JSON.stringify(weekly), /GİZLİ|Matematik|18\.12\.26/)
  await save(from(-1))
  const open = await mockApi.home(third)
  assert.ok(open.assignment)
  assert.ok(!('next_opens_at' in open))
  await assert.rejects(mockApi.home('yok'), /OTURUM_YOK/)
})

test('0030 tek kurulumda aynen ve bir kez bulunur, yalnız okur', () => {
  const read = (path) => readFileSync(new URL('../supabase/' + path, import.meta.url), 'utf8')
  const migration = read('migrations/0030_sonraki_odev_saati.sql').trim()
  assert.equal(read('KURULUM_TEK_SEFER.sql').split(migration).length, 2)
  assert.doesNotMatch(migration, /\b(insert|update|delete|alter|drop|student_home)\b/i)
})

test('0033 tek kurulumda 0032 ile 0034 arasında yer alır ve yalnız okur', () => {
  const read = (path) => readFileSync(new URL('../supabase/' + path, import.meta.url), 'utf8').trim()
  const migration = read('migrations/0033_planli_konular.sql')
  const setup = read('KURULUM_TEK_SEFER.sql')
  assert.equal(setup.split(migration).length, 2)
  assert.ok(setup.indexOf('-- 0032:') < setup.indexOf(migration))
  assert.ok(setup.indexOf(migration) < setup.indexOf('-- 0034:'))
  assert.doesNotMatch(migration, /\b(insert|update|delete|alter|drop|questions|answers)\b/i)
})
