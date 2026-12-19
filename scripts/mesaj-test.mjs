import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after, before } from 'node:test'
import { act, createElement as h, useState } from 'react'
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

test('demo: hazır ve serbest mesajlar doğrudan ulaşır', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const { id, token } = await demo('Ali', 'Ayşe', 'Elif')
  const first = note('merhaba')
  const sent = await mockApi.sendMessage(token.Ali, id.Ayşe, first) // 3. ve 4. sınıf birlikte
  assert.deepEqual(await mockApi.sendMessage(token.Ali, id.Ayşe, first), sent)
  assert.deepEqual(await mockApi.messageCounts(token.Ayşe), { [id.Ali]: 1 })
  assert.deepEqual(await mockApi.messageCounts(token.Ali), {})
  const { messages: [got] } = await mockApi.messages(token.Ayşe, id.Ali)
  assert.deepEqual(Object.keys(got).sort(), ['at', 'id', 'mine', 'note', 'status', 'text', 'unread'])
  await mockApi.readMessages(token.Elif, id.Ali, [got.id])
  assert.deepEqual(await mockApi.messageCounts(token.Ayşe), { [id.Ali]: 1 })
  await mockApi.readMessages(token.Ayşe, id.Ali, [got.id])
  assert.deepEqual(await mockApi.messageCounts(token.Ayşe), {})

  const body = 'Yarın  top getir\n' + '🎉'.repeat(160)
  t.mock.timers.tick(1)
  const sentText = await mockApi.sendMessage(token.Ayşe, id.Ali, own(' \t' + body.replace('\n', '\r\n') + '\r  '))
  assert.equal(sentText.status, 'sent')
  assert.equal(sentText.text, body)
  assert.equal((await mockApi.messages(token.Ali, id.Ayşe)).messages.at(-1).text, body)
  assert.deepEqual(await mockApi.messages(token.Elif, id.Ayşe), { messages: [], wait_ms: 0, wait_message_id: null })
  assert.deepEqual(await mockApi.messageCounts(token.Ali), { [id.Ayşe]: 1 })
  await mockApi.teacherLogin('', '')
  await mockApi.tDeleteStudent(id.Ayşe)
  assert.deepEqual(await mockApi.messageCounts(token.Ali), {})
})

