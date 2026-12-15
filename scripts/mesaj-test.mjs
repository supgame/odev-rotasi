import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after, before } from 'node:test'
import { act, createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

// Örnek veri: gerçek öğrenci bilgisi değildir. Ağ istekleri taklittir, .env okunmaz.
let vite, Classmates, api, mockApi, makeSupabaseApi, helpers, notes, ERR
const data = new Map()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: {
  getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k),
} })
before(async () => {
  vite = await createServer({ appType: 'custom', envFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null } })
  const load = (path) => vite.ssrLoadModule(path)
  ;({ Classmates } = await load('/src/student/Classmates.tsx'))
  ;({ api } = await load('/src/data/api.ts'))
  ;({ mockApi } = await load('/src/data/mock.ts'))
  ;({ makeSupabaseApi } = await load('/src/data/supabaseApi.ts'))
  ;({ ERR } = await load('/src/data/types.ts'))
  helpers = await load('/src/student/classmateMessages.ts')
  notes = await load('/src/data/messages.ts')
})
after(() => vite?.close())

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const fails = (promise, code) => assert.rejects(promise, (e) => e.message === code)

// --- Veri ---
async function demo(...names) {
  data.clear()
  const { students } = await mockApi.roster('')
  const id = Object.fromEntries(students.map((s) => [s.display_name, s.id]))
  const token = {}
  for (const name of names) token[name] = await mockApi.login('', id[name], '1234')
  return { id, token }
}
const note = (code) => ({ id: helpers.uuid(), note: code })
const own = (text) => ({ id: helpers.uuid(), text })

test('demo: hazır ve serbest mesajlar doğrudan ulaşır', async () => {
  const { id, token } = await demo('Ali', 'Ayşe', 'Elif')
  const first = note('merhaba')
  const sent = await mockApi.sendMessage(token.Ali, id.Ayşe, first) // 3. ve 4. sınıf birlikte
  assert.deepEqual(await mockApi.sendMessage(token.Ali, id.Ayşe, first), sent)
  assert.deepEqual(await mockApi.messageCounts(token.Ayşe), { [id.Ali]: 1 })
  assert.deepEqual(await mockApi.messageCounts(token.Ali), {})
  const [got] = await mockApi.messages(token.Ayşe, id.Ali)
  assert.deepEqual(Object.keys(got).sort(), ['at', 'id', 'mine', 'note', 'status', 'text', 'unread'])
  await mockApi.readMessages(token.Elif, id.Ali, [got.id])
  assert.deepEqual(await mockApi.messageCounts(token.Ayşe), { [id.Ali]: 1 })
  await mockApi.readMessages(token.Ayşe, id.Ali, [got.id])
  assert.deepEqual(await mockApi.messageCounts(token.Ayşe), {})

  const body = 'Yarın  top getir\n' + '🎉'.repeat(160)
  const sentText = await mockApi.sendMessage(token.Ayşe, id.Ali, own(' \t' + body.replace('\n', '\r\n') + '\r  '))
  assert.equal(sentText.status, 'sent')
  assert.equal(sentText.text, body)
  assert.equal((await mockApi.messages(token.Ali, id.Ayşe)).at(-1).text, body)
  assert.deepEqual(await mockApi.messages(token.Elif, id.Ayşe), [])
  assert.deepEqual(await mockApi.messageCounts(token.Ali), { [id.Ayşe]: 1 })
  await mockApi.teacherLogin('', '')
  await mockApi.tDeleteStudent(id.Ayşe)
  assert.deepEqual(await mockApi.messageCounts(token.Ali), {})
})

