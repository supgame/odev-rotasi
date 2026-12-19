import assert from 'node:assert/strict'
import test from 'node:test'
import { createProgressQueue, classify } from '../src/student/progressQueue.ts'

// Sahte saat + sahte sunucu. Gerçek öğrenci/ödev verisi yok.
function rig({ marker, online = true } = {}) {
  let now = 0, id = 0
  const timers = new Map()
  const store = new Map(marker ? [['m', marker]] : [])
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) }
  const calls = [], waits = []
  const env = { online, fail: null, manual: false, bad: new Set(), lose: false }
  const server = {} // sunucudaki taslak
  const q = createProgressQueue({
    storage, storeKey: 'm', salt: 's', isOnline: () => env.online,
    timers: { set: (f, ms) => { timers.set(++id, { f, at: now + ms }); return id }, clear: (i) => timers.delete(i) },
    send: (patch) => new Promise((res, rej) => {
      calls.push(patch)
      const apply = () => { for (const k in patch) { if (patch[k] === null) delete server[k]; else server[k] = patch[k] } }
      const done = () => {
        if (Object.keys(patch).some((k) => env.bad.has(k))) return rej(new Error('CEVAP_GECERSIZ'))
        if (env.lose) { apply(); return rej(new Error('Failed to fetch')) }
        if (env.fail) return rej(env.fail)
        apply()
        res()
      }
      if (env.manual) waits.push(done); else queueMicrotask(done)
    }),
  })
  const tick = async (ms) => {
    now += ms
    for (let n = 0; n < 20; n++) {
      const due = [...timers].filter(([, t]) => t.at <= now)
      if (!due.length) break
      for (const [i, t] of due) { timers.delete(i); t.f() }
      await new Promise((r) => setTimeout(r, 0))
    }
    await new Promise((r) => setTimeout(r, 0))
  }
  return { q, calls, waits, env, server, store, tick, timers }
}

test('boş başlangıçta istek yok', async () => {
  const r = rig(); r.q.update({}); await r.tick(5000)
  assert.equal(r.calls.length, 0); assert.equal(r.q.state(), 'idle')
})

test('0 cevabı geçerli, hızlı girişler tek istekte birleşir', async () => {
  const r = rig(); r.q.update({ a: 1 }); await r.tick(100); r.q.update({ a: 1, b: 0 }); r.q.update({ a: 1, b: 0, c: { partial: 'x' } })
  await r.tick(399); assert.equal(r.calls.length, 0)
  await r.tick(1); assert.equal(r.calls.length, 1)
  assert.deepEqual(r.calls[0], { a: 1, b: 0, c: { partial: 'x' } })
  assert.equal(r.q.state(), 'saved')
})

test('değişmeyen harita ve tekrar update istek çıkarmaz', async () => {
  const r = rig(); r.q.update({ a: 1 }); await r.tick(400)
  r.q.update({ a: 1 }); r.q.update({ a: 1 }); await r.tick(5000)
  assert.equal(r.calls.length, 1)
})

test('yalnız değişen soru yama olur, silme null gider', async () => {
  const r = rig(); r.q.update({ a: 1, b: 2 }); await r.tick(400)
  r.q.update({ a: 1, b: 3 }); await r.tick(400)
  r.q.update({ b: 3 }); await r.tick(400)
  assert.deepEqual(r.calls.slice(1), [{ b: 3 }, { a: null }])
  assert.deepEqual(r.server, { b: 3 })
})

test('uçuştayken silme: tek istek uçuşta, silme sırayla arkasından gider', async () => {
  const r = rig(); r.env.manual = true
  r.q.update({ a: 1 }); await r.tick(400)
  assert.equal(r.calls.length, 1)
  r.q.update({}); r.q.update({ b: 2 }); r.q.flush(); await r.tick(1000)
  assert.equal(r.calls.length, 1) // seri: ilki bitmeden ikinci yok
  r.waits.shift()(); await r.tick(0)
  assert.deepEqual(r.calls[1], { b: 2, a: null })
  r.waits.shift()(); await r.tick(0)
  assert.deepEqual(r.server, { b: 2 })
})