test('demo: sohbet başına artan bekleme, yetki ve 30 gün', async (t) => {
  const { id, token } = await demo('Ali', 'Elif', 'Zeynep')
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
  const first = note('olur')
  const sent = await mockApi.sendMessage(token.Ali, id.Elif, first)
  assert.equal(sent.wait_ms, 2000)
  t.mock.timers.tick(750)
  assert.deepEqual(await mockApi.sendMessage(token.Ali, id.Elif, first), { ...sent, wait_ms: 1250 })
  await fails(mockApi.sendMessage(token.Ali, id.Elif, { ...first, note: 'merhaba' }), 'MESAJ_GECERSIZ')
  await fails(mockApi.sendMessage(token.Ali, id.Zeynep, first), 'MESAJ_GECERSIZ')
  await fails(mockApi.sendMessage(token.Ali, id.Elif, own('evet')), 'MESAJ_BEKLE:1250')
  assert.equal((await mockApi.messages(token.Ali, id.Elif)).wait_ms, 1250)
  assert.equal((await mockApi.sendMessage(token.Ali, id.Zeynep, own('Başka sohbet'))).wait_ms, 2000)
  t.mock.timers.tick(1250)
  for (let i = 2; i <= 34; i++) {
    const expected = Math.min(20, 2 * i) * 1000
    const input = i === 2 ? own('evet') : note('olur')
    assert.equal((await mockApi.sendMessage(token.Ali, id.Elif, input)).wait_ms, expected)
    if (i < 34) t.mock.timers.tick(expected)
  }
  assert.equal((await mockApi.messages(token.Elif, id.Ali)).messages.length, 34)
  await mockApi.sendMessage(token.Elif, id.Ali, note('merhaba')) // aynı milisaniyede bile karşı taraf seriyi sıfırlar
  assert.equal((await mockApi.messages(token.Ali, id.Elif)).wait_ms, 0)
  assert.equal((await mockApi.sendMessage(token.Ali, id.Elif, note('olur'))).wait_ms, 2000)
  t.mock.timers.tick(2000)
  assert.equal((await mockApi.sendMessage(token.Ali, id.Elif, note('olur'))).wait_ms, 4000)
  t.mock.timers.tick(60e3)
  assert.equal((await mockApi.sendMessage(token.Ali, id.Elif, note('olur'))).wait_ms, 2000)
  t.mock.timers.tick(30 * 86400e3)
  assert.deepEqual(await mockApi.messages(token.Elif, id.Ali), { messages: [], wait_ms: 0, wait_message_id: null })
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
  assert.equal((await mockApi.messages(next, id.Ali)).messages.length, 1)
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
    const fn = path.split('/').pop()
    const args = await request.json()
    calls.push([fn, args, request.headers.get('Authorization')])
    if (fn === 'student_messages_with_wait') return Response.json({ messages: [], wait_ms: 1500, wait_message_id: 'k' })
    if (fn === 'student_send_message') {
      if (args.p_client_id === 'k2') return Response.json({ message: 'MESAJ_BEKLE:1500', code: 'P0001' }, { status: 400 })
      return Response.json({ ...outgoing({ id: 'k', note: 'merhaba' }), wait_ms: 2000, wait_message_id: 'k' })
    }
    return Response.json(null)
  })
  const live = makeSupabaseApi('https://test.invalid', 'anon', 'TEST')
  await live.teacherLogin('ogretmen@example.test', 'x')
  await live.messageCounts('T')
  assert.deepEqual(await live.messages('T', 'p'), { messages: [], wait_ms: 1500, wait_message_id: 'k' })
  assert.equal((await live.sendMessage('T', 'p', { id: 'k', note: 'merhaba' })).wait_ms, 2000)
  await fails(live.sendMessage('T', 'p', { id: 'k2', text: 'selam' }), 'MESAJ_BEKLE:1500')
  await live.readMessages('T', 'p', ['m'])
  await live.teacherLogout()
  assert.deepEqual(calls, [
    ['student_message_counts', { p_token: 'T' }, 'Bearer anon'],
    ['student_messages_with_wait', { p_token: 'T', p_peer_id: 'p' }, 'Bearer anon'],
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
  const oldErrors = ['MESAJ_TEKRAR', 'MESAJ_HIZLI', 'MESAJ_GUNLUK', 'MESAJ_BEKLEYEN']
  for (const [, code] of migration.matchAll(/raise exception '(\w+)'/g)) {
    if (!oldErrors.includes(code)) assert.ok(ERR[code], code)
  }
  assert.doesNotMatch(setup + read('src/data/mock.ts') + read('src/teacher/TeacherApp.tsx'), /15 dakika/)
})