test('demo: sınır, tekrar, yetki ve 30 gün', async (t) => {
  const { id, token } = await demo('Ali', 'Elif')
  await fails(mockApi.sendMessage(token.Ali, id.Ali, note('merhaba')), 'ARKADAS_YOK')
  await fails(mockApi.messages(token.Ali, 'yok'), 'ARKADAS_YOK')
  await fails(mockApi.sendMessage(token.Ali, id.Ayşe, own('Merhaba')), 'ARKADAS_HAZIR_DEGIL')
  await fails(mockApi.messages(token.Ali, id.Ayşe), 'ARKADAS_HAZIR_DEGIL')
  await fails(mockApi.messageCounts('yok'), 'OTURUM_YOK')
  for (const bad of [note('bilinmeyen'), own('   '), own('a\u0001b'), { id: 'x' }, { id: 'x', note: 'merhaba', text: 'iki' }]) {
    await fails(mockApi.sendMessage(token.Ali, id.Elif, bad), 'MESAJ_GECERSIZ')
  }
  await fails(mockApi.sendMessage(token.Ali, id.Elif, own('😀'.repeat(16385))), 'MESAJ_BUYUK')
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  for (let i = 0; i < 5; i++) await mockApi.sendMessage(token.Ali, id.Elif, own('evet'))
  assert.equal((await mockApi.messages(token.Elif, id.Ali)).length, 5)
  await fails(mockApi.sendMessage(token.Ali, id.Elif, note('olur')), 'MESAJ_HIZLI')
  t.mock.timers.tick(61e3)
  await mockApi.sendMessage(token.Ali, id.Elif, note('olur'))
  await fails(mockApi.sendMessage(token.Ali, id.Elif, note('olur')), 'MESAJ_TEKRAR')
  for (let i = 0; i < 24; i++) { t.mock.timers.tick(11 * 60e3); await mockApi.sendMessage(token.Ali, id.Elif, note('olur')) }
  await fails(mockApi.sendMessage(token.Ali, id.Elif, note('tebrik')), 'MESAJ_GUNLUK')
  t.mock.timers.tick(30 * 86400e3)
  assert.deepEqual(await mockApi.messages(token.Elif, id.Ali), [])
  assert.deepEqual(await mockApi.messageCounts(token.Elif), {})
  await mockApi.sendMessage(token.Ali, id.Elif, note('merhaba'))
  assert.equal(JSON.parse(data.get('odevrotasi_demo_v1')).messages.length, 1)
})

test('mesajlı hesapta sıfırlama eski oturumu kapatır ve ilk tıklayanın PIN seçmesini önler', async () => {
  const { id, token } = await demo('Ali','Ayşe','Elif')
  await mockApi.sendMessage(token.Ali, id.Ayşe, note('merhaba'))
  await mockApi.tResetPin(id.Ayşe)
  await mockApi.tResetPin(id.Elif)
  const list = await mockApi.tStudents()
  const pin = list.find(s=>s.id===id.Ayşe).pin
  assert.match(pin, /^[0-9]{4}$/)
  assert.notEqual(pin, '1234')
  assert.equal(list.find(s=>s.id===id.Elif).pin, null)
  await fails(mockApi.messages(token.Ayşe, id.Ali), 'OTURUM_YOK')
  const next = await mockApi.login('', id.Ayşe, pin)
  assert.equal((await mockApi.messages(next, id.Ali)).length, 1)
})

test('canlı: öğretmen oturumu açıkken öğrenci mesaj istekleri anonim gider', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init)
    const path = new URL(request.url).pathname
    if (path.startsWith('/auth/')) return path.endsWith('/token')
      ? Response.json({ access_token: 'ogretmen', refresh_token: 'r', expires_in: 3600, token_type: 'bearer', user: { id: 'u' } })
      : new Response(null, { status: 204 })
    if (path === '/rest/v1/classes') return Response.json({ id: 'sinif' })
    calls.push([path.split('/').pop(), await request.json(), request.headers.get('Authorization')])
    return Response.json(null)
  })
  const live = makeSupabaseApi('https://test.invalid', 'anon', 'TEST')
  await live.teacherLogin('ogretmen@example.test', 'x')
  await live.messageCounts('T')
  await live.messages('T', 'p')
  await live.sendMessage('T', 'p', { id: 'k', note: 'merhaba' })
  await live.sendMessage('T', 'p', { id: 'k2', text: 'selam' })
  await live.readMessages('T', 'p', ['m'])
  await live.teacherLogout()
  assert.deepEqual(calls, [
    ['student_message_counts', { p_token: 'T' }, 'Bearer anon'],
    ['student_messages', { p_token: 'T', p_peer_id: 'p' }, 'Bearer anon'],
    ['student_send_message', { p_token: 'T', p_peer_id: 'p', p_client_id: 'k', p_note: 'merhaba', p_text: null }, 'Bearer anon'],
    ['student_send_message', { p_token: 'T', p_peer_id: 'p', p_client_id: 'k2', p_note: null, p_text: 'selam' }, 'Bearer anon'],
    ['student_read_messages', { p_token: 'T', p_peer_id: 'p', p_ids: ['m'] }, 'Bearer anon'],
  ])
})

