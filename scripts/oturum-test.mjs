import assert from 'node:assert/strict'
import { setMaxListeners } from 'node:events'
import test, { after, before } from 'node:test'
import { act, createElement as h, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createServer } from 'vite'

const TOKEN = 'odevrotasi_token'
const DEMO = 'odevrotasi_demo_v2'
const reviewAudio = 'data:audio/webm;base64,YQ=='
const reviewPhoto = 'data:image/jpeg;base64,/9j/2Q=='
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
  get isConnected() { return this.ownerDocument.contains(this) }
  contains(node) {
    for (let el = node; el; el = el.parentNode) if (el === this) return true
    return false
  }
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
    Object.assign(this, {
      tagName: this.nodeName, namespaceURI: ns, attrs: new Map(), style: { setProperty() {} },
      classList: { add() {}, remove() {} }, // Arkadaşı olan avatarın göz kırpma efekti.
    })
  }
  focus() {}
  getBoundingClientRect() { return { top: 0, bottom: 0 } }
  showModal() { this.open = true }
  close() { this.open = false; this.dispatchEvent(new Event('close')) }
  scrollTo() {}
  pause() { this.pauseCount = (this.pauseCount ?? 0) + 1 }
  querySelector(tag) {
    if (tag === '.shop-filters button[aria-pressed="true"]') {
      const filters = this.childNodes.find(child => child.getAttribute?.('class') === 'shop-filters')
      return filters?.childNodes.find(child => child.tagName === 'BUTTON' && child.getAttribute('aria-pressed') === 'true')
    }
    const attr = /^\[(data-(?:trial|show)-part)="(\w+)"\]$/.exec(tag)
    for (const child of this.childNodes) {
      if (attr && child.getAttribute?.(attr[1]) === attr[2]) return child
      if (child.tagName === tag.toUpperCase()) return child
      const found = child.querySelector?.(tag)
      if (found) return found
    }
  }
  get options() { return this.childNodes.filter(node => node.tagName === 'OPTION') }
  setAttribute(name, value) { this.attrs.set(name, String(value)) }
  getAttribute(name) { return this.attrs.get(name) ?? null }
  removeAttribute(name) { this.attrs.delete(name) }
}
function button(node, text) {
  if (node.tagName === 'BUTTON' && (node.textContent.trim() === text || node.getAttribute('aria-label') === text)) return node
  for (const child of node.childNodes) {
    const found = button(child, text)
    if (found) return found
  }
}
function tabs(t) {
  const doc = Object.assign(new Node(9, '#document'), {
    visibilityState: 'visible',
    getElementById: () => null, querySelector: () => null,
    createElement: tag => new Element(tag, 'http://www.w3.org/1999/xhtml'),
    createElementNS: (ns, tag) => new Element(tag, ns),
    createTextNode: value => Object.assign(new Node(3, '#text'), { nodeValue: value }),
  })
  const win = Object.assign(new EventTarget(), {
    location: { hash: '#/ogretmen' },
    document: doc, innerWidth: 1024, HTMLIFrameElement: class {}, Image: class {}, Node, scrollTo() {}, setTimeout, clearTimeout, setInterval, clearInterval,
  })
  doc.defaultView = win
  const global = { document: doc, window: win, HTMLElement: Element, Image: win.Image, IS_REACT_ACT_ENVIRONMENT: true }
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
        find: tag => host.querySelector(tag),
        portraitWidth(container) {
          const byClass = (node, name) => {
            if (node.getAttribute?.('class')?.split(' ').includes(name)) return node
            for (const child of node.childNodes) {
              const found = byClass(child, name)
              if (found) return found
            }
          }
          const parent = byClass(host, container)
          assert.ok(parent, 'Portre alanı bulunamadı ' + container)
          const avatar = byClass(parent, 'avatar')
          assert.ok(avatar, 'Portre bulunamadı ' + container)
          return Number.parseFloat(avatar.style.width)
        },
        async resize(width) {
          win.innerWidth = width
          await act(async () => { win.dispatchEvent(new Event('resize')) })
        },
        hasButton: text => Boolean(button(host, text)),
        disabled: text => button(host, text).getAttribute('disabled') !== null,
        description: text => button(host, text).getAttribute('aria-describedby'),
        async submit() {
          const target = host.querySelector('form')
          assert.ok(target)
          const event = Object.defineProperty(new Event('submit', { cancelable: true }), 'target', { value: target })
          await act(async () => { host.dispatchEvent(event) })
        },
        async toggle(tag) {
          const target = host.querySelector(tag)
          target.checked = !target.checked
          const event = Object.defineProperty(new Event('click'), 'target', { value: target })
          await act(async () => { host.dispatchEvent(event) })
        },
        async click(text, container = host) {
          const target = button(container, text)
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
function studentFixtures(t, social = async () => ({ seen: {}, stars: 0, game: null })) {
  t.mock.method(api, 'social', social)
  store.clear()
  storage.setItem(TOKEN, 'ilk')
  t.mock.method(api, 'home', async () => home)
  t.mock.method(api, 'studentTasks', async () => [])
  t.mock.method(api, 'roster', async () => ({ className: 'Test', students: [] }))
}

test('avatar hareketi görünürlükle durup başlar ve eski dokunuşu yinelemez', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'IntersectionObserver')
  const observers = []
  globalThis.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; this.elements = new Set(); observers.push(this) }
    observe(element) { this.elements.add(element) }
    unobserve(element) { this.elements.delete(element) }
    disconnect() { this.elements.clear() }
    set(element, isIntersecting) { this.callback([{ target: element, isIntersecting }]) }
  }
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'IntersectionObserver', original)
    else delete globalThis.IntersectionObserver
  })
  const { useVisible, useSurprise } = await vite.ssrLoadModule('/src/avatar/motion/movement.ts')
  function Probe() {
    const root = useRef(null)
    const visible = useVisible(root)
    const [trigger, setTrigger] = useState(0)
    const cue = useSurprise(visible, trigger, 'basic')
    return h('div', { ref: root }, h('output', null, `${visible ? 'running' : 'paused'}:${cue ? 'touch' : 'idle'}`),
      h('button', { onClick: () => setTrigger(value => value + 1) }, 'Dokun'))
  }
  const tab = await tabs(t).open(Probe)
  const observer = observers[0]
  const element = [...observer.elements][0]
  assert.equal(tab.find('output').textContent, 'paused:idle')
  await act(async () => observer.set(element, true))
  assert.equal(tab.find('output').textContent, 'running:idle')
  await tab.click('Dokun')
  assert.equal(tab.find('output').textContent, 'running:touch')

  document.hidden = true
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  assert.equal(tab.find('output').textContent, 'paused:idle')
  document.hidden = false
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  assert.equal(tab.find('output').textContent, 'running:idle')
  await act(async () => observer.set(element, false))
  assert.equal(tab.find('output').textContent, 'paused:idle')
  await act(async () => observer.set(element, true))
  assert.equal(tab.find('output').textContent, 'running:idle')
})

test('avatar hareketi IntersectionObserver yokken başlar ve görünürlük dinleyicisini temizler', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'IntersectionObserver')
  delete globalThis.IntersectionObserver
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'IntersectionObserver', original)
    else delete globalThis.IntersectionObserver
  })
  const { useVisible } = await vite.ssrLoadModule('/src/avatar/motion/movement.ts')
  function Probe() {
    const root = useRef(null)
    const visible = useVisible(root)
    return h('output', { ref: root }, visible ? 'running' : 'paused')
  }
  tabs(t)
  const host = document.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const added = t.mock.method(document, 'addEventListener')
  const removed = t.mock.method(document, 'removeEventListener')
  await act(async () => root.render(h(Probe)))
  assert.equal(host.textContent, 'running')
  assert.ok(added.mock.calls.some(call => call.arguments[0] === 'visibilitychange'))
  await act(async () => root.unmount())
  assert.ok(removed.mock.calls.some(call => call.arguments[0] === 'visibilitychange'))
})

test('satranç girişinde bağlantı hatası odağı korur ve yeniden denenebilir', { timeout: 5000 }, async t => {
  const { ChessEntrance } = await vite.ssrLoadModule('/src/chess/ChessEntrance.tsx')
  const browser = tabs(t)
  const environment = vite.environments.ssr
  const fetchModule = environment.fetchModule.bind(environment)
  const attempts = []
  t.mock.method(environment, 'fetchModule', (url, ...args) => {
    if (url !== '/src/chess/ChessClub' && url !== '/src/chess/ChessClub.tsx') return fetchModule(url, ...args)
    const attempt = Promise.withResolvers()
    attempts.push(attempt)
    return attempt.promise
  })
  t.mock.method(Element.prototype, 'focus', function () { document.activeElement = this })
  const locked = await browser.open(() => h(ChessEntrance, { me: home.me, token: '', locked: true }))
  assert.ok(locked.disabled('Satranç oyna'))
  await locked.click('Satranç oyna')

  const tab = await browser.open(() => h('div', null,
    h(ChessEntrance, { me: home.me, token: '', locked: false }), h('button', null, 'Başka işlem')))
  const other = button(document, 'Başka işlem')
  const trigger = button(other.parentNode, 'Satranç oyna')
  assert.equal(attempts.length, 0)
  trigger.focus()
  await tab.click('Satranç oyna')
  assert.equal(tab.disabled('Açılıyor…'), false)
  assert.equal(trigger.getAttribute('aria-disabled'), 'true')
  await tab.click('Açılıyor…')
  assert.equal(attempts.length, 1)
  await act(async () => attempts[0].reject(new Error('503')))
  assert.equal(document.activeElement, trigger)
  assert.equal(button(other.parentNode, 'Tekrar dene'), trigger)
  assert.equal(tab.disabled('Tekrar dene'), false)
  assert.equal(trigger.getAttribute('aria-disabled'), null)
  const alert = other.parentNode.childNodes.find(node => node.getAttribute?.('role') === 'alert')
  assert.equal(alert?.textContent, 'Satranç açılmadı. Bağlantını kontrol et.')

  await tab.click('Tekrar dene')
  assert.equal(attempts.length, 2)
  other.focus()
  await act(async () => attempts[1].reject(new Error('503')))
  assert.equal(document.activeElement, other)
  assert.ok(tab.hasButton('Tekrar dene'))
})

test('geciken satranç odak ayrılıp dönse de açılmaz ve modülü sonraki açılışa saklar', { timeout: 5000 }, async t => {
  const { ChessEntrance } = await vite.ssrLoadModule('/src/chess/ChessEntrance.tsx')
  const browser = tabs(t)
  window.localStorage = storage
  const environment = vite.environments.ssr
  const fetchModule = environment.fetchModule.bind(environment)
  const gate = Promise.withResolvers()
  let requests = 0
  t.mock.method(environment, 'fetchModule', async (url, ...args) => {
    if (url === '/src/chess/ChessClub' || url === '/src/chess/ChessClub.tsx') {
      requests++
      await gate.promise
    }
    return fetchModule(url, ...args)
  })
  t.mock.method(Element.prototype, 'focus', function () { document.activeElement = this })
  const tab = await browser.open(() => h('div', null,
    h(ChessEntrance, { me: home.me, token: '', locked: false }),
    h('button', null, 'Başka işlem'), h('button', null, 'Bir sonraki işlem')))
  const other = button(document, 'Başka işlem')
  other.focus()
  await tab.click('Satranç oyna')
  assert.ok(tab.hasButton('Açılıyor…'))
  assert.equal(requests, 1)
  assert.equal(document.activeElement, other)
  for (const target of [button(document, 'Bir sonraki işlem'), other]) {
    target.focus()
    document.dispatchEvent(Object.defineProperty(new Event('focusin'), 'target', { value: target }))
  }
  await act(async () => {
    gate.resolve()
    await vite.ssrLoadModule('/src/chess/ChessClub.tsx')
  })
  assert.equal(document.activeElement, other)
  assert.equal(tab.find('dialog'), undefined)
  assert.ok(tab.hasButton('Satranç oyna'))

  const finishedRequests = requests
  await tab.click('Satranç oyna')
  assert.equal(tab.find('dialog')?.open, true)
  assert.equal(requests, finishedRequests)
})

test('satranç düğmesi başlangıçta gizli sekmede odak almadan oyunu açabilir', async t => {
  const { ChessEntrance } = await vite.ssrLoadModule('/src/chess/ChessEntrance.tsx')
  const browser = tabs(t)
  window.localStorage = storage
  document.visibilityState = 'hidden'
  const tab = await browser.open(() => h('div', null,
    h(ChessEntrance, { me: home.me, token: '', locked: false }), h('button', null, 'Başka işlem')))
  document.activeElement = button(document, 'Başka işlem')
  await tab.click('Satranç oyna')
  await act(async () => { await vite.ssrLoadModule('/src/chess/ChessClub.tsx') })
  assert.equal(tab.find('dialog')?.open, true)
})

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
    { id: 'p', student_id: 'a', student_name: 'A', peer_id: 'b', peer_name: 'B', detail: 'Özel hareket',
      at: '2026-12-15T09:00:00Z', kind: 'profile', source: 'app' },
  ])
  const browser = tabs(t)
  const tab = await browser.open(TeacherApp)
  await tab.click('Hareketler')
  assert.match(tab.text(), /Özel hareket/)
  const old = storage.getItem(DEMO)
  const next = JSON.stringify({ ...JSON.parse(old), teacher: false })
  storage.setItem(DEMO, next)
  await browser.changed(DEMO, old, next)
  assert.match(tab.text(), /Öğretmen girişi/)
  assert.doesNotMatch(tab.text(), /Özel hareket|Hesap hareketleri/)
})

test('öğretmen çıkışı başarısızsa hareketler gizlenir ve çıkış yeniden denenebilir', async (t) => {
  store.clear()
  await api.teacherLogin('', '')
  t.mock.method(api, 'tAssignments', async () => [])
  t.mock.method(api, 'tActivity', async () => [
    { id: 'x', student_id: 'a', student_name: 'A', peer_id: 'b', peer_name: 'B', detail: 'Özel hareket',
      at: '2026-12-15T09:00:00Z', kind: 'profile', source: 'app' },
  ])
  let retry = false
  t.mock.method(api, 'teacherLogout', async () => {
    if (!retry) throw new Error('ağ kesintisi')
  })
  const tab = await tabs(t).open(TeacherApp)
  await tab.click('Hareketler')
  assert.match(tab.text(), /Özel hareket/)
  await tab.click('Çıkış')
  assert.match(tab.text(), /Çıkış tamamlanamadı/)
  assert.doesNotMatch(tab.text(), /Özel hareket|Öğretmen girişi/)
  retry = true
  await tab.click('Çıkışı yeniden dene')
  assert.match(tab.text(), /Öğretmen girişi/)
})