test('yardımcılar: uuid, İstanbul saatine göre gün ve saat, ağ hatasında sade cümle', () => {
  assert.match(helpers.uuid(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  const midnight = Date.parse('2026-12-14T21:00:00Z')
  assert.equal(helpers.messageTime(new Date(midnight).toISOString()), '00:00')
  assert.equal(helpers.messageDayLabel('2026-12-14T21:00:00Z', midnight), 'Bugün')
  assert.equal(helpers.messageDayLabel('2026-12-14T20:59:59Z', midnight), 'Dün')
  assert.equal(helpers.messageDayLabel('2026-12-13T20:59:59Z', midnight), '13 Aralık 2026')
  assert.equal(helpers.messageError(new Error('TypeError: fetch'), 'Sade'), 'Sade')
  assert.equal(helpers.messageError(new Error('MESAJ_GECERSIZ'), 'Sade'), ERR.MESAJ_GECERSIZ)
  assert.equal(helpers.messageWaitError(new Error('MESAJ_BEKLE:9999')), 9999)
  assert.equal(helpers.messageWaitError(new Error('MESAJ_BEKLE:99999')), null)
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
    this.scrollTop = 0; this.clientHeight = 0; this.scrollHeight = 0
  }
  // Tarayıcı yeni textarea’yı defaultValue ile başlatır. Yazılmış metni sonradan değiştirme.
  get defaultValue() { return this._defaultValue ?? '' }
  set defaultValue(v) {
    this._defaultValue = String(v)
    if (this.tagName === 'TEXTAREA' && this._value === undefined) this._value = this._defaultValue
  }
  get value() { return this._value ?? '' }
  set value(value) { this._value = String(value) }
  setAttribute(k, v) { this.attributes[k] = String(v) }
  removeAttribute(k) { delete this.attributes[k] }
  getAttribute(k) { return this.attributes[k] ?? null }
  hasAttribute(k) { return k in this.attributes }
  get dataset() { return { unread: this.attributes['data-unread'] } }
  closest(selector) {
    if (!selector.startsWith('.')) throw new Error('Sınama DOM’unda bilinmeyen seçici: ' + selector)
    const className = selector.slice(1)
    for (let el = this; el?.nodeType === 1; el = el.parentNode) {
      if (el.getAttribute('class')?.split(/\s+/).includes(className)) return el
    }
    return null
  }
  querySelectorAll(selector) {
    const attribute = selector.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/)
    if (attribute) {
      const [, name, value] = attribute
      return all(this, (n) => n.hasAttribute(name) && (value === undefined || n.getAttribute(name) === value))
    }
    throw new Error('Sınama DOM’unda bilinmeyen seçici: ' + selector)
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null }
  getBoundingClientRect() { return { top: 0, bottom: 0, height: 0 } }
  showModal() { this.open = true }
  close() { this.open = false; this.dispatchEvent(new Event('close')) }
  focus() { this.ownerDocument.activeElement = this }
}
const all = (root, match) => root.childNodes.flatMap((n) => n.nodeType === 1 ? [...(match(n) ? [n] : []), ...all(n, match)] : [])
function shown(element) {
  for (let el = element; el; el = el.parentNode) if (el.hasAttribute?.('hidden')) return false
  return true
}
const observers = new Set()

async function screen(t) {
  const doc = new Node(9, '#document')
  Object.assign(doc, { oninput: null, visibilityState: 'visible', createElement: (tag) => new Element(tag, 'http://www.w3.org/1999/xhtml'),
    createElementNS: (ns, tag) => new Element(tag, ns), createTextNode: (v) => Object.assign(new Node(3, '#text'), { nodeValue: v }) })
  const win = Object.assign(new EventTarget(), { document: doc, location: { hash: '#/ogretmen' }, HTMLIFrameElement: class {}, Node, setTimeout, clearTimeout })
  doc.defaultView = win
  const set = { window: win, document: doc, IS_REACT_ACT_ENVIRONMENT: true, IntersectionObserver: class {
    constructor(cb) { this.cb = cb; this.targets = [] }
    observe(el) { this.targets.push(el); observers.add(this) }
    unobserve(el) { this.targets = this.targets.filter((target) => target !== el) }
    disconnect() { observers.delete(this) }
  } }
  const old = Object.fromEntries(Object.keys(set).map((k) => [k, globalThis[k]]))
  Object.assign(globalThis, set)
  const { createRoot } = await import('react-dom/client')
  const body = doc.appendChild(doc.createElement('div'))
  const root = createRoot(body)
  t.after(async () => { await act(async () => root.unmount()); observers.clear(); Object.assign(globalThis, old) })
  const settle = () => act(async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)) })
  async function dispatch(target, type, properties = {}) {
    const event = new Event(type, { cancelable: true })
    for (const [key, value] of Object.entries({ target, ...properties })) Object.defineProperty(event, key, { value })
    await act(async () => { body.dispatchEvent(event) })
    await settle()
    return event
  }
  const ui = {
    doc, win, settle,
    async submit() { return dispatch(ui.find('form'), 'submit') },
    async render(node) { await act(async () => root.render(node)); await settle() },
    text: () => body.textContent,
    all: (match) => all(body, match),
    find: (tag, match) => all(body, (n) => shown(n) && n.tagName === tag.toUpperCase() && (!match || match.test(n.getAttribute('aria-label') ?? n.textContent)))[0],
    // Tarayıcıdaki gibi dokunuş kökten yakalanır.
    async click(match) {
      const el = ui.find('button', match)
      assert.ok(el, 'düğme yok: ' + match)
      assert.ok(!el.disabled && !el.hasAttribute('disabled'), 'düğme kapalı: ' + match)
      const event = await dispatch(el, 'click')
      if (!event.defaultPrevented && el.getAttribute('type') === 'submit') await dispatch(ui.find('form'), 'submit')
    },
    async write(value) {
      const el = ui.find('textarea', /^Mesaj yaz$/)
      assert.ok(el, 'mesaj alanı yok')
      // Kullanıcı girdisi, React'in değer takibini yapan örnek setter'ından geçmez.
      Object.getOwnPropertyDescriptor(Element.prototype, 'value').set.call(el, value)
      await dispatch(el, 'input')
    },
    async key(key, properties) {
      const el = ui.find('textarea', /^Mesaj yaz$/)
      assert.ok(el, 'mesaj alanı yok')
      return dispatch(el, 'keydown', { key, ...properties })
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
const outgoing = ({ id, note = null, text = null }) => ({ ...incoming(id, false), mine: true, note, text })
const thread = (messages = [], wait_ms = 0) => ({ messages, wait_ms, wait_message_id: wait_ms ? messages.at(-1)?.id ?? 'hidden' : null })
const sentResult = (message, wait_ms = 0) => ({ ...message, wait_ms, wait_message_id: wait_ms ? message.id : null })
const noop = () => {}
function ClassmatesHarness({ onTryOutfit = noop, ...props }) {
  const [drafts] = useState(() => new Map())
  const [attempts] = useState(() => new Map())
  const [openId, onOpen] = useState(null)
  return h(Classmates, { ...props, chat: { drafts, attempts, openId, onOpen, onTryOutfit } })
}
const mates = (props) => h(ClassmatesHarness, { key: props?.token ?? 'T', home, token: 'T', locked: false, onLogout: noop, ...props })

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
  const { named } = server(t, { messageCounts: () => ({}), messages: () => { throw new Error('ARKADAS_HAZIR_DEGIL') } })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Ali$/)
  assert.equal(ui.find('dialog').open, true)
  assert.match(ui.text(), /Arkadaşın ilk girişini/)
  // DOM düğümünü assert'e vermeyelim. Hata çıktısı tüm React ağacını açıp belleği tüketebilir.
  assert.ok(ui.find('textarea') === undefined)
  assert.ok(ui.find('button', /^Hazır notlar$/) === undefined)
  assert.ok(ui.find('button', /^Gönder$/) === undefined)
  await ui.click(/^Ali profilini aç$/)
  assert.ok(ui.find('button', /^Sohbete dön$/))
  await ui.click(/^Sohbete dön$/)
  assert.match(ui.text(), /Arkadaşın ilk girişini/)
  assert.equal(named('sendMessage').length, 0)
})

