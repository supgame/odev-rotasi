import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { createServer } from 'vite'

const TOKEN = 'odevrotasi_token'
const DEMO = 'odevrotasi_demo_v1'
const store = new Map()
const storage = {
  getItem: key => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
  removeItem: key => store.delete(key),
}
let vite, api, makeSupabaseApi, StudentApp, TeacherApp
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
before(async () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  vite = await createServer({
    appType: 'custom', envFile: false, logLevel: 'error',
    define: { 'import.meta.env.VITE_SUPABASE_URL': 'undefined' },
    server: { middlewareMode: true, ws: false, watch: null },
  })
  ;({ api } = await vite.ssrLoadModule('/src/data/api.ts'))
  ;({ makeSupabaseApi } = await vite.ssrLoadModule('/src/data/supabaseApi.ts'))
  ;({ StudentApp } = await vite.ssrLoadModule('/src/student/StudentApp.tsx'))
  ;({ TeacherApp } = await vite.ssrLoadModule('/src/teacher/TeacherApp.tsx'))
  assert.equal(api.mode, 'demo')
})
after(async () => {
  await vite?.close()
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage)
  else delete globalThis.localStorage
})

// Erişim riski ekranın React durumunda. Sekme bildirimleri, tarayıcı açmadan aktarılır.
class Node extends EventTarget {
  constructor(type, name) {
    super()
    Object.assign(this, { nodeType: type, nodeName: name, childNodes: [], parentNode: null })
  }
  get ownerDocument() { return globalThis.document }
  get firstChild() { return this.childNodes[0] ?? null }
  get textContent() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map(node => node.textContent).join('') }
  set textContent(value) { this.childNodes = value ? [document.createTextNode(value)] : [] }
  appendChild(node) { return this.insertBefore(node, null) }
  insertBefore(node, ref) {
    node.parentNode?.removeChild(node)
    this.childNodes.splice(ref ? this.childNodes.indexOf(ref) : this.childNodes.length, 0, node)
    node.parentNode = this
    return node
  }
  removeChild(node) { this.childNodes.splice(this.childNodes.indexOf(node), 1); node.parentNode = null }
}
class Element extends Node {
  constructor(tag, ns) {
    super(1, tag.toUpperCase())
    Object.assign(this, { tagName: this.nodeName, namespaceURI: ns, attrs: new Map(), style: { setProperty() {} } })
  }
  get options() { return this.childNodes.filter(node => node.tagName === 'OPTION') }
  setAttribute(name, value) { this.attrs.set(name, String(value)) }
  getAttribute(name) { return this.attrs.get(name) ?? null }
  removeAttribute(name) { this.attrs.delete(name) }
}
function button(node, text) {
  if (node.tagName === 'BUTTON' && (node.textContent === text || node.getAttribute('aria-label') === text)) return node
  for (const child of node.childNodes) {
    const found = button(child, text)
    if (found) return found
  }
}
function tabs(t) {
  const doc = Object.assign(new Node(9, '#document'), {
    visibilityState: 'visible',
    createElement: tag => new Element(tag, 'http://www.w3.org/1999/xhtml'),
    createElementNS: (ns, tag) => new Element(tag, ns),
    createTextNode: value => Object.assign(new Node(3, '#text'), { nodeValue: value }),
  })
  const win = Object.assign(new EventTarget(), {
    document: doc, HTMLIFrameElement: class {}, Image: class {}, Node, scrollTo() {}, setTimeout, clearTimeout,
  })
  doc.defaultView = win
  const global = { document: doc, window: win, Image: win.Image, IS_REACT_ACT_ENVIRONMENT: true }
  const previous = Object.fromEntries(Object.keys(global).map(key => [key, globalThis[key]]))
  Object.assign(globalThis, global)
  const roots = []
  t.after(async () => {
    await act(async () => roots.forEach(root => root.unmount()))
    Object.assign(globalThis, previous)
  })
  return {
    async open(Component) {
      const host = doc.appendChild(doc.createElement('div'))
      const root = createRoot(host)
      roots.push(root)
      await act(async () => root.render(h(Component)))
      return {
        text: () => host.textContent,
        async click(text) {
          const target = button(host, text)
          assert.ok(target, 'Düğme bulunamadı: ' + text)
          const event = Object.defineProperty(new Event('click'), 'target', { value: target })
          await act(async () => { host.dispatchEvent(event) })
        },
      }
    },
    async changed(key, oldValue, newValue) {
      const event = Object.assign(new Event('storage'), { key, oldValue, newValue, storageArea: storage })
      await act(async () => { win.dispatchEvent(event) })
    },
  }
}

