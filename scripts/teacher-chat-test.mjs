import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after, before } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

// Örnek veri: gerçek öğrenci değildir. Ağ, tarayıcı ve .env kullanılmaz.
const store = new Map()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: {
  getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k),
} })
let vite, model, TeacherChat, activity, mockApi, messages
before(async () => {
  vite = await createServer({ appType: 'custom', envFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null } })
  model = await vite.ssrLoadModule('/src/teacher/chatModel.ts')
  ;({ TeacherChat } = await vite.ssrLoadModule('/src/teacher/TeacherChat.tsx'))
  activity = await vite.ssrLoadModule('/src/data/activity.ts')
  ;({ mockApi } = await vite.ssrLoadModule('/src/data/mock.ts'))
  messages = await vite.ssrLoadModule('/src/data/messages.ts')
})
after(() => vite?.close())
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')

const ev = (id, at, from, to, extra = {}) => ({
  id, at, kind: 'message_sent', student_id: from, student_name: from.toUpperCase(), peer_id: to, peer_name: to.toUpperCase(),
  detail: null, text: 'm' + id, note: null, read_at: null, source: 'server', ...extra,
})

test('konuşmalar çifte göre, son konuşma üstte, mesajlar eskiden yeniye', () => {
  const list = model.buildConversations([
    ev('3', '2026-12-18T10:00:00Z', 'b', 'a'), ev('1', '2026-12-18T09:00:00Z', 'a', 'b'),
    ev('2', '2026-12-19T09:00:00Z', 'c', 'a'), ev('4', '2026-12-18T11:00:00Z', 'a', 'b'),
    ev('x', '2026-12-18T11:00:00Z', 'a', 'b', { kind: 'login_ok' }),
  ])
  assert.equal(list.length, 2)
  assert.deepEqual(list.map(c => c.key), ['a|c', 'a|b'])
  assert.deepEqual(list[1].messages.map(m => m.id), ['1', '3', '4'])
  assert.equal(list[1].last.id, '4')
  assert.equal(list[1].messages[1].senderName, 'B')
})

test('aynı zaman ve aynı metin tekrarı korunur; aynı id tek kez', () => {
  const a = ev('1', '2026-12-18T09:00:00Z', 'a', 'b', { text: 'selam' })
  const b = ev('2', '2026-12-18T09:00:00Z', 'a', 'b', { text: 'selam' })
  const merged = model.mergeEvents([a], [a, b, b])
  assert.equal(merged.length, 2)
  assert.deepEqual(model.buildConversations(merged)[0].messages.map(m => m.id), ['1', '2'])
})

test('hızlı not çözülür; süresi dolmuş, boş, iletilmemiş durumları', () => {
  const [c] = model.buildConversations([
    ev('1', '2026-12-18T09:00:00Z', 'a', 'b', { text: null, note: 'merhaba' }),
    ev('2', '2026-12-18T09:01:00Z', 'a', 'b', { text: null, note: null }),
    ev('3', '2026-12-18T09:02:00Z', 'a', 'b', { text: '   ' }),
    ev('4', '2026-12-18T09:03:00Z', 'a', 'b', { detail: 'rejected' }),
    ev('5', '2026-12-18T09:04:00Z', 'a', 'b', { detail: 'pending' }),
  ])
  const m = c.messages
  assert.equal(m[0].body, messages.QUICK_NOTES.merhaba)
  assert.equal(m[1].body, null); assert.equal(m[2].body, null)
  assert.equal(m[3].state, 'rejected'); assert.equal(m[4].state, 'pending')
})

test('arama ad, mesaj, Türkçe harf farkıyla eski çiftleri bulur', () => {
  const list = model.buildConversations([
    ev('1', '2026-12-18T09:00:00Z', 'ayse', 'ali', { text: 'Teneffüste IŞIK var' }), ev('2', '2026-12-18T10:00:00Z', 'x', 'y'),
  ])
  assert.equal(model.searchConversations(list, 'ISIK').length, 1)
  assert.equal(model.searchConversations(list, 'AYSE').length, 1)
  assert.equal(model.searchConversations(list, '').length, 2)
  assert.equal(model.searchConversations(list, 'yok').length, 0)
})