test('kombin kartı: katalog özeti okunur, deneme düğmesi aynı kombini aktarır', async (t) => {
  const outfit = {
    clothes: 'clothes_cosmos', ccolor: 'ccolor_blue', hat: 'hat_cap_red',
    pet: 'pet_tiger', pose: 'pose_side', eyes: 'eyes_green',
  }
  const { named } = server(t, { messageCounts: () => ({}), messages: () => thread([
    { ...incoming('gelen', false), note: null, text: 'Kombin: arşivdeki ürün sırası', outfit },
    { ...outgoing({ id: 'giden', text: 'Kombin: bir başka görünüm' }), outfit: { held: 'held_football' } },
  ]) })
  const tried = []
  const ui = await screen(t)
  await ui.render(mates({ onTryOutfit: (value) => tried.push(value) }))
  await ui.click(/^Ali$/)
  const button = ui.find('button', /Üzerimde dene/)
  assert.ok(button)
  const summary = ui.all((node) => node.getAttribute('id') === button.getAttribute('aria-describedby'))[0]
  assert.equal(summary?.textContent, 'Gezegen kapüşonlusu (Mavi) · Kırmızı beyzbol şapkası · Kaplan')
  assert.match(ui.text(), /Futbol topu/)
  assert.doesNotMatch(ui.text(), /Yanımda|arşivdeki ürün sırası/)
  assert.equal(ui.all((node) => node.tagName === 'BUTTON' && /Üzerimde dene/.test(node.textContent)).length, 2)
  await ui.write('Taslak')
  await ui.click(/Üzerimde dene/)
  assert.deepEqual(tried, [outfit])
  assert.equal(ui.find('textarea').value, 'Taslak')
  assert.equal(named('sendMessage').length, 0)
})