test('öğretmen: öğrenci kısayolu, ilk 50 hareket, devamı ve temiz filtrelerle yenileme', async (t) => {
  store.clear()
  await api.teacherLogin('', '')
  t.mock.method(api, 'tAssignments', async () => [])
  t.mock.method(api, 'tStudents', async () => [
    { id: 'a', display_name: 'Ali', animal: 'cat', grade: 3, gender: null, pin: '24681', stars: 0 },
  ])
  t.mock.method(api, 'tActivityStudents', async () => [{ id: 'a', display_name: 'Ali', grade: 3 }])
  const row = (id, overrides = {}) => ({
    id, student_id: 'a', student_name: 'Ali', peer_id: null, peer_name: null,
    at: '2026-12-15T22:00:00Z', kind: 'login_failed', detail: 'PIN_HATALI',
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

test('öğretmen: eski sohbet kayıtları çizilmez, sayfalama ve profil ziyareti sürer', async (t) => {
  store.clear()
  await api.teacherLogin('', '')
  t.mock.method(api, 'tAssignments', async () => [])
  const row = (id, kind) => ({ id, kind, student_id: 'a', student_name: 'Ali', peer_id: 'b', peer_name: 'Elif',
    at: '2026-12-15T09:00:00Z', detail: 'rejected', text: 'Gizli yazışma', note: 'merhaba', read_at: null, source: 'server' })
  const kinds = ['message_sent', 'message_read', 'conversation']
  const activity = t.mock.method(api, 'tActivity', async ({ before }) => before
    ? [{ ...row('ziyaret', 'profile'), detail: null }]
    : Array.from({ length: 50 }, (_, index) => row('eski-' + index, kinds[index % 3])))
  const tab = await tabs(t).open(TeacherApp)
  assert.equal(tab.hasButton('Sohbet'), false)
  await tab.click('Hareketler')
  assert.doesNotMatch(tab.text(), /Gizli yazışma|rejected|Hesap hareketi(?!e)|Bu aralıkta hareket kaydı yok/)
  assert.match(tab.text(), /Arkadaşlar/)
  assert.doesNotMatch(tab.text(), /[Mm]esaj|[Ss]ohbet|[Yy]azışma/)
  await tab.click('Daha eski hareketleri göster')
  assert.equal(activity.mock.calls[1].arguments[0].before, 'eski-49')
  assert.match(tab.text(), /Ali→diğer tarafElifArkadaşının profiline baktı/)
  assert.doesNotMatch(tab.text(), /Gizli yazışma/)
})

test('öğretmen: demo şifreleri görünür, sıfırlama ve ekleme otomatik 5 haneli şifre verir', async (t) => {
  store.clear()
  const tab = await tabs(t).open(TeacherApp)
  assert.match(tab.text(), /Demo öğrencilerinin şifreleri Öğrenciler sekmesinde/)
  await tab.submit()
  await tab.click('Öğrenciler')
  const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 150)) })
  await settle()
  const seedPins = JSON.parse(storage.getItem(DEMO)).students.map(student => student.pin)
  const students = () => JSON.parse(storage.getItem(DEMO)).students
  const ali = students().find(student => student.display_name === 'Ali')
  assert.match(tab.text(), /•••••/)
  assert.equal(tab.text().includes(ali.pin), false)
  await tab.toggle('input')
  for (const { pin } of students()) assert.ok(tab.text().includes(pin))
  const original = globalThis.confirm
  t.after(() => { if (original === undefined) delete globalThis.confirm; else globalThis.confirm = original })
  let question
  globalThis.confirm = text => { question = text; return true }
  await tab.click('Şifre sıfırla')
  await settle()
  assert.match(question, /5 haneli yeni şifresi otomatik oluşur/)
  assert.doesNotMatch(question, /mesaj|kendisi seçer/i)
  const changed = students().filter((student, index) => student.pin !== seedPins[index])
  assert.equal(changed.length, 1)
  assert.match(changed[0].pin, /^[1-9][0-9]{4}$/)
  assert.match(tab.text(), /için yeni şifre hazır/)
  assert.equal(tab.text().includes(changed[0].pin), false) // sıfırlayınca şifreler yeniden gizlenir
  await act(async () => { await api.tAddStudent({ display_name: 'Yeni', grade: 3, gender: null }) })
  assert.match(students().at(-1).pin, /^[1-9][0-9]{4}$/)
  await tab.click('Sınıf hedefi')
  await tab.click('Öğrenciler')
  await settle()
  assert.match(tab.text(), /Yeni/)
  assert.doesNotMatch(tab.text(), /ilk girişte yeni şifresini/)
})

test('öğrenci: arkadaş yalnız profiliyle açılır, mesaj alanı ve isteği yoktur', async (t) => {
  studentFixtures(t)
  const mate = (id, display_name, extra) => ({ id, display_name, animal: 'none', equipped: {}, gender: null, ...extra })
  t.mock.method(api, 'home', async () => ({ ...home, classmates: [mate('z', 'Zeynep'), mate('c', 'Çınar', { gender: 'erkek' }), mate('b', 'Ali')] }))
  const activity = t.mock.method(api, 'activity', async () => {})
  const tab = await tabs(t).open(StudentApp)
  assert.match(tab.text(), /Sınıf arkadaşların.*Ali.*Çınar.*Zeynep/s)
  assert.equal(tab.find('dialog'), undefined)
  await tab.click('Çınar profilini aç')
  const dialog = tab.find('dialog')
  assert.equal(dialog.open, true)
  assert.equal(dialog.querySelector('h2').textContent, 'Çınar')
  assert.ok(dialog.querySelector('svg'))
  for (const tag of ['textarea', 'form', 'input']) assert.equal(dialog.querySelector(tag), undefined)
  assert.doesNotMatch(tab.text(), /[Mm]esaj|[Ss]ohbet|Hazır notlar|Gönder|[Kk]ombin/)
  assert.deepEqual(activity.mock.calls.map(call => call.arguments).filter(([, kind]) => kind !== 'home'),
    [['ilk', 'profile', undefined, 'c']])
  await tab.click('Kapat')
  assert.equal(tab.find('dialog'), undefined)
})

async function previewPanel(t) {
  store.clear()
  await api.teacherLogin('', '')
  const previewHome = { ...home, owned: [] }
  t.mock.method(api, 'tAssignments', async () => [])
  t.mock.method(api, 'tStudents', async () => [{ ...home.me, pin: '24681' }])
  t.mock.method(api, 'shop', async () => [])
  const read = t.mock.method(api, 'tPreview', async () => ({ home: previewHome, tasks: [], practice: null }))
  const calls = []
  for (const method of ['login', 'studentLogout', 'activity', 'social',
    'submit', 'studentTasks', 'submitTask', 'buy', 'equip', 'equipTogether', 'setGender', 'home']) {
    t.mock.method(api, method, async () => { calls.push(method); throw new Error('Öğrenci API çağrısı') })
  }
  const browser = tabs(t)
  const tab = await browser.open(TeacherApp)
  await tab.click('Öğrenciler')
  return { tab, browser, read, calls, previewHome }
}

test('Dene mevcut öğrenci oturumunu, taslağını, açıldı bilgisini ve gerçek API’yi kullanmaz', async t => {
  const { tab, read, calls, previewHome } = await previewPanel(t)
  const assignment = { id: 'hafta', title: 'Sayılar', closes_at: new Date(Date.now() + 3600_000).toISOString(),
    questions: [{ id: 'q', type: 'tf', text: 'Bir çifttir.', options: ['Doğru', 'Yanlış'] }] }
  previewHome.assignment = assignment
  read.mock.mockImplementation(async () => ({ home: previewHome, tasks: [],
    practice: { ...assignment, grade: 3, opens_at: new Date().toISOString(), questions: [{ ...assignment.questions[0], answer: 1 }] } }))
  storage.setItem(TOKEN, 'öğrencinin-açık-oturumu')
  storage.setItem('odev-rotasi:taslak:a:hafta', JSON.stringify({ answers: { q: 0 }, i: 0 }))
  const previous = new Map(store)
  const reads = t.mock.method(storage, 'getItem')
  const writes = [t.mock.method(storage, 'setItem'), t.mock.method(storage, 'removeItem')]
  await tab.click('Dene (Örnek)')
  assert.match(tab.text(), /Merhaba Örnek!/)
  assert.deepEqual(read.mock.calls[0].arguments, ['a'])
  await tab.click('Başla')
  await tab.click('Yanlış')
  await tab.click('Çık')
  assert.match(tab.text(), /Kontrol et/)
  await tab.click('Öğrencilere dön')
  await tab.click('Dene (Örnek)')
  assert.match(tab.text(), /Başla/)
  assert.doesNotMatch(tab.text(), /Kontrol et/)
  assert.deepEqual(calls, [])
  assert.deepEqual(store, previous)
  assert.ok(reads.mock.calls.every(c => c.arguments[0] === DEMO))
  assert.ok(writes.every(fn => fn.mock.callCount() === 0))
  const { hasUnopened, topicKey } = await vite.ssrLoadModule('/src/student/homework.ts')
  assert.equal(hasUnopened('a', [topicKey('hafta', 0)], storage), true)
})

test('planlı ödev denemede çözülebilir, çıkınca gerçek takvim ve teslim durumu korunur', async t => {
  const { tab, read, calls, previewHome } = await previewPanel(t)
  previewHome.next_opens_at = new Date(Date.now() + 3600_000).toISOString()
  const practice = { id: 'gelecek', grade: 3, title: 'Yeni konu', opens_at: previewHome.next_opens_at,
    closes_at: new Date(Date.now() + 7200_000).toISOString(),
    questions: [{ id: 'q', type: 'tf', text: 'İki çifttir.', options: ['Doğru', 'Yanlış'], answer: 0 }] }
  read.mock.mockImplementation(async () => ({ home: previewHome, tasks: [], practice }))
  await tab.click('Dene (Örnek)')
  assert.match(tab.text(), /günü açılacak/)
  await tab.click('Ortak ödevi dene')
  await tab.click('Başla')
  await tab.click('Doğru')
  await tab.click('Bitir')
  await tab.click('Gönder!')
  assert.match(tab.text(), /1 \/ 1 doğru/)
  await tab.click('Öğrencilere dön')
  await tab.click('Dene (Örnek)')
  assert.match(tab.text(), /günü açılacak/)
  assert.doesNotMatch(tab.text(), /Tamamladın|Görev tamam!/)
  assert.equal(previewHome.my_result, null)
  assert.equal(previewHome.me.stars, 0)
  assert.deepEqual(calls, [])
})

test('bireysel ödev yönergesini denemede açmak öğrenciye ait yeni işaretini etkilemez', async t => {
  const { tab, read, calls, previewHome } = await previewPanel(t)
  const task = { id: 'kisa', kind: 'photo', title: 'Yazma', instruction: 'Bir çiçek çiz.',
    closes_at: new Date(Date.now() + 3600_000).toISOString(), submitted_at: null }
  read.mock.mockImplementation(async () => ({ home: previewHome, tasks: [task], practice: null }))
  await tab.click('Dene (Örnek)')
  await tab.click('Başla')
  assert.doesNotMatch(tab.text(), /Bir çiçek çiz\./)
  await tab.click('Hazırım')
  assert.match(tab.text(), /Bir çiçek çiz\./)
  await tab.click('Listeye dön')
  assert.doesNotMatch(tab.text(), /! Yeni/)
  await tab.click('Öğrencilere dön')
  await tab.click('Dene (Örnek)')
  assert.match(tab.text(), /! Yeni/)
  const { hasUnopened, taskKey } = await vite.ssrLoadModule('/src/student/homework.ts')
  assert.equal(hasUnopened('a', [taskKey(task.id)], storage), true)
  assert.deepEqual(calls, [])
})

test('iptal edilen, yetkisiz veya yanlış öğrenciye ait yanıt deneme ekranını açmaz', async t => {
  const { tab, read, calls, previewHome } = await previewPanel(t)
  const late = Promise.withResolvers()
  read.mock.mockImplementationOnce(() => late.promise)
  await tab.click('Dene (Örnek)')
  await tab.click('Vazgeç')
  read.mock.mockImplementationOnce(async () => { throw new Error('YETKISIZ') })
  await tab.click('Dene (Örnek)')
  assert.match(tab.text(), /deneme açılamadı/)
  await act(async () => late.resolve({ home: previewHome, tasks: [], practice: null }))
  assert.doesNotMatch(tab.text(), /Merhaba Örnek!/)
  read.mock.mockImplementationOnce(async () => ({ home: { ...previewHome, me: { ...previewHome.me, id: 'b' } }, tasks: [], practice: null }))
  await tab.click('Dene (Örnek)')
  assert.match(tab.text(), /deneme açılamadı/)
  assert.doesNotMatch(tab.text(), /Öğrencilere dön/)
  assert.deepEqual(calls, [])
})