const home = {
  me: { id: 'a', display_name: 'Örnek', animal: '🐱', equipped: {}, gender: 'kiz', grade: 3, stars: 0 },
  assignment: null, next_opens_at: null, my_result: null, past: [], classmates: [],
  goal: { target: 300, current: 0, reward: '' },
}
function studentFixtures(t) {
  store.clear()
  storage.setItem(TOKEN, 'ilk')
  t.mock.method(api, 'home', async () => home)
  t.mock.method(api, 'studentTasks', async () => [])
  t.mock.method(api, 'roster', async () => ({ className: 'Test', students: [] }))
}

test('öğrenci çıkışı RPC beklerken iki sekmeyi temizler; eksik RPC yerel çıkışı geri almaz', async (t) => {
  studentFixtures(t)
  let failLogout
  const logout = t.mock.method(api, 'studentLogout', () => new Promise((_, reject) => { failLogout = reject }))
  const browser = tabs(t)
  const first = await browser.open(StudentApp)
  const second = await browser.open(StudentApp)
  assert.match(first.text(), /Merhaba Örnek!/)
  assert.match(second.text(), /Merhaba Örnek!/)

  await first.click('Ben Örnek değilim')
  assert.equal(storage.getItem(TOKEN), null)
  assert.match(first.text(), /Adını seç/)
  assert.doesNotMatch(first.text(), /Merhaba Örnek!/)
  await browser.changed(TOKEN, 'ilk', null)
  assert.match(second.text(), /Adını seç/)
  assert.doesNotMatch(second.text(), /Merhaba Örnek!/)
  assert.deepEqual(logout.mock.calls.map(call => call.arguments), [['ilk']])
  await act(async () => { failLogout(new Error('RPC bulunamadı')) })
  assert.match(first.text(), /Adını seç/)
})

test('başka hesap açılınca eski sekme kapanır ve geç kalan ana sayfa cevabı özel ekranı açamaz', async (t) => {
  studentFixtures(t)
  let finish
  t.mock.method(api, 'home', () => new Promise(resolve => { finish = resolve }))
  const logout = t.mock.method(api, 'studentLogout', async () => {})
  const browser = tabs(t)
  const tab = await browser.open(StudentApp)
  assert.match(tab.text(), /Yükleniyor/)
  storage.setItem(TOKEN, 'yeni')
  await browser.changed(TOKEN, 'ilk', 'yeni')
  await act(async () => { finish(home) })
  assert.match(tab.text(), /Adını seç/)
  assert.doesNotMatch(tab.text(), /Merhaba Örnek!/)
  assert.equal(storage.getItem(TOKEN), 'yeni')
  assert.equal(logout.mock.callCount(), 0)
})

test('eski sekmenin çıkışı, yeni hesabın anahtarını silmez ve yalnız eskiyi iptal eder', async (t) => {
  studentFixtures(t)
  const logout = t.mock.method(api, 'studentLogout', async () => { throw new TypeError('Failed to fetch') })
  const browser = tabs(t)
  const tab = await browser.open(StudentApp)
  storage.setItem(TOKEN, 'yeni') // Diğer sekmenin bildirimi henüz işlenmedi.
  await tab.click('Ben Örnek değilim')
  assert.equal(storage.getItem(TOKEN), 'yeni')
  assert.match(tab.text(), /Adını seç/)
  assert.deepEqual(logout.mock.calls.map(call => call.arguments), [['ilk']])
})

test('demo öğretmen başka sekmede çıkınca hesap hareketleri kaldırılır', async (t) => {
  store.clear()
  await api.teacherLogin('', '')
  t.mock.method(api, 'tAssignments', async () => [])
  t.mock.method(api, 'tStudents', async () => [])
  t.mock.method(api, 'tActivity', async () => [
    { id: 'p', student_id: 'a', student_name: 'A', peer_id: 'b', peer_name: 'B', text: 'Özel ileti',
      at: '2026-12-15T09:00:00Z', kind: 'message_sent', detail: null, read_at: null, note: null, source: 'server' },
  ])
  const browser = tabs(t)
  const tab = await browser.open(TeacherApp)
  await tab.click('Hareketler')
  assert.match(tab.text(), /Özel ileti/)
  const old = storage.getItem(DEMO)
  const next = JSON.stringify({ ...JSON.parse(old), teacher: false })
  storage.setItem(DEMO, next)
  await browser.changed(DEMO, old, next)
  assert.match(tab.text(), /Öğretmen girişi/)
  assert.doesNotMatch(tab.text(), /Özel ileti|Hesap hareketleri/)
})