test('geçersiz kombin kartı: ürün özeti düz metin olarak kalır', async (t) => {
  server(t, { messageCounts: () => ({}), messages: () => thread([
    { ...incoming('eski', false), note: null, text: 'Kombin: <b>Eski şapka</b>', outfit: { hat: 'pet_tiger' } },
  ]) })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Ali$/)
  assert.match(ui.text(), /Kombin: <b>Eski şapka<\/b>/)
  assert.ok(ui.find('b') === undefined)
  assert.ok(ui.find('button', /Üzerimde dene/) === undefined)
})

test('okundu yalnız mesaj görünürken ve sekme öndeyken gider, rozet düşer', async (t) => {
  let unread = true
  const { named } = server(t, {
    messageCounts: () => unread ? { z: 1 } : {}, messages: () => thread([incoming('m1', unread)]), readMessages: () => { unread = false },
  })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Zeynep, 1 yeni mesaj$/)
  assert.equal(ui.find('dialog').open, true)
  assert.match(ui.text(), /Merhaba! Nasılsın\?/)
  const composer = ui.find('textarea', /^Mesaj yaz$/)
  assert.ok(composer)
  assert.equal(composer.hasAttribute('maxlength'), false)
  assert.doesNotMatch(ui.text(), /140|onay/i)
  assert.equal(ui.find('button', /^Hazır notlar$/).getAttribute('aria-expanded'), 'false')
  assert.ok(ui.find('button', /^Tebrikler/) === undefined)
  await ui.click(/^Hazır notlar$/)
  assert.equal(ui.find('button', /^Hazır notlar$/).getAttribute('aria-expanded'), 'true')
  assert.ok(ui.find('textarea') === composer)
  const labels = Object.values(notes.QUICK_NOTES)
  const choices = ui.all((n) => n.tagName === 'BUTTON' && labels.includes(n.textContent))
  assert.equal(choices.length, 8)
  assert.deepEqual(choices.map((button) => button.textContent), labels)
  assert.equal(named('sendMessage').length, 0)
  await ui.click(/^Hazır notlar$/)
  assert.ok(ui.find('textarea') === composer)
  assert.ok(ui.find('button', /^Tebrikler/) === undefined)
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
  assert.ok(ui.find('dialog') === undefined)
})

test('mesaj ağı hata verse de profil açılır; yarım kalan gönderim aynı kimlikle yinelenir', async (t) => {
  let down = true
  const saved = []
  const net = () => { if (down) throw new TypeError('Failed to fetch') }
  const { named } = server(t, { messageCounts: net, messages: () => { net(); return thread(saved.slice()) },
    sendMessage: (_t, _p, input) => { net(); const message = outgoing(input); saved.push(message); return sentResult(message) } })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Ali$/)
  assert.equal(ui.find('h2', /^Ali$/).textContent, 'Ali')
  assert.match(ui.text(), /Mesajlar şu an yüklenemedi/)
  await ui.click(/^Hazır notlar$/)
  await ui.click(/^Tebrikler/)
  assert.equal(named('sendMessage')[0][3].note, 'tebrik')
  assert.match(ui.text(), /Mesaj gönderilemedi/)
  assert.doesNotMatch(ui.text(), /Failed to fetch/)
  assert.ok(ui.find('button', /^Tebrikler/))
  down = false
  await ui.click(/Kapat/)
  await ui.click(/^Ali$/)
  await ui.click(/^Hazır notlar$/)
  await ui.click(/^Tebrikler/)
  const [first, second] = named('sendMessage')
  assert.deepEqual(first, second)
  assert.match(ui.all((n) => n.tagName === 'LI' && n.getAttribute('class') === 'mine')[0].textContent, /Tebrikler, harikasın!/)
  await ui.click(/^Hazır notlar$/)
  await ui.click(/^Tebrikler/)
  assert.notEqual(named('sendMessage')[2][3].id, first[3].id)
})

test('gönderim sürerken ikinci dokunuş yeni istek açmaz', async (t) => {
  let finish
  const { named } = server(t, { messageCounts: () => ({}), messages: () => thread(), sendMessage: () => new Promise((r) => { finish = r }) })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Ali$/)
  await ui.click(/^Hazır notlar$/)
  await ui.click(/^Merhaba/)
  await ui.click(/^Tebrikler/)
  assert.equal(named('sendMessage').length, 1)
  finish(sentResult(outgoing({ id: 's1' })))
  await ui.settle()
})