test('hiç gitmemiş değer silinirse istek çıkmaz', async () => {
  const r = rig({}); r.env.manual = true
  r.q.update({ a: 1 }); await r.tick(400); r.q.update({ a: 1, b: 2 }); r.q.update({ a: 1 })
  r.waits.shift()(); await r.tick(0); await r.tick(5000)
  assert.equal(r.calls.length, 1)
})

test('geçici hata: sınırlı geri çekilmeyle tekrar, eski yama değil güncel durum gider', async () => {
  const r = rig(); r.env.fail = new Error('Failed to fetch')
  r.q.update({ a: 1 }); await r.tick(400)
  assert.equal(r.q.state(), 'retry')
  r.q.update({ a: 2 }) // hata sırasında düzenleme
  r.env.fail = null
  await r.tick(400)
  assert.deepEqual(r.calls.at(-1), { a: 2 })
  assert.deepEqual(r.server, { a: 2 })
  assert.equal(r.q.state(), 'saved')
})

test('hata sırasında silme: başarısız yazma silmeyi ezmez', async () => {
  const r = rig(); r.q.update({ a: 1 }); await r.tick(400)
  r.env.fail = new Error('network'); r.q.update({ a: 5 }); await r.tick(400)
  r.q.update({}); r.env.fail = null; await r.tick(1000)
  assert.deepEqual(r.server, {})
})

test('en çok MAX_FAILURES denemeden sonra durur, flush/online yeniden dener', async () => {
  const r = rig(); r.env.fail = new Error('boom')
  r.q.update({ a: 1 })
  for (let n = 0; n < 30; n++) await r.tick(30000)
  assert.equal(r.calls.length, 8); assert.equal(r.q.state(), 'error')
  r.env.fail = null; await r.q.flush(); await r.tick(0)
  assert.deepEqual(r.server, { a: 1 })
})

test('çevrimdışıyken istek yok, online olunca gider', async () => {
  const r = rig({ online: false }); r.q.update({ a: 1 }); await r.tick(400)
  assert.equal(r.calls.length, 0); assert.equal(r.q.state(), 'offline')
  r.env.online = true; r.q.resume(); await r.tick(0)
  assert.deepEqual(r.server, { a: 1 })
})

test('flush bekleme süresini beklemez', async () => {
  const r = rig(); r.q.update({ a: 1 }); r.q.flush(); await r.tick(0)
  assert.equal(r.calls.length, 1)
})

test('kalıcı hata tekrar denenmez; terminal hata kuyruğu kapatır', async () => {
  const r = rig(); r.env.fail = new Error('CEVAP_GECERSIZ'); r.q.update({ a: 1 }); await r.tick(60000)
  assert.equal(r.calls.length, 1); assert.equal(r.q.state(), 'error')
  r.env.fail = new Error('ZATEN_GONDERILDI'); r.q.update({ a: 2 }); await r.tick(400)
  const n = r.calls.length; r.q.update({ a: 3 }); await r.tick(60000); r.q.flush()
  assert.equal(r.calls.length, n)
  assert.equal(r.store.size, 0)
})

test('ilk geçiş: işaret yoksa yerel taslak yüklenir; sonra işaret içeriksizdir', async () => {
  const r = rig(); r.q.update({ a: 1, b: 'gizli-metin' }); await r.tick(400)
  assert.deepEqual(r.server, { a: 1, b: 'gizli-metin' })
  const m = r.store.get('m'); assert.ok(!m.includes('gizli') && !/token/i.test(m))
})

