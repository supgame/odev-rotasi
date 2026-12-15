import assert from 'node:assert/strict'
import test, { before, after } from 'node:test'
import { createServer } from 'vite'

let vite, api, makeSupabaseApi, makePreviewApi, isOutfit, items, demo
const store = new Map()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: key => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
  removeItem: key => store.delete(key),
} })

before(async () => {
  vite = await createServer({ envFile: false, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null } })
  const load = path => vite.ssrLoadModule('/src/data/' + path + '.ts')
  ;({ mockApi: api } = await load('mock'))
  ;({ makeSupabaseApi } = await load('supabaseApi'))
  ;({ makePreviewApi } = await load('preview'))
  ;({ isOutfit } = await load('outfit'))
  ;({ SHOP_ITEMS: items } = await load('shopItems'))
  demo = await load('demoMessages')
})
after(() => vite?.close())

const look = { hat: 'hat_cap_red', pet: 'pet_tiger', clothes: 'clothes_tshirt', ccolor: 'ccolor_blue' }
const invalid = [null, false, 'hat_cap_red', [], {}, { hat: null }, { hat: ['hat_cap_red'] },
  { hat: { id: 'hat_cap_red' } }, { hat: 'pet_tiger' }, { hat: 'hat_unknown' },
  { ...look, stars: '999' }, { ...look, student_id: 'a' }, JSON.parse('{"__proto__":"pet_tiger"}')]
const messages = async (client, token, peer) => (await client.messages(token, peer)).messages

test('Katalogdaki her parça yalnız kendi yuvasında geçerli, ek veri kabul edilmez', () => {
  for (const { slot, id } of items) {
    assert.ok(isOutfit({ [slot]: id }), id)
    assert.ok(!isOutfit({ [slot === 'pet' ? 'hat' : 'pet']: id }), id)
  }
  for (const outfit of invalid) {
    assert.equal(isOutfit(outfit), false)
    assert.throws(() => demo.addMessage([], 'a', 'b', { id: '1', outfit }, 'm'), /KOMBIN_GECERSIZ/)
  }
  for (const input of [{ text: 'x' }, { note: 'merhaba' }]) {
    assert.throws(() => demo.addMessage([], 'a', 'b', { id: '1', outfit: look, ...input }, 'm'), /MESAJ_GECERSIZ/)
  }
})

test('Kombin kopyası sabit kalır, aynı kimlik yeniden kullanılamaz, 30 gün sonra silinir', () => {
  const all = []
  const outfit = { ...look }
  const first = demo.addMessage(all, 'a', 'b', { id: '1', outfit }, 'm', 1000)
  first.outfit.hat = 'hat_chef'
  delete outfit.pet
  assert.deepEqual(all[0].outfit, look)
  const retry = demo.addMessage(all, 'a', 'b', { id: '1', outfit: Object.fromEntries(Object.entries(look).reverse()) }, 'm2', 1001)
  assert.equal(retry.id, 'm')
  assert.equal(all.length, 1)
  assert.deepEqual(retry.outfit, look)
  assert.throws(() => demo.addMessage(all, 'a', 'c', { id: '1', outfit: look }, 'm3', 1003), /MESAJ_GECERSIZ/)
  assert.throws(() => demo.addMessage(all, 'a', 'b', { id: '1', outfit }, 'm4', 1004), /MESAJ_GECERSIZ/)
  assert.throws(() => demo.addMessage(all, 'a', 'b', { id: '1', text: first.text }, 'm5', 1005), /MESAJ_GECERSIZ/)
  const plain = demo.addMessage(all, 'b', 'a', { id: '2', text: first.text }, 'm6', 1006)
  assert.equal('outfit' in plain, false)
  assert.throws(() => demo.addMessage(all, 'b', 'a', { id: '2', outfit: look }, 'm7', 1007), /MESAJ_GECERSIZ/)
  assert.equal(demo.liveMessages(all, 1000 + 30 * 86400e3 - 1).length, 2)
  assert.deepEqual(demo.liveMessages(all, 1000 + 30 * 86400e3).map(m => m.id), ['m6'])
})