test('öğretmen diğer sekmeden çıkınca açık deneme kapanır, bekleyen okuma da ekranı geri açamaz', async t => {
  for (const pending of [true, false]) await t.test(pending ? 'bekleyen' : 'açık', async t => {
    const { tab, browser, read, calls, previewHome } = await previewPanel(t)
    const request = Promise.withResolvers()
    if (pending) read.mock.mockImplementation(() => request.promise)
    await tab.click('Dene (Örnek)')
    assert.equal(read.mock.callCount(), 1)
    if (!pending) assert.match(tab.text(), /Merhaba Örnek!/)
    const old = storage.getItem(DEMO)
    const next = JSON.stringify({ ...JSON.parse(old), teacher: false })
    storage.setItem(DEMO, next)
    await browser.changed(DEMO, old, next)
    await act(async () => request.resolve({ home: previewHome, tasks: [], practice: null }))
    assert.match(tab.text(), /Öğretmen girişi/)
    assert.doesNotMatch(tab.text(), /Örnek|Öğrencilere dön/)
    assert.deepEqual(calls, [])
  })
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

test('Sonuçlar aynı teslim saatini birleştirir, yalnız açılan adımın dosyasını ister ve geç yanıtı atar', async (t) => {
  store.clear()
  await api.teacherLogin('', '')
  const date = days => new Date(Date.now() + days * 86400e3).toISOString()
  const closes_at = date(2)
  const sent = { student_id: 'p', submitted_at: date(-1), expires_at: date(5) }
  const tasks = [
    { id: 'b', title: '2. Çiz', kind: 'photo', instruction: 'Resim yap.', closes_at, recipients: [sent] },
    { id: 'a', title: '1. Oku', kind: 'audio', instruction: 'Sesli oku.', closes_at, recipients: [sent] },
  ]
  const group = [{ id: 'g', title: 'Ortak', grade: 4, opens_at: date(-1), closes_at: date(1), questions: [] }]
  t.mock.method(api, 'tAssignments', async () => group)
  t.mock.method(api, 'tStudents', async () => [{ id: 'p', display_name: 'Örnek', grade: 4, gender: null }])
  t.mock.method(api, 'tTasks', async () => tasks)
  const subs = t.mock.method(api, 'tSubmissions', async () => [])
  const audio = Promise.withResolvers()
  const media = t.mock.method(api, 'tTaskMedia', async id => id === 'a' ? audio.promise : reviewPhoto)
  const browser = tabs(t)
  window.location.hash = '#/ogretmen/sonuclar'
  const tab = await browser.open(TeacherApp)
  assert.equal(tab.find('select').options.length, 2)
  assert.match(tab.text(), /2 \/ 2Dosya teslim edildi/)
  assert.equal(subs.mock.callCount(), 0)
  assert.equal(media.mock.callCount(), 0)
  await tab.click('Cevapları incele')
  assert.match(tab.find('dialog').textContent, /Sesli oku/)
  await tab.click('Sonraki soru')
  await act(async () => { audio.resolve(reviewAudio) })
  assert.match(tab.find('dialog').textContent, /Resim yap/)
  assert.equal(tab.find('dialog').querySelector('audio'), undefined)
  assert.ok(tab.find('dialog').querySelector('img'))
  assert.deepEqual(media.mock.calls.map(call => call.arguments), [['a', 'p'], ['b', 'p']])
  await tab.click('Kapat')
  assert.equal(tab.find('dialog'), undefined)
  assert.equal(tab.hasButton('Bireysel ödevler'), false)
  await tab.click('Görevleri yönet')
  assert.equal(tab.hasButton('1. Oku görevini sil'), true)
  assert.equal(tab.hasButton('2. Çiz görevini sil'), true)
  await tab.click('Yönetimi kapat')
  assert.equal(tab.hasButton('1. Oku görevini sil'), false)
  await tab.click('Bireysel ödev ver')
  assert.match(tab.text(), /Öğrencileri seç/)
  await tab.click('Formu kapat')
  assert.match(tab.text(), /2 \/ 2Dosya teslim edildi/)
  assert.equal(subs.mock.callCount(), 0)
  assert.equal(media.mock.callCount(), 2)
})

test('Bireysel görevler okunamazsa ortak ödevin sonuçları kullanılabilir', async (t) => {
  store.clear()
  await api.teacherLogin('', '')
  t.mock.method(api, 'tAssignments', async () => [
    { id: 'g', title: 'Ortak', grade: 4, closes_at: new Date().toISOString(), questions: [] },
  ])
  t.mock.method(api, 'tStudents', async () => [{ id: 'p', display_name: 'Örnek', grade: 4, gender: null }])
  t.mock.method(api, 'tTasks', async () => { throw Error('TEST') })
  const subs = t.mock.method(api, 'tSubmissions', async () => [])
  t.mock.method(api, 'tProgress', async () => [])
  const browser = tabs(t)
  window.location.hash = '#/ogretmen/sonuclar'
  const tab = await browser.open(TeacherApp)
  assert.match(tab.text(), /Bireysel ödevler okunamadı/)
  assert.match(tab.text(), /0 \/ 1öğrenci teslim etti/)
  assert.deepEqual(subs.mock.calls.map(call => call.arguments), [['g']])
})

test('Sonuçlar içinde ilk bireysel görev verilebilir ve aynı seçimde yönetilebilir', async (t) => {
  store.clear()
  await api.teacherLogin('', '')
  const tasks = []
  t.mock.method(api, 'tAssignments', async () => [])
  t.mock.method(api, 'tStudents', async () => [{ id: 'p', display_name: 'Örnek', grade: 4, gender: null }])
  t.mock.method(api, 'tTasks', async () => tasks)
  const create = t.mock.method(api, 'tCreateTask', async input => {
    tasks.push({ ...input, id: 'task', recipients: input.student_ids.map(student_id => ({ student_id })) })
  })
  const remove = t.mock.method(api, 'tDeleteTask', async id => {
    assert.equal(id, 'task')
    tasks.pop()
  })
  const tab = await tabs(t).open(TeacherApp)
  assert.equal(tab.hasButton('Bireysel ödevler'), false)
  await tab.click('Sonuçlar')
  assert.match(tab.text(), /Henüz ödev yok/)
  await tab.click('Bireysel ödev ver')
  await tab.click('Tümünü seç')
  await tab.submit()
  assert.equal(create.mock.callCount(), 1)
  assert.deepEqual(create.mock.calls[0].arguments[0].student_ids, ['p'])
  assert.equal(tab.find('form'), undefined)
  assert.match(tab.text(), /0 \/ 1Dosya teslim edildi/)
  assert.equal(tab.find('select').options.length, 1)
  await tab.click('Görevleri yönet')
  const original = globalThis.confirm
  t.after(() => {
    if (original === undefined) delete globalThis.confirm
    else globalThis.confirm = original
  })
  globalThis.confirm = () => false
  await tab.click('Okuma ödevi görevini sil')
  assert.equal(remove.mock.callCount(), 0)
  globalThis.confirm = () => true
  await tab.click('Okuma ödevi görevini sil')
  assert.equal(remove.mock.callCount(), 1)
  assert.match(tab.text(), /Henüz ödev yok/)
  assert.equal(tab.hasButton('Görevleri yönet'), false)
})

test('Aynı gruba eklenen görev saniyeli teslim saatini korur ve sayacı hemen yeniler', async (t) => {
  store.clear()
  await api.teacherLogin('', '')
  const closes_at = new Date(Math.floor(Date.now() / 60000) * 60000 + 86400000 + 12345).toISOString()
  const recipients = [{ student_id: 'p' }]
  const tasks = [{ id: 'first', title: '1. Yaz', instruction: 'Yaz.', closes_at, recipients, kind: 'photo' }]
  t.mock.method(api, 'tAssignments', async () => [])
  t.mock.method(api, 'tStudents', async () => [{ id: 'p', display_name: 'Örnek', grade: 4, gender: null }])
  t.mock.method(api, 'tTasks', async () => tasks)
  t.mock.method(api, 'tCreateTask', async input => { tasks.push({ ...input, id: 'second', recipients }) })
  const browser = tabs(t)
  window.location.hash = '#/ogretmen/sonuclar'
  const tab = await browser.open(TeacherApp)
  await tab.click('Bireysel ödev ver')
  await tab.click('Tümünü seç')
  await tab.submit()
  assert.equal(tasks[1].closes_at, closes_at)
  assert.equal(tab.find('select').options.length, 1)
  assert.match(tab.text(), /0 \/ 2Dosya teslim edildi/)
})

async function openReview(t, work, resolveMedia) {
  store.clear()
  await api.teacherLogin('', '')
  const date = days => new Date(Date.now() + days * 86400e3).toISOString()
  const closes_at = date(2)
  const tasks = work.map(({ kind, instruction, state }, index) => ({
    id: 'work' + index, title: (index + 1) + '. Deneme', kind, instruction, closes_at,
    recipients: [{ student_id: 'p', submitted_at: state === 'waiting' ? null : date(-1),
      expires_at: state === 'waiting' ? null : date(state === 'expired' ? -1 : 4) }],
  }))
  t.mock.method(api, 'tAssignments', async () => [])
  t.mock.method(api, 'tStudents', async () => [{ id: 'p', display_name: 'Örnek', grade: 3, gender: null }])
  t.mock.method(api, 'tTasks', async () => structuredClone(tasks))
  const media = t.mock.method(api, 'tTaskMedia', resolveMedia ?? (async id => tasks.find(task => task.id === id).kind === 'audio' ? reviewAudio : reviewPhoto))
  const browser = tabs(t)
  window.location.hash = '#/ogretmen/sonuclar'
  const tab = await browser.open(TeacherApp)
  await tab.click('Cevapları incele')
  return { tab, media, tasks, dialog: () => tab.find('dialog').textContent }
}

test('İncelemede metin, soru ve yazma ayrı açılır, aynı kaydı tekrar istemez', async t => {
  const { tab, media, dialog } = await openReview(t, [
    { kind: 'audio', instruction: 'Sessiz bir yere geç. Kaydı başlat. İki cümleyi sesli oku. Sonra aynı kayıtta “Kuş nereye kondu?” sorusunu cevapla.\n\nKuş uçtu.\nDala kondu.' },
    { kind: 'photo', instruction: 'Bir cümle kur. Defterine yaz. Yazdığını oku. Fotoğrafını çek.\n\nkuş   •   dal   •   uçmak' },
  ])
  assert.match(dialog(), /İki cümleyi sesli oku.*Kuş uçtu\.\s*Dala kondu\..*Verdiği cevap/s)
  assert.doesNotMatch(dialog(), /Kuş nereye|uçmak|Sessiz bir|Kaydı başlat|Gönderdiği zaman|Son teslim|Saklama bitişi|Yönerge|Metin ve çalışma/)
  const player = tab.find('audio')
  assert.ok(player)
  await tab.click('Sonraki soru')
  assert.match(dialog(), /Cevabını sesli söyle.*Kuş nereye kondu\?.*Verdiği cevap/s)
  assert.doesNotMatch(dialog(), /Dala kondu|uçmak|Dinle ve gönder/)
  assert.equal(tab.find('audio'), player)
  assert.equal(player.pauseCount ?? 0, 0)
  await tab.click('Önceki soru')
  assert.equal(tab.find('audio'), player)
  await tab.click('Soru 3')
  assert.match(dialog(), /Defterine yaz.*kuş\s*•\s*dal\s*•\s*uçmak.*Verdiği cevap/s)
  assert.doesNotMatch(dialog(), /kontrol et|Fotoğrafını çek|Kuş nereye|Dala kondu/)
  assert.ok(tab.find('dialog').querySelector('img'))
  assert.equal(tab.find('audio'), undefined)
  assert.equal(tab.hasButton('Soru 4'), false)
  assert.deepEqual(media.mock.calls.map(c => c.arguments), [['work0', 'p'], ['work1', 'p']])
})

test('Tek kayıtlı saymada yalnız geçerli şekil grubu, çocukla aynı yönerge ve tek oynatıcı görünür', async t => {
  const { tab, media, dialog } = await openReview(t, [{
    kind: 'audio', instruction: 'Şekilleri tek tek say. Sonunda kaç tane bulduğunu söyle.\n\n★ ★\n\n■ ■ ■\n■ ■ ■\n\n▲ ▲ ▲',
  }])
  assert.match(dialog(), /Yıldızları say.*Her yıldıza bir kez dokun.*Kaç yıldız var\?/s)
  assert.doesNotMatch(dialog(), /■|▲|Kareleri say|Kaydı başlat/)
  const player = tab.find('audio')
  assert.ok(player)
  await tab.click('Soru 2')
  assert.match(dialog(), /Kareleri say.*Alt sırada kaldığın sayıdan devam et.*İki sırada toplam kaç kare var\?/s)
  assert.equal(dialog().match(/■/gu).length, 6)
  assert.doesNotMatch(dialog(), /★|▲/)
  assert.equal(tab.hasButton('kare'), false)
  await tab.click('Sonraki soru')
  assert.match(dialog(), /Üçgenleri say.*Kaç üçgen var\?/s)
  assert.doesNotMatch(dialog(), /★|■/)
  assert.equal(tab.find('audio'), player)
  assert.equal(media.mock.callCount(), 1)
})

test('Seçenekler doğru adımda açılır, zamanı dolmuş veya gönderilmemiş cevap için medya istenmez', async t => {
  const { tab, media, dialog } = await openReview(t, [
    { kind: 'audio', state: 'expired', instruction: 'Öyküyü sesli oku. Hangi sözü seçtin? Nedenini anlat.\n\nBirlikte evi boyadık.\n\n“İlk söz.”\n“Diğer söz.”' },
    { kind: 'photo', state: 'waiting', instruction: 'Bir ağaç çiz. Fotoğrafını çek.' },
  ])
  assert.match(dialog(), /Birlikte evi boyadık/)
  assert.doesNotMatch(dialog(), /İlk söz|Diğer söz|ağaç çiz/)
  await tab.click('Sonraki soru')
  assert.match(dialog(), /Cevabını sesli söyle.*İlk söz.*Diğer söz/s)
  assert.match(dialog(), /erişilemiyor|süresi doldu/)
  await tab.click('Sonraki soru')
  assert.match(dialog(), /ağaç çiz/)
  assert.match(dialog(), /teslim yok|gönderilmedi|göndermedi|cevap yok/i)
  assert.equal(media.mock.callCount(), 0)
})

test('Bir görev henüz teslim edilmemişse ilk soruyu atlamaz, değişen cevabı kendiliğinden açmaz', async t => {
  const { tab, tasks, media, dialog } = await openReview(t, [
    { kind: 'photo', state: 'waiting', instruction: 'Bir daire çiz. Fotoğrafını çek.' },
    { kind: 'audio', instruction: 'Cümleyi sesli oku.\n\nRüzgâr esiyor.' },
  ])
  assert.match(dialog(), /Bir daire çiz/)
  assert.equal(media.mock.callCount(), 0)
  tasks[0].recipients[0] = structuredClone(tasks[1].recipients[0])
  await tab.click('Yenile')
  assert.match(dialog(), /Teslimi aç/)
  assert.equal(media.mock.callCount(), 0)
  await tab.click('Teslimi aç')
  assert.deepEqual(media.mock.calls.map(c => c.arguments), [['work0', 'p']])
  await tab.click('Sonraki soru')
  assert.match(dialog(), /Rüzgâr esiyor/)
  assert.ok(tab.find('audio'))
  assert.equal(tab.find('dialog').querySelector('img'), undefined)
})

const distinctClips = [reviewAudio, 'data:audio/ogg;base64,Yg==', 'data:audio/mp4;base64,Yw==']
const clipWork = { kind: 'audio', instruction: 'Şekilleri tek tek say. Sonunda kaç tane bulduğunu söyle.\n\n★ ★\n\n■ ■ ■\n\n▲ ▲ ▲' }

test('Çoklu teslimde her soru aynı sıradaki klibi oynatır, önceki klip durdurulur', async t => {
  const { tab, media, dialog } = await openReview(t, [clipWork], async () => distinctClips)
  const first = tab.find('audio')
  assert.equal(first.getAttribute('src'), distinctClips[0])
  assert.match(dialog(), /Yıldızları say/)
  assert.doesNotMatch(dialog(), /tek kayıt/)
  await tab.click('Sonraki soru')
  assert.ok(first.pauseCount >= 1)
  const second = tab.find('audio')
  assert.notEqual(second, first)
  assert.equal(second.getAttribute('src'), distinctClips[1])
  assert.match(dialog(), /Kareleri say/)
  await tab.click('Soru 3')
  assert.ok(second.pauseCount >= 1)
  const third = tab.find('audio')
  assert.equal(third.getAttribute('src'), distinctClips[2])
  await tab.click('Önceki soru')
  assert.ok(third.pauseCount >= 1)
  assert.equal(tab.find('audio').getAttribute('src'), distinctClips[1])
  assert.equal(media.mock.callCount(), 1)
  const final = tab.find('audio')
  await tab.click('Kapat')
  assert.ok(final.pauseCount >= 1)
})

test('Klip adedi eksik veya bir klip bozuksa başka soruya ait medya açılmaz; yeniden denenebilir', async t => {
  let response = distinctClips.slice(1)
  const { tab, dialog, media } = await openReview(t, [clipWork], async () => response)
  assert.equal(tab.find('audio'), undefined)
  assert.match(dialog(), /Cevap dosyası açılamadı/)
  await tab.click('Soru 3')
  assert.equal(tab.find('audio'), undefined)
  response = [distinctClips[0], reviewPhoto, distinctClips[2]]
  await tab.click('Tekrar dene')
  assert.equal(tab.find('audio'), undefined)
  assert.match(dialog(), /Cevap dosyası açılamadı/)
  response = distinctClips
  await tab.click('Tekrar dene')
  assert.equal(tab.find('audio').getAttribute('src'), distinctClips[2])
  assert.equal(media.mock.callCount(), 3)
})


test('Okuma ve soru ayrı kliplenir, teslim değişince önceki ses durur ve yeniden istek yapılmaz', async t => {
  const { tab, media, tasks, dialog } = await openReview(t, [{
    kind: 'audio', instruction: 'İki cümleyi sesli oku. Sonra “Kuş nereye kondu?” sorusunu cevapla.\n\nKuş uçtu. Dala kondu.',
  }], async () => distinctClips.slice(0, 2))
  assert.match(dialog(), /Kuş uçtu/)
  assert.equal(tab.find('audio').getAttribute('src'), distinctClips[0])
  await tab.click('Sonraki soru')
  assert.match(dialog(), /Kuş nereye kondu/)
  const player = tab.find('audio')
  assert.equal(player.getAttribute('src'), distinctClips[1])
  tasks[0].recipients[0].expires_at = new Date(Date.now() - 1000).toISOString()
  await tab.click('Yenile')
  assert.ok(player.pauseCount >= 1)
  assert.equal(tab.find('audio'), undefined)
  assert.match(dialog(), /süresi doldu/)
  assert.equal(media.mock.callCount(), 1)
})

// Ortak cihazda oturumu sona eren öğrencinin tahtası veya profili açık kalmamalı.
const socialHome = { ...home, classmates: [{ id: 'b', display_name: 'Deniz', equipped: {}, animal: 'none' }] }
const playing = { stars: 6, seen: { b: 'recent' }, game: {
  id: 'oyun', stake: 2, host: 'a', guest: 'b', turn: 'a', status: 'playing', version: 1,
  board: [4,4,4,4,4,4,0,4,4,4,4,4,4,0], expires_at: new Date(Date.now()+600000).toISOString(),
} }
async function socialTab(t, social) {
  studentFixtures(t, social)
  t.mock.method(api, 'home', async () => socialHome)
  t.mock.method(api, 'studentLogout', async () => {})
  const browser = tabs(t)
  const tab = await browser.open(StudentApp)
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 12)) })
  return { browser, tab }
}
for (const action of ['touch','state','move']) test('Oturum reddedildiğinde öğrenci bilgilerini kaldır • '+action, async t => {
  let deny = action === 'touch'
  const { tab } = await socialTab(t, async (_, r) => {
    if (deny && r.action === action) throw new Error('OTURUM_YOK')
    return playing
  })
  if (action !== 'touch') {
    assert.match(tab.text(), /Az önce/)
    await tab.click('Tahtayı aç')
    assert.match(tab.text(), /Sıra sende!/)
    deny = true
    if (action === 'move') await tab.click('1. kuyun, 4 taş')
    else await act(async () => { window.dispatchEvent(new Event('focus')) })
  }
  assert.equal(storage.getItem(TOKEN), null)
  assert.equal(tab.find('dialog'), undefined)
  assert.doesNotMatch(tab.text(), /Deniz|Sıra sende|Az önce/)
  assert.match(tab.text(), /Adını seç/)
})