test('yazı: Enter gönderir, Shift ve IME satırı korur, Gönder de aynı akışı kullanır', async (t) => {
  const saved = []
  const { named } = server(t, {
    messageCounts: () => ({}), messages: () => thread(saved.slice()),
    sendMessage: (_token, _peer, input) => { const message = outgoing(input); saved.push(message); return sentResult(message) },
  })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Ali$/)
  assert.equal(ui.find('button', /^Gönder$/).hasAttribute('disabled'), true)
  const draft = '  Selam!\nYarın oynayalım mı?  '
  await ui.write(draft)
  assert.equal((await ui.key('Enter', { shiftKey: true })).defaultPrevented, false)
  assert.equal((await ui.key('Enter', { isComposing: true })).defaultPrevented, false)
  assert.equal((await ui.key('Enter', { keyCode: 229 })).defaultPrevented, false)
  assert.equal(named('sendMessage').length, 0)
  assert.equal(ui.find('textarea').value, draft)
  assert.equal((await ui.key('Enter')).defaultPrevented, true)
  const [first] = named('sendMessage')
  assert.deepEqual(first.slice(0, 3), ['sendMessage', 'T', 'a'])
  assert.equal(first[3].text, draft.trim())
  assert.equal(ui.find('textarea').value, '')
  assert.match(ui.text(), /Yarın oynayalım mı\?/)
  await ui.write('Bir de top getireceğim.')
  await ui.click(/^Gönder$/)
  assert.equal(named('sendMessage')[1][3].text, 'Bir de top getireceğim.')
  assert.equal(ui.find('textarea').value, '')
  assert.equal(ui.find('button', /^Gönder$/).hasAttribute('disabled'), true)
})

test('arkadaş değişince taslaklar ayrı kalır ve eski gönderim yeni konuşmaya geçmez', async (t) => {
  let finishAli
  const { named } = server(t, {
    messageCounts: () => ({}),
    messages: (_token, peer) => thread(peer === 'c' ? [{ ...incoming('c1', false), note: null, text: 'Çınar’ın mesajı' }] : []),
    sendMessage: (_token, peer, input) => new Promise((resolve) => {
      assert.equal(peer, 'a')
      finishAli = () => resolve(sentResult(outgoing(input)))
    }),
  })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Ali$/)
  await ui.write('Ali’ye özel taslak')
  await ui.click(/^Kapat$/)
  await ui.click(/^Çınar$/)
  assert.equal(ui.find('textarea').value, '')
  await ui.write('Çınar’a özel taslak')
  await ui.click(/^Kapat$/)
  await ui.click(/^Ali$/)
  assert.equal(ui.find('textarea').value, 'Ali’ye özel taslak')
  await ui.click(/^Gönder$/)
  assert.equal(named('sendMessage')[0][3].text, 'Ali’ye özel taslak')
  await ui.click(/^Kapat$/)
  await ui.click(/^Çınar$/)
  finishAli()
  await ui.settle()
  assert.equal(ui.find('textarea').value, 'Çınar’a özel taslak')
  assert.match(ui.text(), /Çınar’ın mesajı/)
  assert.doesNotMatch(ui.text(), /Ali’ye özel taslak/)
  await ui.click(/^Kapat$/)
  await ui.click(/^Ali$/)
  assert.equal(ui.find('textarea').value, '')
})