test('mock API: sayfalama imleci eski çiftlere erişim sağlar, yalnız message_sent', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  store.clear()
  const { students } = await mockApi.roster('')
  const [x, y, z] = students
  const tx = await mockApi.login('', x.id, '1234'), tz = await mockApi.login('', z.id, '1234')
  await mockApi.login('', y.id, '1234')
  await mockApi.sendMessage(tx, y.id, { id: crypto.randomUUID(), note: 'merhaba' })
  for (let i = 0; i < activity.ACTIVITY_PAGE_SIZE + 3; i++) { t.mock.timers.tick(600_000); await mockApi.sendMessage(tz, y.id, { id: crypto.randomUUID(), text: 'n' + i }) }
  await mockApi.teacherLogin('', '')
  const page1 = await mockApi.tActivity({ category: 'correspondence' })
  assert.equal(page1.length, activity.ACTIVITY_PAGE_SIZE)
  assert.ok(page1.every(e => e.kind === 'message_sent'))
  const page2 = await mockApi.tActivity({ category: 'correspondence', before: page1.at(-1).cursor ?? page1.at(-1).id })
  const all = model.buildConversations([...page1, ...page2])
  assert.equal(all.length, 2)
  assert.equal(all[1].messages[0].body, messages.QUICK_NOTES.merhaba)
})

test('ilk render yükleniyor, yalnız görüntüleme: form ve gönderim yok', () => {
  const html = renderToStaticMarkup(h(TeacherChat))
  assert.match(html, /Sohbetler yükleniyor/)
  assert.match(html, /Yalnızca görüntüleme/)
  assert.doesNotMatch(html, /<form|<textarea/)
})

test('aynı an: sayısal id (9 < 10) ve imleç mikrosaniyesi sırayı korur', () => {
  const t = '2026-12-18T09:00:00Z', ms = Date.parse(t)
  const [c] = model.buildConversations([
    ev('10', t, 'a', 'b'), ev('9', t, 'a', 'b'),
    ev('u2', t, 'a', 'b', { cursor: ms + '000/u2' }), ev('u1', t, 'a', 'b', { cursor: ms + '000/u1' }),
  ])
  assert.deepEqual(c.messages.slice(0, 2).map(m => m.id), ['9', '10'])
  const [d] = model.buildConversations([
    ev('x', t, 'a', 'b', { cursor: '1766048400000500/x' }), ev('y', t, 'a', 'b', { cursor: '1766048400000100/y' }),
  ])
  assert.deepEqual(d.messages.map(m => m.id), ['y', 'x'])
})

test('süresi dolan içerik okunmadı sayılmaz', () => {
  const [c] = model.buildConversations([
    ev('1', '2026-12-18T09:00:00Z', 'a', 'b', { text: null, note: null }),
    ev('2', '2026-12-18T09:01:00Z', 'a', 'b'),
    ev('3', '2026-12-18T09:02:00Z', 'a', 'b', { read_at: '2026-12-18T10:00:00Z' }),
  ])
  assert.deepEqual(c.messages.map(model.receiptStatus), ['expired', 'unread', 'read'])
})

test('çiftin eski mesajları eldeki en eski olaydan başlar', () => {
  const evs = [ev('5', '2026-12-18T09:05:00Z', 'a', 'b', { cursor: 'c5' }), ev('3', '2026-12-18T09:03:00Z', 'b', 'a', { cursor: 'c3' }),
    ev('1', '2026-12-18T09:01:00Z', 'a', 'z', { cursor: 'c1' })]
  assert.equal(model.oldestCursor(evs, 'a|b'), 'c3')
  assert.equal(model.oldestCursor(evs, 'q|r'), undefined)
})

// Kontrollü sahte API: her istek bekler, test elle çözer.
function fakeFeed() {
  const calls = []
  const feed = model.createFeed(f => new Promise((resolve, reject) => calls.push({ f, resolve, reject })))
  feed.start()
  return { feed, calls }
}
const fill = (n, from = 0, a = 'a', b = 'b') => Array.from({ length: n }, (_, i) => {
  const id = String(1000 - from - i)
  return ev(id, new Date(Date.parse('2026-12-18T12:00:00Z') - (from + i) * 60000).toISOString(), a, b, { cursor: 'c' + id })
})
const tick = () => new Promise(r => setImmediate(r))