test('Bağlantı hatası oturumu bozmaz, geç kalan eski etkinlik yanıtı yeni hesaba dokunmaz', async t => {
  let fail, offline = false
  const { tab, browser } = await socialTab(t, async (_, r) => {
    if (r.action === 'touch') return new Promise((_, reject) => { fail = reject })
    if (offline) throw new Error('Ağ hatası')
    return playing
  })
  offline = true
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  assert.equal(storage.getItem(TOKEN), 'ilk')
  assert.match(tab.text(), /Bağlantı kesildi/)
  storage.setItem(TOKEN, 'yeni')
  await browser.changed(TOKEN, 'ilk', 'yeni')
  await act(async () => fail(new Error('OTURUM_YOK')))
  assert.equal(storage.getItem(TOKEN), 'yeni')
  assert.doesNotMatch(tab.text(), /Deniz|Az önce/)
})

test('Mangala tek kişilik maçta dağıtımı bitirir, ek hamle verir, bilgisayarı bekler ve yeniden başlar', async t => {
  const { Mangala } = await vite.ssrLoadModule('/src/student/Mangala.tsx')
  const tab = await tabs(t).open(() => h(Mangala, { onClose() {} }))
  const dialog = tab.find('dialog')
  const pending = new Set()
  t.mock.method(window, 'setTimeout', callback => { pending.add(callback); return callback })
  t.mock.method(window, 'clearTimeout', callback => pending.delete(callback))
  Element.prototype.animate = () => ({ cancel() {} })
  t.after(() => { delete Element.prototype.animate })
  t.mock.method(Math, 'random', () => 0)
  const advance = async () => {
    assert.equal(pending.size, 1)
    const [next] = pending
    pending.delete(next)
    await act(async () => next())
  }
  const finishMoves = async () => {
    for (let i = 0; pending.size && i < 500; i++) await advance()
    assert.equal(pending.size, 0)
  }
  assert.doesNotMatch(dialog.textContent, /antrenman|görev|ısınma|puan|yıldız|nasıl oynanır/i)
  for (let i = 1; i <= 6; i++) assert.equal(tab.disabled(i + '. kuyun, 4 taş'), false)
  await tab.click('4. kuyun, 4 taş')
  assert.ok(tab.disabled('1. kuyun, 4 taş'))
  assert.ok(tab.hasButton('4. kuyun, 1 taş'))
  await advance()
  assert.ok(tab.hasButton('5. kuyun, 5 taş'))
  assert.ok(tab.hasButton('6. kuyun, 4 taş'))
  await finishMoves()
  assert.match(dialog.textContent, /Sıra sende!/)
  assert.ok(tab.hasButton('6. kuyun, 5 taş'))
  await tab.click('1. kuyun, 4 taş')
  await tab.click('Baştan oyna')
  assert.equal(pending.size, 0)
  assert.ok(tab.hasButton('4. kuyun, 4 taş'))

  // İki taraf da ilk dolu kuyuyu seçer. Beklerken başka hamle girilemez.
  for (let n = 0; n < 200 && !tab.hasButton('Tekrar oyna'); n++) {
    const pit = Array.from({ length: 6 }, (_, i) => i + 1).flatMap(index =>
      Array.from({ length: 48 }, (_, i) => index + '. kuyun, ' + (i + 1) + ' taş'))
      .find(label => tab.hasButton(label) && !tab.disabled(label))
    assert.ok(pit)
    await tab.click(pit)
    await finishMoves()
  }
  assert.match(dialog.textContent, /Kazandın!|Bilgisayar kazandı|Berabere!/)
  await tab.click('Tekrar oyna')
  for (let i = 1; i <= 6; i++) assert.equal(tab.disabled(i + '. kuyun, 4 taş'), false)
})

for (const pit of [3, 4]) test('Mangala eş sonuçlu son hamlede seçilen kuyunun taşlarını alır • ' + pit, async t => {
  let game = { ...playing.game, version: 47, board: [0,0,0,3,1,0,14,1,0,0,0,0,0,29] }
  const { tab } = await socialTab(t, async (_, req) => {
    if (req.action === 'move') {
      assert.equal(req.pit, pit)
      game = { ...game, version: 48, board: [0,0,0,0,0,0,16,0,0,0,0,0,0,32],
        status: 'finished', reason: 'complete', winner: 'b' }
    }
    return { ...playing, game }
  })
  Element.prototype.animate = () => ({ cancel() {} })
  t.after(() => { delete Element.prototype.animate })
  await tab.click('Tahtayı aç')
  await tab.click(pit === 3 ? '4. kuyun, 3 taş' : '5. kuyun, 1 taş')
  assert.ok(tab.hasButton(pit === 3 ? '4. kuyun, 1 taş' : '4. kuyun, 3 taş'))
  assert.doesNotMatch(tab.find('dialog').textContent, /Kaybettin/)
  await tab.click('Pencereyi kapat, oyun devam etsin')
  await tab.click('Sonucu gör')
  assert.match(tab.find('dialog').textContent, /Kaybettin/)
})

test('Mangala davetinde yıldız değişimi kabulden önce görünür, ikinci oyuncunun hamlesi kapatıp dönünce korunur', async t => {
  const game = { ...playing.game, status: 'pending', host: 'b', guest: 'a', version: 0 }
  const calls = []
  const { tab } = await socialTab(t, async (_, req) => {
    if (req.action === 'accept') {
      calls.push(req)
      Object.assign(game, { status: 'playing', version: 1 })
    } else if (req.action === 'move') {
      calls.push(req)
      Object.assign(game, { turn: 'b', version: 2, board: [4,4,4,4,4,4,0,1,5,5,5,4,4,0] })
    }
    return structuredClone({ ...playing, game })
  })
  assert.match(tab.text(), /İkiniz de 2 yıldız ayırırsınız.*Kazanan kendi yıldızlarını geri alır, kaybedenden 2 yıldız kazanır.*Pes eden kaybeder.*24 saat hamle yapılmazsa yıldızlar geri döner/s)
  assert.match(tab.text(), /24 saat hamle yapılmazsa/)
  assert.equal(tab.disabled('Kabul et'), false)
  await tab.click('Kabul et')
  await tab.click('1. kuyun, 4 taş')
  assert.deepEqual(calls, [{ action: 'accept', game: 'oyun' }, { action: 'move', game: 'oyun', pit: 7, version: 1 }])
  assert.match(tab.text(), /Deniz oynuyor/)
  await tab.click('Pencereyi kapat, oyun devam etsin')
  assert.equal(tab.find('dialog'), undefined)
  await tab.click('Tahtayı aç')
  assert.ok(tab.hasButton('1. kuyun, 1 taş'))
  assert.equal(calls.length, 2)
})

for (const status of ['pending', 'playing']) test('Görünür durum kapanınca sessizce kaybolmaz • ' + status, async t => {
  let closed = false
  const { tab } = await socialTab(t, async () => ({ ...playing, expired_game: closed && status === 'playing' ? playing.game.id : null, game: closed ? null : { ...playing.game, status } }))
  if (status === 'playing') await tab.click('Tahtayı aç')
  closed = true
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  assert.match(tab.text(), status === 'pending' ? /Davet kapandı.*Yıldız harcamadın/ : /Oyun kapandı.*24 saat.*2 yıldızı geri aldın/)
  assert.equal(tab.find('dialog'), undefined)
  await tab.click('Tamam')
  assert.doesNotMatch(tab.text(), /kapandı/)
})

test('Eski sonucu incelerken gelen davet reddedilince önceki tahta yeniden açılmaz', async t => {
  const old = { ...playing.game, status: 'finished', winner: 'b', reason: 'complete' }
  let game = old
  const { tab } = await socialTab(t, async (_, r) => {
    if (r.action === 'decline') game = old
    return { ...playing, game }
  })
  await tab.click('Sonucu gör')
  assert.ok(tab.find('dialog'))
  game = { ...old, id: 'yeni', host: 'b', guest: 'a', status: 'pending', winner: null, reason: null }
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  assert.equal(tab.find('dialog'), undefined)
  await tab.click('Reddet')
  assert.match(tab.text(), /Davet kapandı/)
  assert.equal(tab.find('dialog'), undefined)
  await tab.click('Tamam')
  assert.doesNotMatch(tab.text(), /Deniz kazandı|Davet kapandı/)
  assert.equal(tab.find('dialog'), undefined)
})

test('Aynı oyun bitince açık tahtada sonuç görünür', async t => {
  let ended = false
  const { tab } = await socialTab(t, async () => ended
    ? { ...playing, game: { ...playing.game, status: 'finished', reason: 'resign', winner: 'a', version: 2 } } : playing)
  await tab.click('Tahtayı aç')
  ended = true
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  assert.match(tab.find('dialog').textContent, /Kazandın!/)
  assert.doesNotMatch(tab.text(), /Oyun kapandı/)
})

for (const seen of [{}, { b: 'recent' }]) test('yeni arkadaşın profilinde kuralları görüp davet gönderme • ' + (seen.b || 'ilk girişten önce'), async t => {
  let joined = false, invited
  studentFixtures(t, async (_, req) => {
    if (req.action === 'invite') invited = req.target
    return { stars: 2, seen: joined ? seen : {},
      game: invited ? { ...playing.game, status: 'pending' } : null }
  })
  t.mock.method(api, 'home', async () => joined ? socialHome : home)
  const tab = await tabs(t).open(StudentApp)
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 15)) })
  assert.ok(!tab.hasButton('Arkadaş seç'))
  joined = true
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  await tab.click('Arkadaş listesini yenile')
  await tab.click('Deniz profilini aç')
  assert.match(tab.find('dialog').textContent, /İkiniz de 2 yıldız ayırırsınız.*Kazanan kendi yıldızlarını geri alır, kaybedenden 2 yıldız kazanır.*Pes eden kaybeder.*24 saat hamle yapılmazsa yıldızlar geri döner/s)
  const oldFrame = globalThis.requestAnimationFrame
  globalThis.requestAnimationFrame = () => 1
  t.after(() => { if (oldFrame) globalThis.requestAnimationFrame = oldFrame; else delete globalThis.requestAnimationFrame })
  await tab.click('Mangala daveti gönder')
  assert.equal(invited, 'b')
  assert.match(tab.text(), /Davetin gönderildi/)
})

test('davete dön kısayolu iptal düğmesine değil bildirim bölgesine odaklanır', async t => {
  const { tab } = await socialTab(t, async () => ({ ...playing,
    game: { ...playing.game, status: 'pending' } }))
  const notice = tab.find('section')
  assert.equal(notice.getAttribute('id'), 'mangala-notice')
  assert.equal(notice.getAttribute('tabindex'), '-1')
  document.getElementById = id => id === 'mangala-notice' ? notice : null
  notice.scrollIntoView = () => {}
  const focused = t.mock.method(notice, 'focus')
  await tab.click('Davete veya oyuna dön')
  assert.equal(focused.mock.callCount(), 1)
  assert.ok(tab.hasButton('Daveti geri çek'))
})

for (const [winner, stake, message] of [
  ['a', 2, /Kazandın! \+2 yıldız/],
  ['b', 2, /Kaybettin. −2 yıldız/],
  [null, 2, /Berabere!.*2 yıldızın geri döndü/s],
  ['a', 0, /Kazandın!.*Bu maçta yıldızların değişmedi/s],
]) test('Mangala sonucu ve açık tahta aynı bilgiyi gösterir • ' + message, async t => {
  const { tab } = await socialTab(t, async () => ({ ...playing,
    game: { ...playing.game, status: 'finished', reason: 'complete', stake, winner } }))
  assert.match(tab.text(), message)
  assert.doesNotMatch(tab.text(), /Mangala Ligi|Haftalık sıralama|haftanın 2 yıldızı|ilk galibiyet/)
  await tab.click('Sonucu gör')
  assert.match(tab.find('dialog').textContent, message)
  assert.doesNotMatch(tab.find('dialog').textContent, /sıralama|hafta|ödev/i)
})

test('1 yıldızla bilgisayarla oyun açık, davet ve kabul kapalı, ret açık', async t => {
  let game = null
  const { tab } = await socialTab(t, async () => ({ ...playing, game, stars: 1 }))
  assert.ok(tab.disabled('Arkadaş seç'))
  assert.ok(!tab.disabled('Bilgisayarla oyna'))
  await tab.click('Deniz profilini aç')
  assert.ok(tab.disabled('Mangala daveti gönder'))
  await tab.click('Kapat')
  game = { ...playing.game, status: 'pending', host: 'b', guest: 'a' }
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  assert.ok(tab.disabled('Kabul et'))
  assert.ok(!tab.disabled('Reddet'))
  assert.match(tab.text(), /en az 2 yıldızın olmalı/)
})