test('Örnek sınıfta sadece iki taraf kartı görür, alıcı geri gönderir ve öğretmen özeti okuyabilir', async () => {
  store.clear()
  const { students: [a, b, c, d] } = await api.roster('')
  const login = student => api.login('', student.id, '1234')
  const ta = await login(a), tb = await login(b), tc = await login(c)
  const before = await Promise.all([api.home(ta), api.home(tb)])
  assert.ok(before.every(h => h.me.stars === 0 && !h.owned.includes(look.pet)))
  const card = { id: crypto.randomUUID(), outfit: look }
  await assert.rejects(api.sendMessage(ta, d.id, card), /ARKADAS_HAZIR_DEGIL/)
  await assert.rejects(api.sendMessage(ta, a.id, card), /ARKADAS_YOK/)
  await assert.rejects(api.sendMessage('eski', b.id, card), /OTURUM_YOK/)
  const sent = await api.sendMessage(ta, b.id, card)
  assert.equal(sent.mine, true)
  assert.equal(sent.status, 'sent')
  assert.equal(sent.wait_message_id, sent.id)
  assert.ok(sent.wait_ms > 0 && sent.wait_ms <= 2000)
  await assert.rejects(api.sendMessage(ta, b.id, { id: crypto.randomUUID(), text: 'Selam' }), /MESAJ_BEKLE:/)
  await assert.rejects(api.sendMessage(ta, b.id, { ...card, id: crypto.randomUUID() }), /MESAJ_BEKLE:/)
  assert.deepEqual(await api.messageCounts(tb), { [a.id]: 1 })
  const [received] = await messages(api, tb, a.id)
  assert.equal(received.mine, false)
  assert.deepEqual(received.outfit, look)
  assert.deepEqual(await messages(api, tc, a.id), [])
  assert.deepEqual(await messages(api, tc, b.id), [])
  await api.readMessages(tb, a.id, [sent.id])
  assert.deepEqual(await api.messageCounts(tb), {})
  const changed = { ...received.outfit, hat: 'hat_chef' }
  await api.sendMessage(tb, a.id, { id: crypto.randomUUID(), outfit: changed })
  assert.deepEqual((await messages(api, ta, b.id)).map(m => m.outfit), [look, changed])
  assert.deepEqual(await Promise.all([api.home(ta), api.home(tb)]), before)
  await api.teacherLogin('', '')
  const history = await api.tActivity({ category: 'correspondence', studentId: a.id, peerId: b.id })
  assert.equal(history.length, 2)
  assert.ok(history.every(row => row.text.includes('Kaplan') && !row.text.includes('pet_tiger')))
  const snapshot = await api.tPreview(a.id)
  const preview = makePreviewApi(snapshot, items)
  const saved = Array.from(store)
  await preview.sendMessage('preview', b.id, card)
  assert.deepEqual((await messages(preview, 'preview', b.id))[0].outfit, look)
  assert.deepEqual(await messages(makePreviewApi(snapshot, items), 'preview', b.id), [])
  assert.deepEqual(Array.from(store), saved)
})

test('Canlı istemci kartı ayrı RPC ile iletir, serbest metin veya profil alanı eklemez', async t => {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const request = new Request(url, init)
    requests.push([new URL(request.url).pathname, await request.json(), request.headers.get('Authorization')])
    return Response.json({ outfit: look, status: 'sent', wait_ms: 2000 })
  })
  const live = makeSupabaseApi('https://test.invalid', 'anon', 'TEST')
  const result = await live.sendMessage('t', 'b', { id: 'key', outfit: look })
  assert.deepEqual(result.outfit, look)
  assert.equal(result.wait_ms, 2000)
  assert.deepEqual(requests, [['/rest/v1/rpc/student_send_outfit', {
    p_token: 't', p_peer_id: 'b', p_client_id: 'key', p_outfit: look,
  }, 'Bearer anon']])
  await assert.rejects(live.sendMessage('t', 'b', { id: 'key', text: 'Kombin: Mavi, Düz tişört' }), /MESAJ_GECERSIZ/)
  await assert.rejects(live.sendMessage('t', 'b', { id: 'key', outfit: look, text: 'fazla' }), /MESAJ_GECERSIZ/)
  assert.equal(requests.length, 2)
})