test('yeniden yüklemede eşitlenmiş eski yerel görüntü sunucuya geri basılmaz', async () => {
  const a = rig(); a.q.update({ a: 1, b: 2 }); await a.tick(400)
  const b = rig({ marker: a.store.get('m') }) // başka cihaz sunucuyu değiştirmiş olabilir
  b.q.update({ a: 1, b: 2 }); await b.tick(5000)
  assert.equal(b.calls.length, 0)
  b.q.update({ a: 1, b: 3 }); await b.tick(400)
  assert.deepEqual(b.calls, [{ b: 3 }])
})

test('yeniden yüklemede kaydedilememiş düzenleme gönderilir', async () => {
  const a = rig(); a.q.update({ a: 1 }); await a.tick(400)
  const b = rig({ marker: a.store.get('m') })
  b.q.update({ a: 9 }); await b.tick(400)
  assert.deepEqual(b.calls, [{ a: 9 }])
})

test('yeniden yüklemede kaydedilememiş temizleme null gönderir', async () => {
  const a = rig(); a.q.update({ a: 1, b: 2 }); await a.tick(400)
  const b = rig({ marker: a.store.get('m') })
  b.q.update({}); await b.tick(400)
  assert.deepEqual(b.calls, [{ a: null, b: null }])
  assert.equal(b.store.size, 0)
})

test('geri yükleme boş başlayıp hemen dolarsa silme yazılmaz', async () => {
  const a = rig(); a.q.update({ a: 1 }); await a.tick(400)
  const b = rig({ marker: a.store.get('m') })
  b.q.update({}); b.q.update({ a: 1 }); await b.tick(5000)
  assert.equal(b.calls.length, 0)
})

test('hata sınıflandırma', () => {
  assert.equal(classify(new Error('Failed to fetch')), 'transient')
  assert.equal(classify(Object.assign(new Error('x'), { status: 503 })), 'transient')
  assert.equal(classify(Object.assign(new Error('x'), { status: 429 })), 'transient')
  assert.equal(classify(Object.assign(new Error('x'), { status: 400 })), 'permanent')
  assert.equal(classify(new Error('SET_KAPALI')), 'terminal')
})

test('defter yüklenmeden çıkmak veya bağlantının gelmesi sunucudaki taslağı silmez', async () => {
  const a = rig()
  a.q.update({ a: 1 })
  await a.tick(400)
  const b = rig({ marker: a.store.get('m') })
  await b.q.flush()
  await b.q.resume()
  assert.deepEqual(b.calls, [])
  assert.equal(b.q.settled(), true)
  b.q.update({ a: 1 })
  await b.tick(500)
  assert.deepEqual(b.calls, [])
})

test('geçersiz anahtar yamayı bölerek ayıklanır: diğer cevaplar kaydolur, hata görünür', async () => {
  const r = rig(); r.env.bad.add('b')
  r.q.update({ a: 1, b: 2, c: 3, d: 4 }); await r.tick(400)
  assert.deepEqual(r.server, { a: 1, c: 3, d: 4 })
  assert.equal(r.q.state(), 'error'); assert.equal(r.q.settled(), true)
  const n = r.calls.length
  r.q.update({ a: 1, b: 2, c: 5, d: 4 }); await r.tick(400) // b aynı: yeniden denenmez
  assert.deepEqual(r.server, { a: 1, c: 5, d: 4 })
  assert.ok(r.calls.slice(n).every((c) => !('b' in c)))
  assert.equal(r.q.state(), 'error')
  r.env.bad.clear(); r.q.update({ a: 1, b: 7, c: 5, d: 4 }); await r.tick(400) // b değişti: gider
  assert.deepEqual(r.server, { a: 1, b: 7, c: 5, d: 4 }); assert.equal(r.q.state(), 'saved')
})

test('geçersiz anahtar silinince hata kalkar, diğerleri etkilenmez', async () => {
  const r = rig(); r.env.bad.add('b')
  r.q.update({ a: 1, b: 2 }); await r.tick(400); assert.equal(r.q.state(), 'error')
  r.q.update({ a: 2 }); await r.tick(400)
  assert.deepEqual(r.server, { a: 2 }); assert.equal(r.q.state(), 'saved')
})