test('eski davet kabul edilemez, reddedilebilir', async t => {
  const { tab } = await socialTab(t, async () => ({ ...playing, game: {
    ...playing.game, status: 'pending', host: 'b', guest: 'a', stake: 0,
  } }))
  assert.ok(tab.disabled('Kabul et'))
  assert.ok(!tab.disabled('Reddet'))
  assert.match(tab.text(), /eski davet kabul edilemez/)
})

test('oyundan vazgeçme kaybı açıklayan ikinci onayı bekler, geri dönülebilir', async t => {
  let count = 0
  const { tab } = await socialTab(t, async (_, req) => {
    if (req.action === 'resign') count++
    return playing
  })
  await tab.click('Tahtayı aç')
  await tab.click('Oyundan vazgeç')
  assert.match(tab.find('dialog').textContent, /2 yıldız kaybedersin/)
  assert.ok(tab.description('Evet, vazgeç'))
  assert.equal(tab.description('Oynamaya devam et'), tab.description('Evet, vazgeç'))
  assert.ok(tab.disabled('1. kuyun, 4 taş'))
  await tab.click('Oynamaya devam et')
  assert.equal(count, 0)
  await tab.click('Oyundan vazgeç')
  await tab.click('Evet, vazgeç')
  assert.equal(count, 1)
})

test('süresi dolmuş maça ertesi gün girişte iade görünür, Tamam sonrası geri gelmez', async t => {
  let expired = 'dünkü-maç'
  const { tab, browser } = await socialTab(t, async () => ({ seen: {}, stars: 5, game: null, expired_game: expired }))
  assert.match(tab.text(), /24 saat hamle yapılmadı. Ayırdığın 2 yıldızı geri aldın/)
  await tab.click('Tamam')
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  assert.doesNotMatch(tab.text(), /yıldızı geri aldın/)
  const next = await browser.open(StudentApp)
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 15)) })
  assert.doesNotMatch(next.text(), /yıldızı geri aldın/)
  expired = 'başka-maç'
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  assert.match(next.text(), /yıldızı geri aldın/)
})

test('başka sekmedeki yeni maçın iadesi eski sonucu kaldırır, yeni davet önceliklidir', async t => {
  const game = { ...playing.game, status: 'finished', reason: 'complete', winner: 'a' }
  let data = { ...playing, game }
  const { tab, browser } = await socialTab(t, async () => data)
  assert.match(tab.text(), /Kazandın!/)
  const update = async next => {
    data = next
    await act(async () => { window.dispatchEvent(new Event('focus')) })
  }
  await update({ stars: 5, seen: {}, game: null, expired_game: 'diger-oturum' })
  assert.match(tab.text(), /2 yıldızı geri aldın/)
  assert.doesNotMatch(tab.text(), /Kazandın!/)
  await browser.changed('odevrotasi_mangala_iade_a', null, 'diger-oturum')
  assert.doesNotMatch(tab.text(), /2 yıldızı geri aldın/)
  await update({ ...data, game: { ...playing.game, id: 'sonraki', status: 'pending' } })
  assert.match(tab.text(), /Davetin gönderildi/)
  assert.doesNotMatch(tab.text(), /2 yıldızı geri aldın/)
})

test('Reddet bildirime, Tamam kalıcı Mangala kartına odaklanır', async t => {
  let game = { ...playing.game, host: 'b', guest: 'a', status: 'pending' }
  const { tab } = await socialTab(t, async (_, req) => {
    if (req.action === 'decline') game = null
    return { ...playing, game }
  })
  const targets = []
  document.getElementById = id => ({ scrollIntoView() {}, focus() { targets.push(id) } })
  await tab.click('Reddet')
  assert.match(tab.text(), /Davet kapandı/)
  assert.deepEqual(targets, ['mangala-notice'])
  await tab.click('Tamam')
  assert.deepEqual(targets, ['mangala-notice', 'mangala-lobby'])
})

test('Vazgeçme onayında Escape geri döner, sonuçta Kapat odaklanır ve tek Escape yeter', async t => {
  let resigned = false
  const { tab } = await socialTab(t, async (_, req) => {
    if (req.action === 'resign') resigned = true
    return resigned ? { ...playing, game: { ...playing.game, status: 'finished', winner: 'b', reason: 'resign' } } : playing
  })
  const focus = t.mock.method(Element.prototype, 'focus')
  await tab.click('Tahtayı aç')
  const dialog = tab.find('dialog')
  const cancel = async () => {
    const event = new Event('cancel', { cancelable: true })
    await act(async () => { dialog.dispatchEvent(event) })
    return event.defaultPrevented
  }
  await tab.click('Oyundan vazgeç')
  assert.equal(await cancel(), true)
  assert.equal(focus.mock.calls.at(-1).this, button(dialog, 'Oyundan vazgeç'))
  assert.ok(!resigned)
  await tab.click('Oyundan vazgeç')
  await tab.click('Evet, vazgeç')
  assert.match(dialog.textContent, /Kaybettin\. −2 yıldız\.Oyundan vazgeçtin/)
  assert.equal(focus.mock.calls.at(-1).this, button(dialog, 'Kapat'))
  assert.equal(await cancel(), false)
})

test('Eski iadenin tekrar gelmesi yeni davetin ret bildirimini veya odağını gizlemez', async t => {
  let game = null
  const { tab } = await socialTab(t, async (_, req) => {
    if (req.action === 'decline') game = null
    return { ...playing, game, expired_game: req.action === 'state' ? 'dünkü-maç' : null }
  })
  await tab.click('Tamam')
  game = { ...playing.game, host: 'b', guest: 'a', status: 'pending' }
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  const targets = []
  document.getElementById = id => ({ scrollIntoView() {}, focus() { targets.push(id) } })
  await tab.click('Reddet')
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  assert.match(tab.text(), /Davet kapandı/)
  assert.deepEqual(targets, ['mangala-notice'])
  await tab.click('Tamam')
  assert.deepEqual(targets, ['mangala-notice', 'mangala-lobby'])
  assert.doesNotMatch(tab.text(), /kapandı|yıldızı geri aldın/)
})

test('Son hamle süreyi aşınca o maçın iadesi doğrudan görünür ve Tamam ile kapanır', async t => {
  let closed = false
  const { tab } = await socialTab(t, async (_, req) => {
    if (req.action === 'move') {
      closed = true
      throw new Error('OYUN_YOK')
    }
    return closed ? { ...playing, stars: 8, game: null, expired_game: playing.game.id } : playing
  })
  await tab.click('Tahtayı aç')
  await tab.click('1. kuyun, 4 taş')
  assert.equal(tab.find('dialog'), undefined)
  assert.match(tab.text(), /Ayırdığın 2 yıldızı geri aldın/)
  assert.doesNotMatch(tab.text(), /artık açık değil/)
  await tab.click('Tamam')
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  assert.doesNotMatch(tab.text(), /yıldızı geri aldın|artık açık değil/)
})

for (const success of [true, false]) test('Vazgeçme yanıtı beklenirken Escape canlı kapatma düğmesine döner • ' + (success ? 'başarı' : 'ağ hatası'), async t => {
  let complete, ended = false
  const { tab } = await socialTab(t, async (_, req) => {
    if (req.action === 'resign') {
      await new Promise(resolve => { complete = resolve })
      if (!success) throw new Error('AĞ')
      ended = true
    }
    return ended ? { ...playing, game: { ...playing.game, status: 'finished', winner: 'b', reason: 'resign' } } : playing
  })
  const focus = t.mock.method(Element.prototype, 'focus')
  await tab.click('Tahtayı aç')
  const dialog = tab.find('dialog')
  await tab.click('Oyundan vazgeç')
  await tab.click('Evet, vazgeç')
  const event = new Event('cancel', { cancelable: true })
  await act(async () => { dialog.dispatchEvent(event) })
  assert.ok(event.defaultPrevented)
  const close = button(dialog, 'Pencereyi kapat, oyun devam etsin')
  assert.equal(focus.mock.calls.at(-1).this, close)
  assert.equal(close.getAttribute('disabled'), null)
  await act(async () => { complete() })
  assert.equal(focus.mock.calls.at(-1).this, success ? button(dialog, 'Kapat') : close)
  assert.match(dialog.textContent, success ? /Kaybettin/ : /Sonucu kontrol edemedik/)
})

for (const inside of [true, false]) test('Uzak davet ve iade kapanışları yalnız kaldırılan odağı taşır • ' + (inside ? 'içeride' : 'dışarıda'), async t => {
  let data = { ...playing, game: { ...playing.game, host: 'b', guest: 'a', status: 'pending' } }
  const { tab, browser } = await socialTab(t, async () => data)
  const targets = []
  document.getElementById = id => ({ scrollIntoView() {}, focus() { targets.push(id) } })
  const choose = text => {
    const candidate = button(document, text)
    assert.ok(candidate)
    document.activeElement = inside ? candidate : document.createElement('button')
  }
  choose('Kabul et')
  data = { ...playing, game: null }
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  assert.match(tab.text(), /Davet kapandı/)
  assert.deepEqual(targets, inside ? ['mangala-notice'] : [])
  await tab.click('Tamam')
  targets.length = 0
  data = { ...playing, game: null, expired_game: 'biten-maç' }
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  assert.match(tab.text(), /yıldızı geri aldın/)
  choose('Tamam')
  await browser.changed('odevrotasi_mangala_iade_a', null, 'biten-maç')
  assert.doesNotMatch(tab.text(), /yıldızı geri aldın/)
  assert.deepEqual(targets, inside ? ['mangala-lobby'] : [])
})

for (const moved of [true, false]) test('Gecikmeli ret odağı yalnız kaybolursa geri alır • ' + (moved ? 'dükkân' : 'davet'), async t => {
  let finish, game = { ...playing.game, host: 'b', guest: 'a', status: 'pending' }
  const { tab } = await socialTab(t, async (_, req) => {
    if (req.action === 'decline') {
      await new Promise(resolve => { finish = resolve })
      game = null
    }
    return { ...playing, game }
  })
  const targets = []
  document.getElementById = id => ({ scrollIntoView() {}, focus() { targets.push(id) } })
  document.activeElement = button(document, 'Reddet')
  await tab.click('Reddet')
  if (moved) document.activeElement = button(document, 'Dükkân')
  assert.ok(document.contains(document.activeElement))
  await act(async () => { finish() })
  assert.match(tab.text(), /Davet kapandı/)
  assert.deepEqual(targets, moved ? [] : ['mangala-notice'])
})

test('Karşılıklı iptalde gecikmeli durum yanıtı odaklanmış bildirimi sökmez', async t => {
  let rejected = false, finish
  const { tab } = await socialTab(t, async (_, req) => {
    if (req.action === 'decline') {
      rejected = true
      throw new Error('OYUN_YOK')
    }
    if (rejected) {
      if (!finish) await new Promise(resolve => { finish = resolve })
      return { ...playing, game: null }
    }
    return { ...playing, game: { ...playing.game, host: 'b', guest: 'a', status: 'pending' } }
  })
  const notice = tab.find('section')
  assert.equal(notice.getAttribute('id'), 'mangala-notice')
  const targets = []
  notice.scrollIntoView = () => {}
  notice.focus = () => { document.activeElement = notice; targets.push('mangala-notice') }
  const lobby = document.appendChild(document.createElement('section'))
  lobby.scrollIntoView = () => {}
  lobby.focus = () => { document.activeElement = lobby; targets.push('mangala-lobby') }
  document.getElementById = id => id === 'mangala-notice' ? notice : id === 'mangala-lobby' ? lobby : null
  await tab.click('Reddet')
  assert.equal(document.activeElement, notice)
  await act(async () => { finish() })
  assert.match(tab.text(), /artık açık değil/)
  assert.equal(tab.find('section'), notice)
  assert.ok(document.contains(document.activeElement))
  await tab.click('Kapat')
  assert.deepEqual(targets, ['mangala-notice', 'mangala-lobby'])
  assert.doesNotMatch(tab.text(), /artık açık değil/)
})

for (const inside of [true, false]) test('Yeni davet eski hata düğmesinin odağını güvenle devralır • ' + (inside ? 'içeride' : 'dışarıda'), async t => {
  const pending = { ...playing.game, host: 'b', guest: 'a', status: 'pending' }
  let game = pending
  const { tab } = await socialTab(t, async (_, req) => {
    if (req.action === 'decline') {
      game = null
      throw new Error('OYUN_YOK')
    }
    return { ...playing, game }
  })
  await tab.click('Reddet')
  assert.match(tab.text(), /artık açık değil/)
  const targets = []
  document.getElementById = id => ({ scrollIntoView() {}, focus() { targets.push(id) } })
  document.activeElement = button(document, inside ? 'Kapat' : 'Dükkân')
  assert.ok(document.contains(document.activeElement))
  game = { ...pending, id: 'yeni' }
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  assert.equal(document.contains(document.activeElement), !inside)
  assert.ok(tab.hasButton('Kabul et'))
  assert.doesNotMatch(tab.text(), /artık açık değil/)
  assert.deepEqual(targets, inside ? ['mangala-notice'] : [])
})

// Gerçek kulüp bileşeni, iki menü ve kullanıcıya ait olmayan sentetik hamleler.
// Askıya alınmış kilit ile depolama olayı arasındaki sırayı kendimiz kuruyoruz.
async function chessTabs(t) {
  const { default: Club } = await vite.ssrLoadModule('/src/chess/ChessClub.tsx')
  const browser = tabs(t)
  const key = 'rota:chess:v1:a'
  store.clear()
  const round = crypto.randomUUID()
  const put = (...moves) => storage.setItem(key, JSON.stringify({
    match: { round, mode: 'pair', side: 'w', level: 'easy', moves }, sound: true, badges: [],
  }))
  const open = () => browser.open(() => h(Club, { me: home.me, onClose() {} }))
  window.localStorage = storage
  const gate = Promise.withResolvers()
  window.navigator = { locks: { request: (_key, run) => gate.promise.then(run) } }
  return {
    open, put, read: () => JSON.parse(storage.getItem(key)), release: () => act(async () => gate.resolve()),
    putRaw: text => storage.setItem(key, text),
    addBadge: () => storage.setItem(key, JSON.stringify({ ...JSON.parse(storage.getItem(key)), badges: ['piyon'] })),
    notify: () => browser.changed(key, null, storage.getItem(key)),
  }
}

for (const side of ['w', 'b']) test('satranç ilk hamleyi çocuğun sırasına göre anlatır • ' + side, async t => {
  const browser = await chessTabs(t)
  const moves = side === 'b' ? ['e2e4'] : []
  browser.put(...moves)
  const book = browser.read()
  browser.putRaw(JSON.stringify({ ...book, match: { ...book.match, mode: 'computer', side } }))
  const tab = await browser.open()
  await tab.click('Devam et')
  assert.match(tab.text(), /Önce bir taşa, sonra işaretli bir kareye dokun/)
  await tab.click(side === 'b' ? 'e7, Siyah piyon' : 'e2, Beyaz piyon')
  assert.doesNotMatch(tab.text(), /Önce bir taşa/)
  await browser.release()
})

