import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { act, createElement as h } from 'react'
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
    Object.assign(this, { tagName: this.nodeName, namespaceURI: ns, attrs: new Map(), style: { setProperty() {} } })
  }
  focus() {}
  showModal() { this.open = true }
  close() { this.open = false; this.dispatchEvent(new Event('close')) }
  scrollTo() {}
  pause() { this.pauseCount = (this.pauseCount ?? 0) + 1 }
  querySelector(tag) {
    for (const child of this.childNodes) {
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
    document: doc, HTMLIFrameElement: class {}, Image: class {}, Node, scrollTo() {}, setTimeout, clearTimeout, setInterval, clearInterval,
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
function studentFixtures(t, social = async () => ({ seen: {}, stars: 0, game: null })) {
  t.mock.method(api, 'social', social)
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
  assert.match(tab.text(), /kendi yıldızlarını geri alır, 2 yıldız daha kazanırsın.*ayırdığın 2 yıldız arkadaşına geçer/s)
  assert.match(tab.text(), /24 saat hamle yapılmazsa/)
  assert.equal(tab.disabled('Kabul et'), false)
  await tab.click('Kabul et')
  await tab.click('1. kuyun, 4 taş')
  assert.deepEqual(calls, [{ action: 'accept', game: 'oyun' }, { action: 'move', game: 'oyun', pit: 7, version: 1 }])
  assert.match(tab.text(), /Deniz oynuyor/)
  await tab.click('Şimdilik kapat')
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
  assert.match(tab.find('dialog').textContent, /kendi yıldızlarını geri alır, 2 yıldız daha kazanırsın.*ayırdığın 2 yıldız arkadaşına geçer/s)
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

test('1 yıldızla antrenman açık, davet ve kabul kapalı, ret açık', async t => {
  let game = null
  const { tab } = await socialTab(t, async () => ({ ...playing, game, stars: 1 }))
  assert.ok(tab.disabled('Arkadaş seç'))
  assert.ok(!tab.disabled('Tek kişilik antrenman'))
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