test('geri sayım yazıyı korur ve süre bitince gönderme yollarını kendiliğinden açar', async (t) => {
  const ui = await screen(t)
  let monotonicNow = 100
  t.mock.method(performance, 'now', () => monotonicNow)
  let wallNow = Date.parse('1995-01-01')
  t.mock.method(Date, 'now', () => wallNow)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const tick = async (ms) => {
    monotonicNow += ms
    await act(async () => { t.mock.timers.tick(ms) })
    await ui.settle()
  }

  const saved = []
  const { named } = server(t, {
    messageCounts: () => ({}), messages: () => thread(saved.slice(), saved.length ? 2000 : 0),
    sendMessage: (_token, _peer, input) => { const message = outgoing(input); saved.push(message); return sentResult(message, 2000) },
  })
  await ui.render(mates())
  await ui.click(/^Ali$/)
  await ui.click(/^Hazır notlar$/)
  await ui.click(/^Tebrikler/)
  await ui.click(/^Hazır notlar$/)
  await ui.write('Sonraki mesajım')
  assert.match(ui.text(), /2 saniye sonra/)
  assert.equal(ui.find('textarea').hasAttribute('disabled'), false)
  assert.match(ui.find('textarea').getAttribute('aria-describedby'), /mate-wait/)
  assert.equal(ui.find('button', /^Gönder$/).hasAttribute('disabled'), true)
  assert.equal(ui.find('button', /^Merhaba/).hasAttribute('disabled'), true)
  await ui.key('Enter')
  await ui.submit()
  assert.equal(named('sendMessage').length, 1)
  wallNow = Date.parse('2070-01-01')
  await tick(1000)
  assert.match(ui.text(), /1 saniye sonra/)
  await tick(1000)
  assert.doesNotMatch(ui.text(), /saniye sonra/)
  assert.equal(ui.find('textarea').value, 'Sonraki mesajım')
  assert.equal(ui.find('button', /^Merhaba/).hasAttribute('disabled'), false)
  await ui.click(/^Gönder$/)
  assert.equal(named('sendMessage')[1][3].text, 'Sonraki mesajım')
})

test('geciken sorgu aynı mesaj için biten geri sayımı yeniden başlatmaz', async (t) => {
  const ui = await screen(t)
  let monotonicNow = 100
  t.mock.method(performance, 'now', () => monotonicNow)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let reads = 0
  let finishQuery
  const first = outgoing({ id: 'son', text: 'Önceki mesaj' })
  const recent = outgoing({ id: 'diger-cihaz', text: 'Başka cihazdan' })
  const { named } = server(t, {
    messageCounts: () => ({}),
    messages: () => {
      reads++
      if (reads === 2) return new Promise((resolve) => { finishQuery = resolve })
      return reads === 1 ? thread([first], 2000) : thread([first, recent], 4000)
    },
  })
  await ui.render(mates())
  await ui.click(/^Ali$/)
  await ui.write('Yeni taslak')
  assert.match(ui.text(), /2 saniye sonra/)
  await act(async () => { ui.win.dispatchEvent(new Event('focus')) })
  monotonicNow += 2000
  await act(async () => { t.mock.timers.tick(2000) })
  assert.doesNotMatch(ui.text(), /saniye sonra/)
  finishQuery(thread([first], 1800))
  await ui.settle()
  assert.doesNotMatch(ui.text(), /saniye sonra/)
  assert.equal(ui.find('button', /^Gönder$/).hasAttribute('disabled'), false)
  await act(async () => { ui.win.dispatchEvent(new Event('focus')) })
  await ui.settle()
  assert.equal(named('messages').length, 3)
  assert.match(ui.text(), /4 saniye sonra/)
})

test('50 okunmamış mesaj arasında görünmeyen yeni gönderimin sayacı başka cihazda da görünür', async (t) => {
  const { conversation, addMessage } = await vite.ssrLoadModule('/src/data/demoMessages.ts')
  const now = Date.now()
  const rows = Array.from({ length: 50 }, (_, i) => ({
    id: 'm' + i, client_id: 'c' + i, sender_id: 'a', recipient_id: 'ben',
    text: 'Gelen mesaj', note: null, status: 'approved', read_at: null,
    created_at: now - 1000 + i, delivered_at: now - 1000 + i, expires_at: now + 86400_000,
  }))
  const snapshot = () => conversation(rows, 'ben', 'a', now)
  const before = snapshot()
  assert.equal(before.messages.length, 50)
  assert.equal(before.wait_message_id, null)
  const { named } = server(t, { messageCounts: () => ({}), messages: snapshot })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Ali$/)
  await ui.write('Taslak')
  assert.equal(ui.find('button', /^Gönder$/).hasAttribute('disabled'), false)
  const sent = addMessage(rows, 'ben', 'a', own('Diğer cihazdan'), 'yeni', now)
  assert.equal(sent.wait_message_id, 'yeni')
  assert.deepEqual(snapshot(), { ...before, wait_ms: 2000, wait_message_id: 'yeni' })
  await act(async () => { ui.win.dispatchEvent(new Event('focus')) })
  await ui.settle()
  assert.match(ui.text(), /2 saniye sonra/)
  assert.equal(ui.find('button', /^Gönder$/).hasAttribute('disabled'), true)
  await ui.key('Enter')
  assert.equal(named('sendMessage').length, 0)
  assert.equal(ui.find('textarea').value, 'Taslak')
})