test('0031 tek kurulumda aynen, bir kez ve gerçek kayıttan önce; not kodları ve hata cümleleri eş', () => {
  const migration = read('supabase/migrations/0031_sinif_mesajlari.sql').trim()
  const setup = read('supabase/KURULUM_TEK_SEFER.sql')
  assert.equal(setup.split(migration).length, 2)
  assert.ok(setup.indexOf(migration) < setup.indexOf('-- Gerçek sınıf kaydı'))
  const lists = [...migration.matchAll(/note (?:not )?in \(([^)]+)\)/g)].map((m) => m[1].match(/\w+/g))
  assert.equal(lists.length, 2)
  for (const list of lists) assert.deepEqual(list, Object.keys(notes.QUICK_NOTES))
  for (const [, code] of migration.matchAll(/raise exception '(\w+)'/g)) {
    if (code !== 'MESAJ_BEKLEYEN' && code !== 'MESAJ_YOK') assert.ok(ERR[code], code)
  }
  assert.doesNotMatch(setup + read('src/data/mock.ts') + read('src/teacher/TeacherApp.tsx'), /15 dakika/)
})

test('yardımcılar: uuid, ilk görünen mesaj, ağ hatasında sade cümle', () => {
  assert.match(helpers.uuid(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  const list = Array.from({ length: 10 }, (_, i) => ({ id: 'm' + i, unread: false }))
  assert.equal(helpers.firstShown([]), null)
  assert.equal(helpers.firstShown(list), 'm6')
  assert.equal(helpers.firstShown(list.map((m, i) => ({ ...m, unread: i === 2 }))), 'm2')
  assert.equal(helpers.messageError(new Error('TypeError: fetch'), 'Sade'), 'Sade')
  assert.equal(helpers.messageError(new Error('MESAJ_TEKRAR'), 'Sade'), ERR.MESAJ_TEKRAR)
})

// --- Ekran: React'in gerçekten çalıştığı en küçük DOM. Yerleşimi değil, davranışı sınar. ---
class Node extends EventTarget {
  constructor(type, name) { super(); this.nodeType = type; this.nodeName = name; this.childNodes = []; this.parentNode = null }
  get ownerDocument() { return globalThis.document }
  get firstChild() { return this.childNodes[0] ?? null }
  get lastChild() { return this.childNodes.at(-1) ?? null }
  get nextSibling() { const all = this.parentNode?.childNodes ?? []; return all[all.indexOf(this) + 1] ?? null }
  appendChild(n) { return this.insertBefore(n, null) }
  insertBefore(n, ref) {
    n.parentNode?.removeChild(n)
    this.childNodes.splice(ref ? this.childNodes.indexOf(ref) : this.childNodes.length, 0, n)
    n.parentNode = this
    return n
  }
  removeChild(n) { this.childNodes.splice(this.childNodes.indexOf(n), 1); n.parentNode = null; return n }
  contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false }
  get textContent() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((n) => n.textContent).join('') }
  set textContent(v) {
    if (this.nodeType === 3) { this.nodeValue = v; return }
    this.childNodes = []
    if (v) this.appendChild(globalThis.document.createTextNode(v))
  }
}
class Element extends Node {
  constructor(tag, ns) {
    super(1, tag.toUpperCase()); this.tagName = this.nodeName; this.namespaceURI = ns; this.attributes = {}
    this.style = { setProperty() {} }; this.open = false
    if (tag === 'textarea') this.value = ''
  }
  setAttribute(k, v) { this.attributes[k] = String(v) }
  removeAttribute(k) { delete this.attributes[k] }
  getAttribute(k) { return this.attributes[k] ?? null }
  hasAttribute(k) { return k in this.attributes }
  get dataset() { return { unread: this.attributes['data-unread'] } }
  querySelectorAll() { return all(this, (n) => n.hasAttribute('data-unread')) }
  showModal() { this.open = true }
  close() { this.open = false; this.dispatchEvent(new Event('close')) }
  focus() {}
}
const all = (root, match) => root.childNodes.flatMap((n) => n.nodeType === 1 ? [...(match(n) ? [n] : []), ...all(n, match)] : [])
const observers = new Set()