test('Yenile en yeni sayfayla sıfırlar: silinen/okunan güncellenir, eski sayfalar ve done sıfırlanır', async () => {
  const { feed, calls } = fakeFeed()
  const p1 = feed.refresh(true); calls[0].resolve(fill(activity.ACTIVITY_PAGE_SIZE)); await p1
  const more = feed.more(); await tick(); calls[1].resolve(fill(3, 50)); await more
  assert.equal(feed.get().events.length, 53); assert.equal(feed.get().done, true)
  const newest = fill(activity.ACTIVITY_PAGE_SIZE, 0).map((e, i) => i === 0 ? { ...e, text: null, note: null, read_at: '2026-12-18T12:30:00Z' } : e)
  const r = feed.refresh(false); await tick(); calls[2].resolve(newest); await r
  const s = feed.get()
  assert.equal(s.events.length, activity.ACTIVITY_PAGE_SIZE)
  assert.equal(s.done, false); assert.equal(s.refreshing, false); assert.equal(s.moreLoad, 'idle')
  assert.equal(s.events[0].text, null)
  // imleç yeni sayfanın sonundan devam eder
  const m2 = feed.more(); await tick()
  assert.equal(calls[3].f.before, 'c' + (1000 - 49)); calls[3].resolve([]); await m2
})

test('Yenile ile geçmiş yüklemesi yarışınca refreshing takılmaz, eski yanıt atılır', async () => {
  const { feed, calls } = fakeFeed()
  const p1 = feed.refresh(true); calls[0].resolve(fill(activity.ACTIVITY_PAGE_SIZE)); await p1
  const more = feed.more(); await tick()
  const r = feed.refresh(false); await tick()
  calls[2].resolve(fill(activity.ACTIVITY_PAGE_SIZE)); await r
  assert.equal(feed.get().refreshing, false)
  calls[1].resolve(fill(5, 50)); await more
  assert.equal(feed.get().events.length, activity.ACTIVITY_PAGE_SIZE)
  assert.equal(feed.get().done, false)
  // tersi sıra: geçmiş sürerken Yenile başlar, Yenile geç biter
  const m = feed.more(); await tick(); const r2 = feed.refresh(false); await tick()
  calls[3].resolve(fill(2, 50)); await m
  assert.equal(feed.get().refreshing, true)
  calls[4].resolve(fill(activity.ACTIVITY_PAGE_SIZE)); await r2
  assert.equal(feed.get().refreshing, false)
})

test('çift geçmişi: ilk tıklama eldeki en eski mesajdan ister; Yenile eski çift yanıtını atar', async () => {
  const { feed, calls } = fakeFeed()
  const p1 = feed.refresh(true); calls[0].resolve([...fill(2, 0, 'a', 'b'), ...fill(2, 10, 'c', 'd')]); await p1
  const p = feed.pair('a|b', 'a', 'b'); await tick()
  assert.equal(calls[1].f.before, 'c999')
  const r = feed.refresh(false); await tick()
  calls[1].resolve(fill(1, 40, 'a', 'b')); assert.equal(await p, 'stale')
  calls[2].resolve(fill(2, 0, 'a', 'b')); await r
  assert.equal(feed.get().events.length, 2); assert.deepEqual(feed.get().pairs, {})
})

test('başka çiftlerin sayfası seçili çifte karışmaz; çift yüklenirken liste geçmişi de çalışır', async () => {
  const { feed, calls } = fakeFeed()
  const p1 = feed.refresh(true); calls[0].resolve(fill(activity.ACTIVITY_PAGE_SIZE)); await p1
  const p = feed.pair('a|b', 'a', 'b'); await tick()
  const m = feed.more(); await tick()
  calls[2].resolve(fill(2, 60, 'c', 'd')); await m
  calls[1].resolve([...fill(2, 70, 'a', 'b'), ...fill(1, 80, 'c', 'd')]); assert.equal(await p, 'ok')
  const s = feed.get()
  assert.equal(s.events.length, activity.ACTIVITY_PAGE_SIZE + 2 + 2) // çift sayfasındaki c|d olayı elenir
  assert.deepEqual(s.pairs['a|b'], { done: true, load: 'idle' })
  const keys = model.buildConversations(s.events).map(c => c.key).sort()
  assert.deepEqual(keys, ['a|b', 'c|d'])
})