test('satranç menüsü öbür sekmede ilk hamle bekleyen maçı, ilk hamleyi ve devam konumunu alır', async t => {
  const browser = await chessTabs(t)
  const menu = await browser.open()
  assert.ok(!menu.hasButton('Devam et'))
  browser.put()
  await browser.notify()
  assert.ok(menu.hasButton('Devam et'))
  assert.match(menu.text(), /İlk hamle/)
  browser.put('e2e4')
  await browser.notify()
  assert.match(menu.text(), /1 hamle/)
  browser.put('e2e4', 'e7e5')
  await menu.click('Devam et')
  assert.ok(menu.hasButton('e5, Siyah piyon, son hamle'))
  browser.put('e2e4', 'e7e5', 'g1f3')
  await browser.notify()
  assert.ok(menu.hasButton('e5, Siyah piyon, son hamle'))
  await menu.click('Kulübe dön')
  assert.match(menu.text(), /3 hamle/)
})

test('kayıt sırasında menüye dönüp sesi değiştirmek reddedilen hamlenin uyarısını silmez', async t => {
  const browser = await chessTabs(t)
  browser.put('e2e4')
  const tab = await browser.open()
  await tab.click('Devam et')
  await tab.click('c7, Siyah piyon')
  await tab.click('c5, boş, gidilebilir')
  assert.ok(tab.hasButton('c5, Siyah piyon, son hamle'))
  await tab.click('Taş sesi')
  await tab.click('Kulübe dön')
  browser.put('e2e4', 'e7e5')
  await browser.notify()
  await browser.release()
  assert.match(tab.text(), /Diğer sekmede maç değişti/)
  assert.equal(browser.read().sound, false)
  assert.deepEqual(browser.read().match.moves, ['e2e4', 'e7e5'])
  await tab.click('Devam et')
  assert.ok(tab.hasButton('e5, Siyah piyon, son hamle'))
})

test('diğer sekmenin yeni konumu eski yeni maç onayıyla silinemez', async t => {
  const browser = await chessTabs(t)
  browser.put('e2e4')
  const tab = await browser.open()
  await tab.click('Yeni maç')
  assert.ok(tab.hasButton('Yeni maça başla'))
  await tab.click('Taş sesi')
  browser.put('e2e4', 'e7e5')
  await browser.notify()
  await browser.release()
  assert.equal(tab.hasButton('Yeni maça başla'), false)
  assert.ok(tab.hasButton('Yeni maç'))
  await tab.click('Yeni maç')
  assert.ok(tab.hasButton('Vazgeç'))
  assert.deepEqual(browser.read().match.moves, ['e2e4', 'e7e5'])
})

test('satrançta ses yazımı engelliyken diğer sekmedeki yeni maça devam edilebilir', async t => {
  const browser = await chessTabs(t)
  const tab = await browser.open()
  window.navigator.locks.request = async () => { throw Error('Geçici engel') }
  await tab.click('Taş sesi')
  assert.match(tab.text(), /kayıt yapılamadı/)
  assert.ok(!tab.hasButton('Devam et'))
  window.navigator.locks.request = async (_key, run) => run()
  browser.put('d2d4')
  await browser.notify()
  assert.ok(tab.hasButton('Devam et'))
  await tab.click('Devam et')
  assert.ok(tab.hasButton('d4, Beyaz piyon, son hamle'))
  await tab.click('d7, Siyah piyon')
  await tab.click('d5, boş, gidilebilir')
  assert.equal(browser.read().sound, false)
  assert.deepEqual(browser.read().match.moves, ['d2d4', 'd7d5'])
  assert.doesNotMatch(tab.text(), /kayıt yapılamadı/)
})

for (const failed of [true, false]) test('satranç menüsü beklerken gelen tek bildirimi kaybetmez • ' + (failed ? 'ret' : 'başarı'), async t => {
  const browser = await chessTabs(t)
  const tab = await browser.open()
  const gate = Promise.withResolvers()
  let committed = false
  window.navigator.locks.request = async (_key, run) => {
    const result = failed ? undefined : run()
    committed = !failed
    await gate.promise
    if (failed) throw Error('Geçici engel')
    return result
  }
  await tab.click('Taş sesi')
  assert.equal(committed, !failed)
  browser.put('d2d4')
  browser.addBadge()
  await browser.notify()
  assert.ok(!tab.hasButton('Devam et'))
  await act(async () => gate.resolve())
  assert.ok(tab.hasButton('Devam et'))
  assert.match(tab.text(), /1\/18/)
  assert.equal(tab.text().includes('kayıt yapılamadı'), failed)
  window.navigator.locks.request = async (_key, run) => run()
  await tab.click('Devam et')
  assert.ok(tab.hasButton('d4, Beyaz piyon, son hamle'))
  await tab.click('d7, Siyah piyon')
  await tab.click('d5, boş, gidilebilir')
  assert.deepEqual(browser.read().badges, ['piyon'])
  assert.equal(browser.read().sound, !failed)
  assert.deepEqual(browser.read().match.moves, ['d2d4', 'd7d5'])
})

async function openMarket(t, { load, homeState = {}, account } = {}) {
  const { Shop } = await vite.ssrLoadModule('/src/student/Shop.tsx')
  const { ITEMS } = await vite.ssrLoadModule('/src/avatar/catalog.ts')
  const { StudentPreviewContext, createPreviewContext, PREVIEW_TOKEN } = await vite.ssrLoadModule('/src/student/previewContext.ts')
  const browser = tabs(t)
  // Her görünür ürün önizlemesi kendi gözlemcisini oluşturur.
  setMaxListeners(200, document)
  let calls = 0
  const accountCalls = []
  const unexpectedAccount = Object.fromEntries(['home', 'buy', 'equip', 'equipTogether'].map(name => [name, async () => {
    accountCalls.push(name)
    throw new Error('Ücretsiz provada hesap çağrısı yapıldı: ' + name)
  }]))
  const context = createPreviewContext({ ...unexpectedAccount, ...account, async shop() {
    return load ? load(ITEMS, ++calls) : ITEMS
  } })
  t.after(() => assert.deepEqual(accountCalls, [], 'Beklenmedik hesap işlemi başlatıldı.'))
  const result = await browser.open(function Market() {
    const [saved, setSaved] = useState({ ...home, owned: [], ...homeState })
    return h(StudentPreviewContext.Provider, { value: context }, h(Shop, {
      home: saved, token: PREVIEW_TOKEN, onBack() {}, onChange: setSaved,
    }))
  })
  return { ...result, accountCalls }
}

function productLabel(item) {
  return item.price === 0 ? 'Tak, ' + item.name : `${item.name}, ${item.price} yıldızla satın al`
}

function hatShelfPreview(thumb) {
  return thumb.childNodes.find(child => /\b(?:av-product|avatar)\b/.test(child.getAttribute?.('class') ?? ''))
}

test('Köşem yalnız Dükkân yolunu gösterir ve şapkalar normal rafta açılır', async t => {
  studentFixtures(t)
  api.home.mock.mockImplementation(async () => ({ ...home, owned: [] }))
  const { ITEMS } = await vite.ssrLoadModule('/src/avatar/catalog.ts')
  const shop = t.mock.method(api, 'shop', async () => ITEMS)
  t.mock.method(Element.prototype, 'focus', function () { document.activeElement = this })
  const browser = tabs(t)
  setMaxListeners(200, document)
  const tab = await browser.open(StudentApp)

  assert.doesNotMatch(tab.text(), /Kıyafet Atölyesi|favorilerini seç/i)
  assert.equal(shop.mock.callCount(), 0)
  await tab.click('Dükkân')

  assert.equal(shop.mock.callCount(), 1)
  assert.doesNotMatch(tab.text(), /Kıyafet Atölyesi|favoriye ekle|sonraki kombin/i)
  assert.ok(tab.hasButton('Aynayı büyüt'))
  const cards = tab.find('article').parentNode.childNodes
  assert.ok(cards.length > 1)
  const thumbs = cards.map(card => card.firstChild)
  assert.ok(thumbs.every(thumb => thumb.getAttribute('class') === 'item-thumb slot-hat'))
  assert.ok(thumbs.every(thumb => hatShelfPreview(thumb)?.querySelector('img')))

  await tab.click('Ana sayfa')
  assert.ok(document.activeElement === button(document, 'Dükkân'))
  assert.doesNotMatch(tab.text(), /Kıyafet Atölyesi/i)
})

test('Sonuçtan Dükkân’a girip eve dönünce odak Dükkân düğmesindedir', async t => {
  studentFixtures(t)
  api.home.mock.mockImplementation(async () => ({
    ...home, owned: [], assignment: { id: 'ornek', title: 'Deneme', questions: [] },
    my_result: { correct: 1, total: 1, stars_earned: 1, items: [] },
  }))
  t.mock.method(api, 'shop', async () => [])
  const browser = tabs(t)
  t.mock.method(Element.prototype, 'focus', function () { document.activeElement = this })
  const tab = await browser.open(StudentApp)
  await tab.click('Cevaplarıma bak')
  await tab.click('Dükkân')
  assert.ok(document.activeElement === button(document, 'Ana sayfa'))
  await tab.click('Ana sayfa')
  assert.ok(document.activeElement === button(document, 'Dükkân'))
})

test('Filtre dışındaki prova kartı kalkınca odak seçili filtreye döner, kalan kartta korunur', async t => {
  const tab = await openMarket(t)
  let active
  document.body = document.createElement('body')
  Object.defineProperty(document, 'activeElement', { get: () => active?.isConnected ? active : document.body })
  t.mock.method(Element.prototype, 'focus', function () { active = this })
  for (const removeCard of [false, true]) {
    await tab.click('Tümü')
    await tab.click('Çiçek taç ürününü aynada dene')
    if (removeCard) await tab.click('Ortak')
    const undo = 'Çiçek taç aynada, geri al'
    const trigger = button(document, undo)
    trigger.focus()
    await tab.click(undo)
    assert.equal(trigger.isConnected, !removeCard)
    assert.ok(document.activeElement === (removeCard ? button(document, 'Ortak') : trigger))
  }
})

test('Dükkân hata ve boş katalog gösterir, geri dönünce geç yanıt rafları açmaz', async t => {
  studentFixtures(t)
  api.home.mock.mockImplementation(async () => ({ ...home, owned: [] }))
  const { ITEMS } = await vite.ssrLoadModule('/src/avatar/catalog.ts')
  const first = Promise.withResolvers()
  const ready = Promise.withResolvers()
  const late = Promise.withResolvers()
  let requests = 0
  t.mock.method(api, 'shop', async () => [first.promise, [], ready.promise, late.promise][requests++])
  const browser = tabs(t)
  setMaxListeners(200, document)
  let active
  document.body = document.createElement('body')
  Object.defineProperty(document, 'activeElement', { get: () => active?.isConnected ? active : document.body })
  t.mock.method(Element.prototype, 'focus', function () { active = this })
  const tab = await browser.open(StudentApp)

  await tab.click('Dükkân')
  assert.match(tab.text(), /Raflar diziliyor/)
  assert.ok(!tab.find('article'))
  await act(async () => first.reject(new Error('Katalog yüklenemedi')))
  assert.match(tab.text(), /Rafları yükleyemedik/)
  await tab.click('Yeniden dene')
  assert.match(tab.text(), /Dükkânda henüz eşya yok/)
  assert.ok(!tab.find('article'))
  button(document, 'Yeniden dene').focus()
  await tab.click('Yeniden dene')
  assert.match(tab.text(), /Raflar diziliyor/)
  assert.equal(button(document, 'Yeniden dene').getAttribute('aria-disabled'), 'true')
  assert.ok(!tab.find('article'))
  await act(async () => ready.resolve(ITEMS))
  assert.ok(hatShelfPreview(tab.find('article').firstChild))
  assert.ok(document.activeElement === button(document, 'Kız'))
  await tab.click('Ana sayfa')

  await tab.click('Dükkân')
  assert.equal(requests, 4)
  assert.match(tab.text(), /Raflar diziliyor/)
  await tab.click('Ana sayfa')
  assert.ok(document.activeElement === button(document, 'Dükkân'))
  await act(async () => late.resolve(ITEMS))
  assert.ok(tab.hasButton('Dükkân'))
  assert.ok(!tab.hasButton('Aynayı büyüt'))
})

test('Tümü normal raflarda 60 şapka, 18 hareketli kıyafet ve 20 fonu erişilebilir kılar', async t => {
  const { ITEMS } = await vite.ssrLoadModule('/src/avatar/catalog.ts')
  const { FABRICS } = await vite.ssrLoadModule('/src/avatar/motion/fabrics.ts')
  const tab = await openMarket(t, { homeState: { me: { ...home.me, stars: 150 } } })
  const buttons = node => node.childNodes.flatMap(child => child.tagName === 'BUTTON' ? [child] : buttons(child))
  await tab.click('Tümü')
  const hats = ITEMS.filter(item => item.slot === 'hat')
  const cards = tab.find('article').parentNode.childNodes
  const hatLabels = cards.flatMap(card => {
    const controls = buttons(card)
    const colors = controls.filter(control => control.parentNode.getAttribute('aria-label') === 'Renk seçenekleri')
    if (colors.length) return colors.map(control => control.getAttribute('aria-label'))
    const name = card.childNodes[1].textContent
    const item = hats.find(hat => hat.name === name)
    assert.ok(item && button(card, productLabel(item)), name)
    return [name + (item.price ? `, ${item.price} yıldız` : ', sende var')]
  })
  assert.equal(hatLabels.length, 60)
  assert.deepEqual(hatLabels.sort(), hats.map(item => item.name + (item.price ? `, ${item.price} yıldız` : ', sende var')).sort())
  const variant = hats.find(item => item.id === 'hat_wizard_navy')
  await tab.click(`${variant.name}, ${variant.price} yıldız`)
  assert.ok(tab.hasButton(productLabel(variant)))
  assert.ok(tab.hasButton(variant.name + ' denemesini geri al'))

  await tab.click('Kıyafet')
  const garments = ITEMS.filter(item => Object.hasOwn(FABRICS, item.id))
  assert.equal(garments.length, 18)
  for (const item of garments) {
    const card = tab.find('article').parentNode.childNodes.find(node => node.childNodes[1].textContent === item.name)
    assert.ok(card, item.name)
    assert.ok(card.textContent.includes(FABRICS[item.id]), item.name)
    if (item.id === 'clothes_tshirt') {
      assert.ok(card.textContent.includes('Takılı'))
    } else {
      assert.ok(button(card, productLabel(item)), item.name)
      assert.ok(button(card, item.name + ' ürününü aynada dene'), item.name)
    }
  }
  await tab.click('Arkadaşım')
  await tab.click('Arka plan')
  const backgrounds = ITEMS.filter(item => item.slot === 'bg')
  assert.equal(tab.find('article').parentNode.childNodes.length, 20)
  for (const item of backgrounds) {
    assert.ok(tab.hasButton(item.name + ' ürününü aynada dene'), item.name)
    assert.ok(tab.hasButton(productLabel(item)), item.name)
  }
})