async function screen(t) {
  const doc = new Node(9, '#document')
  Object.assign(doc, { visibilityState: 'visible', createElement: (tag) => new Element(tag, 'http://www.w3.org/1999/xhtml'),
    createElementNS: (ns, tag) => new Element(tag, ns), createTextNode: (v) => Object.assign(new Node(3, '#text'), { nodeValue: v }) })
  const win = Object.assign(new EventTarget(), { document: doc, HTMLIFrameElement: class {}, Node, setTimeout, clearTimeout })
  doc.defaultView = win
  const set = { window: win, document: doc, IS_REACT_ACT_ENVIRONMENT: true, IntersectionObserver: class {
    constructor(cb) { this.cb = cb; this.targets = [] }
    observe(el) { this.targets.push(el); observers.add(this) }
    disconnect() { observers.delete(this) }
  } }
  const old = Object.fromEntries(Object.keys(set).map((k) => [k, globalThis[k]]))
  Object.assign(globalThis, set)
  const { createRoot } = await import('react-dom/client')
  const body = doc.appendChild(doc.createElement('div'))
  const root = createRoot(body)
  t.after(async () => { await act(async () => root.unmount()); observers.clear(); Object.assign(globalThis, old) })
  const settle = () => act(async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)) })
  const ui = {
    doc, win, settle,
    async render(node) { await act(async () => root.render(node)); await settle() },
    text: () => body.textContent,
    find: (tag, match) => all(body, (n) => n.tagName === tag.toUpperCase() && (!match || match.test(n.getAttribute('aria-label') ?? n.textContent)))[0],
    // Tarayıcıdaki gibi dokunuş kökten yakalanır.
    async click(match) {
      const el = ui.find('button', match)
      assert.ok(el, 'düğme yok: ' + match)
      assert.ok(!el.disabled && !el.hasAttribute('disabled'), 'düğme kapalı: ' + match)
      const event = Object.defineProperty(new Event('click'), 'target', { value: el })
      await act(async () => { body.dispatchEvent(event) })
      if (el.getAttribute('type') === 'submit') await act(async () => { body.dispatchEvent(Object.defineProperty(new Event('submit', { cancelable: true }), 'target', { value: all(body, (n) => n.tagName === 'FORM')[0] })) })
      await settle()
    },
    async see(visible = true, ratio = 1) { await act(async () => { for (const o of [...observers]) o.cb(o.targets.map((target) => ({ target, isIntersecting: visible, intersectionRatio: ratio }))) }); await settle() },
  }
  return ui
}
// Sunucu taklidi: her yöntem çağrıyı yazar, verilen yanıtı döner.
function server(t, replies) {
  const calls = []
  for (const name of ['messageCounts', 'messages', 'sendMessage', 'readMessages']) {
    t.mock.method(api, name, async (...args) => { calls.push([name, ...args]); return replies[name]?.(...args) })
  }
  return { calls, named: (name) => calls.filter(([n]) => n === name) }
}
const mate = (id, display_name, extra) => ({ id, display_name, animal: '🐱', equipped: {}, gender: null, ...extra })
const home = { me: { id: 'ben', display_name: 'Ben' }, classmates: [mate('z', 'Zeynep'), mate('c', 'Çınar'), mate('a', 'Ali')] }
const incoming = (id, unread = true) => ({ id, mine: false, note: 'merhaba', text: null, status: 'sent', unread, at: '2026-12-15T09:00:00Z' })
const noop = () => {}
const mates = (props) => h(Classmates, { home, token: 'T', locked: false, onLogout: noop, ...props })