test('öğretmen çıkışı başarısızsa yazışmalar gizlenir ve çıkış yeniden denenebilir', async (t) => {
  store.clear()
  await api.teacherLogin('', '')
  t.mock.method(api, 'tAssignments', async () => [])
  t.mock.method(api, 'tActivity', async () => [
    { id: 'x', student_id: 'a', student_name: 'A', peer_id: 'b', peer_name: 'B', text: 'Özel ileti',
      at: '2026-12-15T09:00:00Z', kind: 'message_sent', detail: null, read_at: null, note: null, source: 'server' },
  ])
  let retry = false
  t.mock.method(api, 'teacherLogout', async () => {
    if (!retry) throw new Error('ağ kesintisi')
  })
  const tab = await tabs(t).open(TeacherApp)
  await tab.click('Hareketler')
  assert.match(tab.text(), /Özel ileti/)
  await tab.click('Çıkış')
  assert.match(tab.text(), /Çıkış tamamlanamadı/)
  assert.doesNotMatch(tab.text(), /Özel ileti|Öğretmen girişi/)
  retry = true
  await tab.click('Çıkışı yeniden dene')
  assert.match(tab.text(), /Öğretmen girişi/)
})

test('öğretmen: öğrenci kısayolu, ilk 50 hareket, devamı ve temiz filtrelerle yenileme', async (t) => {
  store.clear()
  await api.teacherLogin('', '')
  t.mock.method(api, 'tAssignments', async () => [])
  t.mock.method(api, 'tStudents', async () => [
    { id: 'a', display_name: 'Ali', animal: 'cat', grade: 3, gender: null, pin: null, stars: 0 },
  ])
  t.mock.method(api, 'tActivityStudents', async () => [{ id: 'a', display_name: 'Ali', grade: 3 }])
  const row = (id, overrides = {}) => ({
    id, student_id: 'a', student_name: 'Ali', peer_id: null, peer_name: null, text: null,
    at: '2026-12-15T22:00:00Z', kind: 'login_failed', detail: 'PIN_HATALI', read_at: null, note: null,
    source: 'server', ...overrides,
  })
  const activity = t.mock.method(api, 'tActivity', async ({ before }) => before
    ? [row('older', { kind: 'home', source: 'app', at: '2026-12-14T21:00:00Z' })]
    : Array.from({ length: 50 }, (_, index) => row(`event-${index}`)))
  const tab = await tabs(t).open(TeacherApp)
  await tab.click('Öğrenciler')
  await tab.click('Ali hesap hareketleri')
  assert.equal(activity.mock.calls[0].arguments[0].studentId, 'a')
  assert.match(tab.text(), /Ali hesabıBaşarısız şifre denemesiSistem kaydı/)
  assert.match(tab.text(), /16 Aralık 2026/)
  assert.doesNotMatch(tab.text(), /PIN_HATALI/)
  await tab.click('Daha eski hareketleri göster')
  assert.equal(activity.mock.calls[1].arguments[0].before, 'event-49')
  assert.match(tab.text(), /Ana sayfayı açtıÖğrenci uygulaması/)
  assert.match(tab.text(), /15 Aralık 2026/)
  await tab.click('Filtreleri temizle')
  assert.equal(activity.mock.calls[2].arguments[0].studentId, undefined)
  assert.doesNotMatch(tab.text(), /Ana sayfayı açtı/)
  await tab.click('Yenile')
  assert.equal(activity.mock.callCount(), 4)
})

test('canlı API öğretmen oturumu açıkken öğrenci çıkışını anon olarak gönderir', async (t) => {
  const calls = []
  const authEvents = []
  let rejectLogout = true
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init)
    const path = new URL(request.url).pathname
    if (path === '/auth/v1/token') return Response.json({
      access_token: 'ogretmen', refresh_token: 'r', expires_in: 3600, token_type: 'bearer', user: { id: 'u' },
    })
    if (path === '/auth/v1/logout') return rejectLogout
      ? Response.json({ message: 'Oturum kapanmadı' }, { status: 400 })
      : new Response(null, { status: 204 })
    calls.push([path, await request.json(), request.headers.get('Authorization')])
    return new Response(null, { status: 204 })
  })
  const live = makeSupabaseApi('https://test.invalid', 'anon', 'TEST')
  const unsubscribe = live.onTeacherSessionChange(teacherId => authEvents.push(teacherId))
  await live.teacherLogin('ogretmen@example.test', 'x')
  assert.equal(authEvents.at(-1), 'u')
  await live.studentLogout('eski')
  assert.deepEqual(calls, [['/rest/v1/rpc/student_logout', { p_token: 'eski' }, 'Bearer anon']])
  await assert.rejects(live.teacherLogout(), /Oturum kapanmadı/)
  assert.equal(authEvents.at(-1), 'u')
  rejectLogout = false
  await live.teacherLogout()
  assert.equal(authEvents.at(-1), null)
  const count = authEvents.length
  unsubscribe()
  await live.teacherLogin('ogretmen@example.test', 'x')
  assert.equal(authEvents.length, count)
})