test('Köşem daralıp genişlerken portreyi sığdırır ve satrancı erişilir tutar', async t => {
  studentFixtures(t)
  const tab = await tabs(t).open(StudentApp)
  for (const [width, expected] of [[375, 260], [280, 202], [319, 202], [320, 260]]) {
    await tab.resize(width)
    assert.equal(tab.portraitWidth('corner-stage'), expected)
    assert.ok(tab.hasButton('Dükkân'))
    assert.ok(tab.hasButton('Satranç oyna'))
  }
})

test('büyük ayna daralıp genişlerken portreyi ve ücretsiz fon denemesini korur', async t => {
  const tab = await openMarket(t)
  await tab.click('Arkadaşım')
  await tab.click('Arka plan')
  await tab.click('Su altı ürününü aynada dene')
  await tab.click('Aynayı büyüt')
  for (const [width, expected] of [[375, 260], [319, 202], [320, 260]]) {
    await tab.resize(width)
    assert.equal(tab.portraitWidth('mirror-dialog'), expected)
    assert.ok(tab.hasButton('Su altı denemesini geri al'))
    assert.ok(tab.hasButton('Balıkları çağır'))
  }
  await tab.click('Kapat')
  await tab.click('Hepsini geri al')
  assert.ok(tab.hasButton('Su altı ürününü aynada dene'))
  assert.ok(!tab.hasButton('Su altı denemesini geri al'))
})

test('uzun alışveriş onayı başlıktan, kısa onay Vazgeç ile açılır ve iptal ücretsizdir', async t => {
  const tab = await openMarket(t, { homeState: { me: { ...home.me, stars: 150 } } })
  await tab.click('Tümü')
  await tab.click('Kurbağa şapkası ürününü aynada dene')
  const dialog = tab.find('dialog')
  assert.equal(dialog.getAttribute('aria-labelledby'), 'purchase-title')
  const focus = t.mock.method(Element.prototype, 'focus')
  for (const [height, target] of [[1120, 'H2'], [510, 'BUTTON'], [840, 'H2']]) {
    Object.assign(dialog, { clientHeight: 510, scrollHeight: height, scrollTop: 120 })
    const before = focus.mock.callCount()
    await tab.click('Kurbağa şapkası, 30 yıldızla satın al')
    assert.ok(dialog.open)
    assert.match(dialog.textContent, /Kurbağa şapkası alınsın mı\?30 yıldız harcarsın\. 120 yıldızın kalır\./)
    assert.match(dialog.textContent, /Alınca “Tak” düğmesi görünür\./)
    const text = dialog.getAttribute('aria-describedby').split(' ')
      .map(id => dialog.childNodes.find(n => n.getAttribute?.('id') === id)?.textContent)
    assert.deepEqual(text, ['30 yıldız harcarsın. 120 yıldızın kalır.', 'Alınca “Tak” düğmesi görünür.'])
    assert.equal(dialog.scrollTop, 0)
    assert.ok(focus.mock.callCount() > before)
    const active = focus.mock.calls.at(-1).this
    assert.equal(active.tagName, target)
    assert.equal(active.textContent, target === 'H2' ? 'Kurbağa şapkası alınsın mı?' : 'Vazgeç')
    await tab.click('Vazgeç')
    assert.equal(dialog.open, false)
    assert.deepEqual(tab.accountCalls, [])
    assert.ok(tab.hasButton('Kurbağa şapkası denemesini geri al'))
  }
})

test('prova listesi uzayınca dükkân bölümünü, yüz seçimini ve hayvan kısayolunu görünür tutar', async t => {
  const tab = await openMarket(t)
  await tab.click('Tümü')
  await tab.click('Kurbağa şapkası ürününü aynada dene')
  await tab.click('Kıyafet')
  await tab.click('Ralli ceketi ürününü aynada dene')
  await tab.click('Arkadaşım')
  await tab.click('Arka plan')
  await tab.click('Su altı ürününü aynada dene')
  await tab.click('Giyin')
  assert.match(tab.text(), /Denediklerin3/)
  window.innerHeight = 568
  const scrolled = []
  const watch = (label, top) => {
    const el = button(document, label)
    assert.ok(el, label)
    el.getBoundingClientRect = () => ({ top, bottom: top + 52 })
    el.scrollIntoView = options => scrolled.push([el.textContent, options.block])
    return el
  }
  watch('Kıyafet', 776)
  await tab.click('Kıyafet')
  watch('Gözlük', 100)
  await tab.click('Gözlük')
  watch('Görünüşüm', 652)
  await tab.click('Görünüşüm')
  watch('Yüz', 776)
  await tab.click('Yüz')
  watch('Yanak', 1165)
  await tab.click('Yanak')
  assert.deepEqual(scrolled.map(x => x[0]), ['Kıyafet', 'Görünüşüm', 'Yüz', 'Yanak'])
  watch('Pozlar', 690)
  await tab.click('Pozlar')
  const friends = watch('Arkadaşım', 690)
  const focused = t.mock.method(friends, 'focus')
  await tab.click('Hayvan seç')
  assert.equal(focused.mock.callCount(), 1)
  assert.equal(friends.getAttribute('aria-pressed'), 'true')
  assert.deepEqual(scrolled.at(-1), ['Arkadaşım', 'center'])
  assert.ok(tab.hasButton('Kurbağa şapkası denemesini geri al'))
})

test('raf seçimi görünen düğmeyi taşımaz, sabit menünün altında kalan yeni ürünleri ortaya çıkarır', async t => {
  const tab = await openMarket(t)
  await tab.click('Tümü')
  await tab.click('Kurbağa şapkası ürününü aynada dene')
  window.innerHeight = 812
  window.scrollY = 293
  const moved = t.mock.method(window, 'scrollTo')
  const positions = {
    hud: { bottom: -205 }, 'shop-editor': { bottom: 604 }, 'shop-controls': { bottom: 0 },
    'shop-products': { top: 616 },
  }
  t.mock.method(Element.prototype, 'getBoundingClientRect', function () {
    const name = this.getAttribute('class')?.split(' ').find(c => c in positions)
    return positions[name] ?? { top: 378, bottom: 432 }
  })
  await tab.click('Görünüşüm')
  await tab.click('Yüz')
  await tab.click('Yanak')
  await tab.click('Giyin')
  assert.equal(moved.mock.callCount(), 0)
  Object.assign(positions, {
    hud: { bottom: 62 }, 'shop-editor': { bottom: 450 }, 'shop-products': { top: -396 },
  })
  window.scrollY = 903
  await tab.click('Kıyafet')
  assert.equal(moved.mock.callCount(), 1)
  assert.deepEqual(moved.mock.calls[0].arguments, [{ top: 51, behavior: 'instant' }])
  assert.ok(tab.hasButton('Kurbağa şapkası denemesini geri al'))

  // Masaüstünde aşağı kaydırılmış Saç rafında, Yüz menüyü normal akışa geçirir.
  window.scrollY = 0
  await tab.click('Görünüşüm')
  window.scrollY = 931
  Object.assign(positions, {
    'shop-editor': { bottom: 0 }, 'shop-controls': { bottom: -678 }, 'shop-products': { top: -671 },
  })
  const face = button(document, 'Yüz')
  face.getBoundingClientRect = () => {
    const top = face.getAttribute('aria-pressed') === 'true' ? 152 - window.scrollY : 141
    return { top, bottom: top + 44 }
  }
  moved.mock.mockImplementation(({ top }) => { window.scrollY = top })
  await tab.click('Yüz')
  assert.equal(window.scrollY, 11)
  assert.equal(face.getBoundingClientRect().top, 141)
})

test('çakışan eşyayı takmaktan vazgeçme formayı, kucak pozunu ve yıldızları korur', async t => {
  const equipped = { pet: 'pet_dog', pose: 'pose_hug', clothes: 'clothes_jersey_icardi' }
  const tab = await openMarket(t, { homeState: {
    me: { ...home.me, equipped, stars: 150 }, owned: [...Object.values(equipped), 'held_kite'],
  } })
  const held = button(document, 'Elimde')
  held.getBoundingClientRect = () => ({ top: 124, bottom: 174 })
  await tab.click('Elimde')
  const before = tab.text()
  await tab.click('Tak, Uçurtma')
  const dialog = button(document, 'Vazgeç').parentNode.parentNode
  assert.equal(dialog.open, true)
  assert.equal(dialog.getAttribute('aria-labelledby'), 'fix-title')
  const desc = dialog.getAttribute('aria-describedby').split(' ').map(id => dialog.childNodes.find(n => n.getAttribute?.('id') === id)?.textContent)
  assert.match(desc[0], /Uçurtma takılırsa .*Kucağımda çıkar\./)
  assert.match(desc[0], /Icardi/i)
  assert.match(desc[1], /sende kalır/)
  await tab.click('Vazgeç')
  assert.equal(dialog.open, false)
  assert.equal(tab.text(), before)
  assert.deepEqual(tab.accountCalls, [])
})

test('iki parçası gizli görünümde Göster düğmesi hangi parçayı getireceğini bildirir', async t => {
  const equipped = { pet: 'pet_dog', pose: 'pose_hug', clothes: 'clothes_jersey_icardi', held: 'held_football' }
  const tab = await openMarket(t, { homeState: { me: { ...home.me, equipped }, owned: Object.values(equipped) } })
  assert.ok(tab.hasButton('Göster, Futbol topu'))
  assert.ok(tab.hasButton('Göster, Kucağımda'))
  await tab.click('Göster, Futbol topu', tab.find('aside'))
  assert.equal(tab.hasButton('Göster, Futbol topu'), false)
  assert.match(tab.text(), /Futbol topu aynada/)
  assert.deepEqual(tab.accountCalls, [])
})

for (const big of [false, true]) for (const name of ['Futbol topu', 'Kucağımda']) {
  test(`${big ? 'büyük' : 'küçük'} aynada ${name} görününce odak korunur, deneme geri alınabilir`, async t => {
    const equipped = { pet: 'pet_dog', pose: 'pose_hug', clothes: 'clothes_jersey_icardi', held: 'held_football' }
    const tab = await openMarket(t, { homeState: { me: { ...home.me, equipped, stars: 150 }, owned: Object.values(equipped) } })
    const aside = tab.find('aside')
    const dialog = button(document, 'Kapat').parentNode.parentNode
    const target = big ? dialog : aside
    // Tarayıcıda odaklı düğme DOM'dan kalkınca activeElement body olur.
    let active
    document.body = document.createElement('body')
    Object.defineProperty(document, 'activeElement', { get: () => active?.isConnected ? active : document.body })
    t.mock.method(Element.prototype, 'focus', function () { active = this })
    if (big) await tab.click('Aynayı büyüt')
    const show = 'Göster, ' + name
    button(target, show).focus()
    await tab.click(show, target)
    const undo = name + ' denemesini geri al'
    assert.ok(document.activeElement === button(target, big ? 'Kapat' : undo))
    const result = name + (name === 'Kucağımda' ? ' pozu' : '') + ' aynada.'
    assert.ok(target.textContent.includes(result))
    if (big) {
      assert.ok(dialog.open)
      const reset = 'Geri al, ' + name
      button(dialog, reset).focus()
      await tab.click(reset, dialog)
      assert.ok(document.activeElement === button(dialog, show))
      assert.ok(!dialog.textContent.includes(result))
      assert.ok(!button(aside, undo))
      assert.ok(button(dialog, 'Göster, Futbol topu'))
      assert.ok(button(dialog, 'Göster, Kucağımda'))
      await tab.click(show, dialog)
      await tab.click('Kapat', dialog)
      assert.ok(!dialog.textContent.includes(result))
    }
    button(aside, undo).focus()
    await tab.click(undo, aside)
    assert.ok(document.activeElement === button(aside, 'Aynayı büyüt'))
    assert.ok(button(aside, show))
    assert.deepEqual(tab.accountCalls, [])
  })
}

test('renkli şapka ücretsiz denenir, seçilen kimlik ve fiyatla alınır ve Tak ile kullanılır', async t => {
  const starting = { ...home, me: { ...home.me, stars: 150 }, owned: [] }
  let saved = starting
  const writes = []
  const tab = await openMarket(t, { homeState: starting, account: {
    async home() { return saved },
    async buy(_token, id, price) {
      writes.push(['buy', id, price])
      saved = { ...saved, owned: [...saved.owned, id], me: { ...saved.me, stars: saved.me.stars - price } }
    },
    async equip(_token, slot, id) {
      writes.push(['equip', slot, id])
      saved = { ...saved, me: { ...saved.me, equipped: { ...saved.me.equipped, [slot]: id } } }
    },
  } })
  await tab.click('Tümü')
  await tab.click('Lacivert yıldızlı sihirbaz şapkası, 40 yıldız')
  assert.ok(tab.hasButton('Lacivert yıldızlı sihirbaz şapkası denemesini geri al'))
  assert.equal(saved.me.stars, 150)
  assert.deepEqual(writes, [])
  await tab.click('Lacivert yıldızlı sihirbaz şapkası, 40 yıldızla satın al')
  await tab.click('Evet, 40 yıldızla al')
  assert.deepEqual(writes, [['buy', 'hat_wizard_navy', 40]])
  assert.equal(saved.me.stars, 110)
  assert.equal(saved.me.equipped.hat, undefined)
  assert.ok(tab.hasButton('Tak, Lacivert yıldızlı sihirbaz şapkası'))
  await tab.click('Tak, Lacivert yıldızlı sihirbaz şapkası')
  assert.deepEqual(writes, [['buy', 'hat_wizard_navy', 40], ['equip', 'hat', 'hat_wizard_navy']])
  assert.equal(saved.me.stars, 110)
  assert.equal(saved.me.equipped.hat, 'hat_wizard_navy')
  assert.ok(tab.hasButton('Çıkar, Lacivert yıldızlı sihirbaz şapkası'))
  assert.ok(!tab.hasButton('Lacivert yıldızlı sihirbaz şapkası denemesini geri al'))
})

function holdChessWrite(failed) {
  const gate = Promise.withResolvers()
  window.navigator.locks.request = async (_key, run) => {
    const result = failed ? undefined : run()
    await gate.promise
    if (failed) throw Error('Geçici engel')
    return result
  }
  return () => act(async () => gate.resolve())
}

async function escapeChess(tab) {
  const modal = tab.find('dialog')
  const event = new Event('cancel', { cancelable: true })
  await act(async () => { if (modal.dispatchEvent(event)) modal.close() })
}

for (const failed of [true, false]) test('satrançta bekleyen ses sırasında devam etmek doğrudan en güncel tahtayı açar • ' + (failed ? 'ret' : 'başarı'), async t => {
  const browser = await chessTabs(t)
  browser.put('e2e4')
  const tab = await browser.open()
  const finish = holdChessWrite(failed)
  await tab.click('Taş sesi')
  browser.put('e2e4', 'e7e5')
  await browser.notify()
  await tab.click('Devam et')
  assert.ok(!tab.hasButton('e4, Beyaz piyon, son hamle'))
  await finish()
  assert.ok(tab.hasButton('e5, Siyah piyon, son hamle'))
  assert.equal(tab.text().includes('kayıt yapılamadı'), failed)
})