test('liste: alfabetik, seçilmemiş öğrenci baş harfle, özel bilgi yok', () => {
  const html = renderToStaticMarkup(mates({ home: { ...home, classmates: [...home.classmates, mate('e', 'Ela', { gender: 'kiz', grade: 4, stars: 77 })] } }))
  assert.match(html, /Sınıf arkadaşların/)
  assert.deepEqual([...html.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1]), ['Ali', 'Çınar', 'Ela', 'Zeynep'])
  assert.doesNotMatch(html, /77|4\. sınıf|<dialog/)
  const legacy = renderToStaticMarkup(mates({ home: { ...home, classmates: [mate('e', 'Ela', { gender: null, equipped: { hat: 'hat_chef' } })] } }))
  assert.match(legacy, /class="avatar/)
  assert.equal(renderToStaticMarkup(mates({ home: { ...home, classmates: [] } })), '')
  assert.equal(renderToStaticMarkup(mates({ locked: true })).match(/disabled=""/g).length, 3)
})

test('ilk girişten önce profil büyür ama mesaj gönderilemez', async (t) => {
  server(t, { messageCounts: () => ({}), messages: () => { throw new Error('ARKADAS_HAZIR_DEGIL') } })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Ali$/)
  assert.equal(ui.find('dialog').open, true)
  assert.match(ui.text(), /Arkadaşın ilk girişini/)
  assert.equal(ui.find('button', /Kendin yaz/), undefined)
  assert.equal(ui.find('button', /Tebrikler/), undefined)
})

test('okundu yalnız mesaj görünürken ve sekme öndeyken gider, rozet düşer', async (t) => {
  let unread = true
  const { named } = server(t, {
    messageCounts: () => unread ? { z: 1 } : {}, messages: () => [incoming('m1', unread)], readMessages: () => { unread = false },
  })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Zeynep, 1 yeni mesaj$/)
  assert.equal(ui.find('dialog').open, true)
  assert.match(ui.text(), /Merhaba! Nasılsın\?/)
  assert.match(ui.text(), /Cevap ver/)
  await ui.click(/^Kendin yaz$/)
  assert.ok(ui.find('textarea'))
  assert.equal(ui.find('textarea').hasAttribute('maxLength'), false)
  assert.doesNotMatch(ui.text(), /140|onay/i)
  await ui.click(/^Hazır notlar$/)
  assert.equal(ui.find('textarea'), undefined)
  assert.ok([...observers].every(observer => observer.targets.every(target => target.tagName === 'SMALL')))
  await ui.see(true, .59)
  assert.equal(named('readMessages').length, 0)
  await ui.see(false)
  ui.doc.visibilityState = 'hidden'
  await ui.see()
  assert.equal(named('readMessages').length, 0)
  ui.doc.visibilityState = 'visible'
  await act(async () => { ui.doc.dispatchEvent(new Event('visibilitychange')) })
  await ui.settle()
  assert.deepEqual(named('readMessages'), [['readMessages', 'T', 'z', ['m1']]])
  assert.ok(ui.find('button', /^Zeynep$/))
  await ui.click(/Kapat/)
  assert.equal(ui.find('dialog'), undefined)
})