test('eski sorgu geri sayımı silmez, sonraki sorguda karşı mesaj gönderimi açar', async (t) => {
  let reads = 0
  let finishOldQuery
  let saved
  let replied = false
  const { named } = server(t, {
    messageCounts: () => ({}),
    messages: () => {
      reads++
      if (reads === 2) return new Promise((resolve) => { finishOldQuery = resolve })
      if (replied) return thread([saved, incoming('cevap', false)])
      return saved ? thread([saved], 6000) : thread()
    },
    sendMessage: (_token, _peer, input) => { saved = outgoing(input); return sentResult(saved, 6000) },
  })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Ali$/)
  await act(async () => { ui.win.dispatchEvent(new Event('focus')) })
  await ui.write('İlk mesaj')
  await ui.click(/^Gönder$/)
  await ui.write('Bekleyen taslak')
  assert.match(ui.text(), /6 saniye sonra/)
  finishOldQuery(thread())
  await ui.settle()
  assert.match(ui.text(), /6 saniye sonra/)
  assert.equal(named('messages').length, 3)
  assert.match(ui.text(), /İlk mesaj/)
  replied = true
  await act(async () => { ui.win.dispatchEvent(new Event('focus')) })
  await ui.settle()
  assert.doesNotMatch(ui.text(), /saniye sonra/)
  assert.equal(ui.find('textarea').value, 'Bekleyen taslak')
  assert.equal(ui.find('button', /^Gönder$/).hasAttribute('disabled'), false)
})

test('erken gönderime sunucu beklemesi geldiğinde taslak ve istek kimliği korunur', async (t) => {
  let waited = false
  let replied = false
  const { named } = server(t, {
    messageCounts: () => ({}),
    messages: () => replied ? thread([incoming('cevap', false)]) : thread([], waited ? 3750 : 0),
    sendMessage: (_token, _peer, input) => {
      if (replied) return sentResult(outgoing(input), 2000)
      waited = true
      throw new Error('MESAJ_BEKLE:3750')
    },
  })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Ali$/)
  await ui.write('Kayıp olmayacak')
  await ui.click(/^Gönder$/)
  assert.match(ui.text(), /4 saniye sonra/)
  assert.doesNotMatch(ui.text(), /MESAJ_BEKLE|Mesaj gönderilemedi/)
  assert.equal(ui.find('textarea').value, 'Kayıp olmayacak')
  await ui.click(/^Kapat$/)
  await ui.click(/^Ali$/)
  assert.equal(ui.find('button', /^Gönder$/).hasAttribute('disabled'), true)
  replied = true
  await act(async () => { ui.win.dispatchEvent(new Event('focus')) })
  await ui.settle()
  await ui.click(/^Gönder$/)
  assert.deepEqual(named('sendMessage')[1], named('sendMessage')[0])
})

test('istek sürerken aynı sohbet yeniden açılırsa yeni gönderim başlamaz ve yeni taslak korunur', async (t) => {
  let finish
  let saved
  const { named } = server(t, {
    messageCounts: () => ({}), messages: () => saved ? thread([saved], 2000) : thread(),
    sendMessage: (_token, _peer, input) => new Promise((r) => {
      finish = () => { saved = outgoing(input); r(sentResult(saved, 2000)) }
    }),
  })
  const ui = await screen(t)
  await ui.render(mates())
  await ui.click(/^Ali$/)
  await ui.write('İlk metin')
  await ui.click(/^Gönder$/)
  await ui.click(/^Kapat$/)
  await ui.click(/^Ali$/)
  await ui.write('Yeni taslak')
  await ui.key('Enter')
  assert.equal(named('sendMessage').length, 1)
  finish()
  await ui.settle()
  assert.match(ui.text(), /İlk metin/)
  assert.match(ui.text(), /2 saniye sonra/)
  assert.equal(ui.find('textarea').value, 'Yeni taslak')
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