test('satrançta bekleyen Devam çakışmayı gösterir, oyuncu son kaydı yeni bir tıkla açar', async t => {
  const browser = await chessTabs(t)
  browser.put('e2e4')
  const tab = await browser.open()
  const other = await browser.open()
  await tab.click('Devam et')
  await other.click('Devam et')
  const finish = holdChessWrite(true)
  await tab.click('c7, Siyah piyon')
  await tab.click('c5, boş, gidilebilir')
  assert.ok(tab.hasButton('c5, Siyah piyon, son hamle'))
  await tab.click('Kulübe dön')

  window.navigator.locks.request = async (_key, run) => run()
  await other.click('e7, Siyah piyon')
  await other.click('e5, boş, gidilebilir')
  assert.ok(other.hasButton('e5, Siyah piyon, son hamle'))
  await browser.notify()
  await tab.click('Devam et')
  assert.match(tab.text(), /Son konum alınıyor/)
  await finish()

  assert.match(tab.text(), /Diğer sekmede maç değişti/)
  assert.doesNotMatch(tab.text(), /kayıt yapılamadı/)
  assert.match(tab.text(), /Son hamle e7 → e5/)
  assert.ok(!tab.hasButton('c5, Siyah piyon, son hamle'))
  assert.deepEqual(browser.read().match.moves, ['e2e4', 'e7e5'])
  await tab.click('Devam et')
  assert.ok(tab.hasButton('e5, Siyah piyon, son hamle'))
})

test('satrançta bozuk disk bildirimi son geçerli maçı menüden ve ses yazımından kaldırmaz', async t => {
  const browser = await chessTabs(t)
  browser.put('e2e4')
  const tab = await browser.open()
  window.navigator.locks.request = async (_key, run) => run()
  await tab.click('Devam et')
  await tab.click('c7, Siyah piyon')
  await tab.click('c5, boş, gidilebilir')
  assert.deepEqual(browser.read().match.moves, ['e2e4', 'c7c5'])
  browser.putRaw('{bozuk')
  await tab.click('Kulübe dön')
  await browser.notify()

  assert.ok(tab.hasButton('Devam et'))
  await tab.click('Taş sesi')
  assert.equal(browser.read().sound, false)
  assert.deepEqual(browser.read().match.moves, ['e2e4', 'c7c5'])
  await tab.click('Devam et')
  assert.ok(tab.hasButton('c5, Siyah piyon, son hamle'))
})

for (const rejected of [false, true]) test('satrançta bozuk diskle doğrudan çarpı son maçı saklar • ' + (rejected ? 'ret ve yeniden deneme' : 'başarı'), async t => {
  const browser = await chessTabs(t)
  browser.put('e2e4')
  const tab = await browser.open()
  window.navigator.locks.request = async (_key, run) => run()
  await tab.click('Devam et')
  await tab.click('c7, Siyah piyon')
  await tab.click('c5, boş, gidilebilir')
  const saved = browser.read()
  browser.putRaw('{bozuk')

  const finish = holdChessWrite(rejected)
  await tab.click('Satrancı kapat')
  assert.equal(tab.find('dialog').open, true)
  assert.match(tab.text(), /Kaydın tamamlanıyor/)
  await finish()
  if (rejected) {
    assert.equal(tab.find('dialog').open, true)
    assert.ok(tab.hasButton('Yeniden dene'))
    window.navigator.locks.request = async (_key, run) => run()
    await tab.click('Yeniden dene')
  }
  assert.equal(tab.find('dialog').open, false)
  assert.deepEqual(browser.read(), saved)

  window.navigator.locks.request = async (_key, run) => run()
  const reopened = await browser.open()
  await reopened.click('Devam et')
  assert.ok(reopened.hasButton('c5, Siyah piyon, son hamle'))
})

test('satranç ilk açılışta bozuk diskten olmayan bir maç üretmez ve yeni maçı kaydeder', async t => {
  const browser = await chessTabs(t)
  browser.putRaw('{bozuk')
  const tab = await browser.open()
  assert.ok(!tab.hasButton('Devam et'))
  window.navigator.locks.request = async (_key, run) => run()
  await tab.click('İki kişi')
  await tab.click('Maça başla')
  assert.deepEqual(browser.read().match.moves, [])
})

for (const waiting of [false, true]) test('satrançta değişen bilgisayar maçı onay bekler • ' + (waiting ? 'bekleyen Devam' : 'menüden Devam'), async t => {
  const browser = await chessTabs(t)
  const timer = t.mock.method(window, 'setTimeout')
  const aiScheduled = () => timer.mock.calls.filter(call => call.arguments[1] === 440).length
  browser.put('e2e4')
  const tab = await browser.open()
  const finish = waiting ? holdChessWrite(false) : undefined
  if (waiting) await tab.click('Taş sesi')
  const previous = browser.read()
  const other = { ...previous, match: { ...previous.match, mode: 'computer', side: 'b', moves: ['e2e4', 'e7e5'] } }
  browser.putRaw(JSON.stringify(other))
  await tab.click('Devam et')
  if (finish) await finish()

  assert.match(tab.text(), /Diğer sekmede maç değişti/)
  assert.match(tab.text(), /Son hamle e7 → e5/)
  assert.ok(tab.hasButton('Devam et'))
  assert.ok(!tab.hasButton('e5, Siyah piyon, son hamle'))
  assert.deepEqual(browser.read(), other)
  assert.equal(aiScheduled(), 0)
  await tab.click('Devam et')
  assert.ok(tab.hasButton('e5, Siyah piyon, son hamle'))
  assert.equal(aiScheduled(), 1)
})

for (const escape of [true, false]) test('satrançta kayıt reddinde ' + (escape ? 'Escape' : 'Vazgeç') + ' odağı ilk çarpıya döndürür', async t => {
  const browser = await chessTabs(t)
  browser.put('e2e4')
  const focus = t.mock.method(Element.prototype, 'focus', function () { document.activeElement = this })
  const tab = await browser.open()
  const modal = tab.find('dialog')
  const close = button(modal, 'Satrancı kapat')
  const finish = holdChessWrite(true)
  await tab.click('Taş sesi')
  // Kimi tarayıcılarda işaretçiyle tıklanan düğme odak almaz.
  const prior = escape ? close : button(modal, 'Taş sesi')
  prior.focus()
  await tab.click('Satrancı kapat')
  const cancel = button(modal, 'Vazgeç')
  assert.ok(document.activeElement === cancel)
  assert.ok(cancel.isConnected)

  await finish()
  assert.ok(tab.hasButton('Kaydetmeden kapat'))
  assert.ok(document.activeElement === button(modal, 'Vazgeç'))
  assert.ok(document.activeElement.isConnected)

  if (escape) await escapeChess(tab)
  else await tab.click('Vazgeç')
  assert.equal(modal.open, true)
  assert.ok(!tab.hasButton('Vazgeç'))
  assert.ok(focus.mock.calls.at(-1).this === close)
  assert.ok(document.activeElement === close)
})

for (const escape of [true, false]) for (const failed of [true, false]) test('satranç çıkışı kaydın sonucunu bekler • ' +
  (escape ? 'menü Escape' : 'çarpı') + (failed ? ' ret' : ' başarı'), async t => {
  const browser = await chessTabs(t)
  browser.put('e2e4')
  const tab = await browser.open()
  await tab.click('Devam et')
  const finish = holdChessWrite(failed)
  await tab.click('e7, Siyah piyon')
  await tab.click('e5, boş, gidilebilir')
  assert.ok(tab.hasButton('e5, Siyah piyon, son hamle'))
  if (escape) { await tab.click('Kulübe dön'); await escapeChess(tab) }
  else await tab.click('Satrancı kapat')
  assert.equal(tab.find('dialog').open, true)
  await finish()
  assert.equal(tab.find('dialog').open, failed)
  if (failed) {
    assert.match(tab.text(), /kayıt yapılamadı/)
    assert.ok(tab.hasButton('Kaydetmeden kapat'))
    window.navigator.locks.request = async (_key, run) => run()
    await tab.click('Yeniden dene')
    assert.equal(tab.find('dialog').open, false)
  }
  assert.deepEqual(browser.read().match.moves, ['e2e4', 'e7e5'])
})

test('satrançta vazgeçilen devam ve kapatma geç gelen yazıyla yeniden çalışmaz', async t => {
  const browser = await chessTabs(t)
  browser.put('e2e4')
  const tab = await browser.open()
  for (const action of ['Devam et', 'Satrancı kapat']) {
    const finish = holdChessWrite(false)
    await tab.click('Taş sesi')
    await tab.click(action)
    await tab.click('Vazgeç')
    await finish()
    assert.ok(tab.find('dialog').open && tab.hasButton('Devam et'))
  }
})

for (const grade of [3, 4]) for (const initial of ['eski', null]) for (const offline of [false, true]) {
  test(grade + '. sınıf, ' + (initial ?? 'boş') + ' ana ekran yeni kupanın ödevini kendiliğinden yükler' + (offline ? ' (kesinti sonrası)' : ''), async t => {
    studentFixtures(t)
    const { winterWeek } = await vite.ssrLoadModule('/src/winter/model.ts')
    const make = (id) => id && ({
      id, title: 'Örnek hafta', closes_at: new Date(Date.now() + 60_000).toISOString(),
      questions: winterWeek[grade].questions.map((q, i) => ({
        id: 'q' + (i + 1), type: 'mc', text: q.panelText, options: q.panelOptions,
      })),
    })
    let active = initial
    const refresh = t.mock.method(api, 'home', async () => ({
      ...home, me: { ...home.me, grade }, assignment: make(active),
    }))
    t.mock.method(api, 'currentCup', async () => active && ({
      id: active, title: active + ' kupa', grade, entry: 'homework', open: true, rows: [],
      opensAt: new Date(Date.now() - 40_000).toISOString(), closesAt: new Date(Date.now() + 60_000).toISOString(),
    }))
    const tab = await tabs(t).open(StudentApp)
    assert.doesNotMatch(tab.text(), /yeni kupa/)
    assert.equal(refresh.mock.callCount(), 1)
    active = 'yeni'
    if (offline) {
      refresh.mock.mockImplementationOnce(async () => { throw new Error('BAĞLANTI') })
      await act(async () => { window.dispatchEvent(new Event('focus')) })
      assert.equal(refresh.mock.callCount(), 2)
    }
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    assert.equal(refresh.mock.callCount(), offline ? 3 : 2)
    assert.match(tab.text(), /yeni kupa/)
    assert.match(tab.text(), /önce ortak ödevini bitir/)
    assert.match(tab.text(), /Önce bir örneğe bak/)
    assert.doesNotMatch(tab.text(), /eski kupa|yalnızca sıralamayı görebilirsin/)
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    assert.equal(refresh.mock.callCount(), offline ? 3 : 2)
  })
}

for (const state of ['değişti', 'kapandı', 'kesintiye uğradı', 'aynı kimlikte yenilendi']) {
  test('Kupa ' + state + ', kabul edilmiş teslim kendi sorularında kalır', async t => {
    const original = globalThis.MutationObserver
    globalThis.MutationObserver = class { observe() {} disconnect() {} }
    t.after(() => { if (original) globalThis.MutationObserver = original; else delete globalThis.MutationObserver })
    Element.prototype.querySelectorAll = () => []
    t.after(() => { delete Element.prototype.querySelectorAll })
    studentFixtures(t)
    const { winterWeek } = await vite.ssrLoadModule('/src/winter/model.ts')
    const questions = winterWeek[3].questions.map((q, i) => ({
      id: 'q' + (i + 1), type: 'mc', text: q.panelText, options: q.panelOptions,
    }))
    const old = { id: 'ilk', title: winterWeek[3].title, questions, closes_at: new Date(Date.now() + 60_000).toISOString() }
    const edited = state === 'aynı kimlikte yenilendi'
    const next = { ...old, id: edited ? old.id : 'son', title: 'Sonraki konu',
      questions: [{ ...questions[0], text: 'Sonraki yarışmanın sorusu' }, ...(edited ? questions.slice(1) : [])] }
    let saved = false
    const result = { correct: 40, total: 40, stars_earned: 4, items: questions.map(q => ({ id: q.id, ok: true, answer: 0, given: 0 })) }
    const read = t.mock.method(api, 'home', async () => ({
      ...home, assignment: !saved ? old : state === 'kapandı' ? null : next,
      my_result: saved && edited ? structuredClone(result) : null,
    }))
    t.mock.method(api, 'currentCup', async () => {
      if (saved && state === 'kesintiye uğradı') throw Error('BAĞLANTI')
      return { id: saved && state === 'değişti' ? 'son' : 'ilk', title: 'Kupa', grade: 3, closesAt: old.closes_at,
        entry: saved && state === 'kapandı' ? 'closed' : 'homework', open: !saved || state !== 'kapandı', rows: [] }
    })
    const answers = Object.fromEntries(questions.map(q => [q.id, 0]))
    storage.setItem('odev-rotasi:taslak:a:ilk', JSON.stringify({ answers, i: 39 }))
    const sent = t.mock.method(api, 'submit', async (_, id) => {
      assert.equal(id, 'ilk')
      saved = true
      return result
    })
    const tab = await tabs(t).open(StudentApp)
    await tab.click('Kontrol et')
    await tab.click('Bitir')
    await tab.click('Gönder!')
    assert.equal(sent.mock.callCount(), 1)
    assert.equal(read.mock.callCount(), 2)
    assert.match(tab.text(), /40 \/ 40 doğru/)
    assert.match(tab.text(), /40. soru · doğru/)
    assert.doesNotMatch(tab.text(), /Sonraki yarışmanın sorusu|Oyunu tekrar oyna/)
    await tab.click('Ana sayfa')
    assert.doesNotMatch(tab.text(), /40. soru · doğru/)
    if (edited) {
      await tab.click('Cevaplarıma bak')
      assert.match(tab.text(), /40. soru · doğru/)
      assert.doesNotMatch(tab.text(), /Sonraki yarışmanın sorusu|Oyunu tekrar oyna/)
    }
  })
}

test('Geciken kupa yenilemesi açık sorunun taslağını yeni kimliğe taşımaz', async t => {
  studentFixtures(t)
  const gate = Promise.withResolvers()
  const make = id => ({ ...home, assignment: { id, title: 'Ortak ödev', closes_at: new Date(Date.now() + 60_000).toISOString(),
    questions: [{ id: 'q1', type: 'tf', text: id + ' sorusu', options: ['Doğru', 'Yanlış'] }] } })
  let changed = false
  const read = t.mock.method(api, 'home', async () => changed ? gate.promise : make('ilk'))
  t.mock.method(api, 'currentCup', async () => changed ? { id: 'son', grade: 3, open: true, title: 'Yeni kupa', closesAt: make('son').assignment.closes_at, rows: [], entry: 'homework' } : null)
  const tab = await tabs(t).open(StudentApp)
  changed = true
  await act(async () => { window.dispatchEvent(new Event('focus')) })
  assert.equal(read.mock.callCount(), 2)
  await tab.click('Başla')
  await tab.click('Doğru')
  await act(async () => gate.resolve(make('son')))
  assert.match(tab.text(), /ilk sorusu/)
  assert.doesNotMatch(tab.text(), /son sorusu/)
  assert.equal(storage.getItem('odev-rotasi:taslak:a:son'), null)
  await tab.click('Çık')
  assert.match(tab.text(), /önce ortak ödevini bitir/)
  await tab.click('Başla')
  assert.match(tab.text(), /son sorusu/)
  assert.equal(storage.getItem('odev-rotasi:taslak:a:son'), null)
})