test('mesaj ağı hata verse de profil açılır; yarım kalan gönderim aynı kimlikle yinelenir', async (t) => {
  let down = true
  const net = () => { if (down) throw new TypeError('Failed to fetch') }
  const { named } = server(t, { messageCounts: net, messages: () => { net(); return [] },
    sendMessage: (_t, _p, input) => { net(); return { id: 's1', mine: true, note: input.note, text: null, status: 'sent', unread: false, at: '2026-12-15T09:00:00Z' } } })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Ali$/)
  assert.equal(ui.find('h2', /^Ali$/).textContent, 'Ali')
  assert.match(ui.text(), /Mesajlar şu an yüklenemedi/)
  await ui.click(/^Tebrikler/)
  assert.match(ui.text(), /Mesaj gönderilemedi/)
  assert.doesNotMatch(ui.text(), /Failed to fetch/)
  down = false
  await ui.click(/Kapat/)
  await ui.click(/^Ali$/)
  await ui.click(/^Tebrikler/)
  const [first, second] = named('sendMessage')
  assert.deepEqual(first, second)
  assert.match(ui.text(), /Mesajın arkadaşına ulaştı/)
  await ui.click(/^Tebrikler/)
  assert.notEqual(named('sendMessage')[2][3].id, first[3].id)
})

test('gönderim sürerken ikinci dokunuş yeni istek açmaz', async (t) => {
  let finish
  const { named } = server(t, { messageCounts: () => ({}), messages: () => [], sendMessage: () => new Promise((r) => { finish = r }) })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Ali$/)
  await ui.click(/^Merhaba/)
  await ui.click(/^Tebrikler/)
  assert.equal(named('sendMessage').length, 1)
  finish({ ...incoming('s1', false), mine: true })
  await ui.settle()
})

test('oturum yarışı: eski öğrencinin geç yanıtı yenisine karışmaz, dolan oturum çıkış yapar', async (t) => {
  const late = {}
  server(t, { messageCounts: (token) => new Promise((ok, fail) => { late[token] = { ok, fail } }) })
  const ui = await screen(t)
  let logouts = 0
  const onLogout = () => { logouts++ }
  await ui.render(mates({ token: 'eski', onLogout }))
  await ui.render(mates({ token: 'yeni', onLogout }))
  late.eski.fail(new Error('OTURUM_YOK'))
  await ui.settle()
  assert.equal(logouts, 0)
  late.yeni.ok({ c: 12 })
  await ui.settle()
  assert.ok(ui.find('button', /^Çınar, 12 yeni mesaj$/))
  assert.match(ui.text(), /9\+/)
  await act(async () => { ui.win.dispatchEvent(new Event('focus')) })
  late.yeni.fail(new Error('OTURUM_YOK'))
  await ui.settle()
  assert.equal(logouts, 1)
})

test('ekrandan ayrılmadan yenilenir; sekme gizliyken ve kayıt sürerken istek çıkmaz', async (t) => {
  let count = 0
  const { named } = server(t, { messageCounts: () => ({ a: count }) })
  const ui = await screen(t)
  await ui.render(mates())
  count = 2
  await act(async () => { ui.win.dispatchEvent(new Event('focus')) })
  await ui.settle()
  assert.ok(ui.find('button', /^Ali, 2 yeni mesaj$/))
  const before = named('messageCounts').length
  ui.doc.visibilityState = 'hidden'
  await act(async () => { ui.win.dispatchEvent(new Event('focus')) })
  ui.doc.visibilityState = 'visible'
  await ui.render(mates({ locked: true }))
  await act(async () => { ui.win.dispatchEvent(new Event('focus')) })
  assert.equal(named('messageCounts').length, before)
})

test('yoklama yanıt gelmeden yinelenmez, durunca susar', async (t) => {
  await screen(t)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let finish, calls = 0
  const stop = helpers.pollWhileVisible(() => { calls++; return new Promise((r) => { finish = r }) }, 1000)
  t.mock.timers.tick(5000)
  assert.equal(calls, 1)
  finish(); await new Promise((r) => setImmediate(r))
  t.mock.timers.tick(1000)
  assert.equal(calls, 2)
  stop(); finish(); await new Promise((r) => setImmediate(r))
  t.mock.timers.tick(5000)
  assert.equal(calls, 2)
})