test('eski silme geçersiz anahtara denk gelirse öteki cevaplar bastırılmaz', async () => {
  const r = rig(); r.q.update({ a: 1, b: 2 }); await r.tick(400)
  r.env.bad.add('b'); r.q.update({ a: 5 }); await r.tick(400) // b silme reddedilir
  assert.deepEqual(r.server, { a: 5, b: 2 }); assert.equal(r.q.state(), 'error')
  r.q.update({ a: 6 }); await r.tick(400)
  assert.equal(r.server.a, 6)
  assert.ok(!r.calls.slice(-1)[0].hasOwnProperty('b'))
})

test('belirsiz teslim: yanıt kaybolup q=1 işlendi, yerelde 0\'a dönülünce güncel 0 yeniden gider', async () => {
  const r = rig(); r.q.update({ q: 0 }); await r.tick(400)
  r.env.lose = true; r.q.update({ q: 1 }); await r.tick(400)
  assert.equal(r.server.q, 1); assert.equal(r.q.state(), 'retry')
  r.env.lose = false; r.q.update({ q: 0 }); await r.tick(400)
  assert.equal(r.server.q, 0); assert.equal(r.q.state(), 'saved')
})

test('belirsiz teslim sonrası silme: ağ hatalı ilk temizleme tekrar null yollar', async () => {
  const r = rig(); r.q.update({ a: 1 }); await r.tick(400)
  r.env.lose = true; r.q.update({}); await r.tick(400)
  assert.deepEqual(r.server, {})
  r.env.lose = false; r.q.update({ a: 1 }); await r.tick(400) // eski değere dönüş
  assert.deepEqual(r.server, { a: 1 })
})

test('geçersiz anahtar ve ağ hatası birlikte: kısmi onay korunur, kalan yeniden denenir', async () => {
  const r = rig(); r.env.bad.add('b')
  r.q.update({ a: 1, b: 2, c: 3 }); await r.tick(400)
  assert.equal(r.q.state(), 'error')
  r.env.lose = true; r.q.update({ a: 1, b: 2, c: 4 }); await r.tick(400)
  assert.equal(r.q.state(), 'retry')
  r.env.lose = false; r.q.update({ a: 1, b: 2, c: 3 }); await r.tick(1000)
  assert.deepEqual(r.server, { a: 1, c: 3 }); assert.equal(r.q.state(), 'error')
})

test('belirsiz anahtar için işaret yazılmaz', async () => {
  const r = rig(); r.q.update({ a: 1 }); await r.tick(400)
  const m = r.store.get('m')
  r.env.lose = true; r.q.update({ a: 2 }); await r.tick(400)
  assert.equal(r.store.get('m'), m)
})

test('eksik veritabanı fonksiyonu kalıcıdır; kalıcı hatada kuyruk bırakılabilir', async () => {
  assert.equal(classify(new Error('Could not find the function public.save_homework_progress in the schema cache')), 'permanent')
  const r = rig(); r.env.fail = new Error('Could not find the function x in the schema cache')
  r.q.update({ a: 1 }); await r.tick(60000)
  assert.equal(r.calls.length, 1); assert.equal(r.q.state(), 'error'); assert.equal(r.q.releasable(), true)
})

test('ilk yazma gerçekleşip yanıtı kaybolursa sayfa açıldığında silme yine gider', async () => {
  const a = rig()
  a.env.lose = true
  a.q.update({ a: 'özel yanıt' })
  await a.tick(400)
  assert.equal(a.server.a, 'özel yanıt')
  const b = rig()
  for (const [k, v] of a.store) {
    assert.equal(v.includes('özel yanıt'), false)
    b.store.set(k, v)
  }
  b.q.update({})
  await b.tick(400)
  assert.deepEqual(b.calls, [{ a: null }])
  assert.equal(b.store.size, 0)
})