test('hata: ilk yükleme hatası, sonra Yenile hatası eski listeyi korur', async () => {
  const { feed, calls } = fakeFeed()
  const p1 = feed.refresh(true); calls[0].reject(new Error('x')); await p1
  assert.equal(feed.get().first, 'error')
  const p2 = feed.refresh(true); await tick(); calls[1].resolve(fill(2)); await p2
  const r = feed.refresh(false); await tick(); calls[2].reject(new Error('x')); await r
  assert.equal(feed.get().refreshError, true); assert.equal(feed.get().events.length, 2); assert.equal(feed.get().refreshing, false)
})

test('Yenile sürerken çift geçmişi kilitli; Yenile hatasında iptal olan çift loading kalmaz', async () => {
  const { feed, calls } = fakeFeed()
  const p1 = feed.refresh(true); calls[0].resolve([...fill(2, 0, 'a', 'b')]); await p1
  const p = feed.pair('a|b', 'a', 'b'); await tick()
  assert.equal(feed.get().pairs['a|b'].load, 'loading')
  const r = feed.refresh(false); await tick()
  assert.equal(feed.get().pairs['a|b'].load, 'idle')
  const before = calls.length
  assert.equal(await feed.pair('a|b', 'a', 'b'), 'stale') // Yenile sürerken yeni istek açılmaz
  assert.equal(calls.length, before)
  calls[1].resolve(fill(1, 40, 'a', 'b')); assert.equal(await p, 'stale')
  calls[2].reject(new Error('x')); await r
  const s = feed.get()
  assert.equal(s.refreshError, true); assert.equal(s.pairs['a|b'].load, 'idle'); assert.equal(s.events.length, 2)
  assert.equal(s.generation, 1)
  assert.equal(await Promise.race([feed.pair('a|b', 'a', 'b'), tick().then(() => 'sent')]), 'sent') // Yenile bitince tekrar açılır
})

test('başarılı Yenile seçili çifti getirmiyorsa: masaüstü ilk konuşma, telefon liste', async () => {
  const { feed, calls } = fakeFeed()
  const p1 = feed.refresh(true); calls[0].resolve([...fill(2, 0, 'a', 'b'), ...fill(2, 10, 'c', 'd')]); await p1
  assert.equal(feed.get().generation, 1)
  const r = feed.refresh(false); await tick(); calls[1].resolve(fill(2, 0, 'c', 'd')); await r
  assert.equal(feed.get().generation, 2)
  const list = model.buildConversations(feed.get().events)
  assert.equal(model.selectionAfterRefresh('a|b', list, true), 'c|d')
  assert.equal(model.selectionAfterRefresh('a|b', list, false), null)
  assert.equal(model.selectionAfterRefresh('c|d', list, false), 'c|d')
  assert.equal(model.selectionAfterRefresh(null, list, true), 'c|d')
  assert.equal(model.selectionAfterRefresh(null, list, false), null)
  assert.equal(model.selectionAfterRefresh('a|b', [], true), null)
})

test('arayüz: saat ss:dd, kısa Okundu + title/aria-label, sekmede sohbet ikonu ayrı', () => {
  const src = read('src/teacher/TeacherChat.tsx')
  assert.doesNotMatch(src, /second: '2-digit'/)
  assert.match(src, /title=\{`Okuma: /); assert.match(src, /aria-label=\{`Okundu, /); assert.match(src, /title=\{`Gönderim: /)
  assert.match(read('src/teacher/TeacherApp.tsx'), /\['sohbet', 'Sohbet', 'chat'\]/)
  assert.match(read('src/ui/Icon.tsx'), /case 'chat':/)
})
