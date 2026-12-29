import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const data = new Map()
const key = 'odevrotasi_demo_v2'
Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: {
  getItem: name => data.get(name) ?? null, setItem: (name, value) => data.set(name, value), removeItem: name => data.delete(name),
} })
let vite, api, makeSupabaseApi
before(async () => {
  vite = await createServer({ appType: 'custom', envFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null } })
  api = (await vite.ssrLoadModule('/src/data/mock.ts')).mockApi
  ;({ makeSupabaseApi } = await vite.ssrLoadModule('/src/data/supabaseApi.ts'))
})
after(() => vite?.close())
const fails = (promise, code) => assert.rejects(promise, error => error.message === code)

async function demo() {
  data.clear()
  const { students } = await api.roster('DOGANLI')
  return Object.fromEntries(students.map(student => [student.display_name, student.id]))
}
const pinOf = id => JSON.parse(data.get(key)).students.find(student => student.id === id).pin
const login = id => api.login('DOGANLI', id, pinOf(id))

test('hesap hareketleri öğretmenle sınırlı, giriş denemeleri ayrıntılı, PIN ve token kayıtta yok', async t => {
  const { Ali, Elif } = await demo()
  await fails(api.tActivity({}), 'YETKISIZ')
  await fails(api.tActivityStudents(), 'YETKISIZ')
  const start = Date.now()
  t.mock.timers.enable({ apis: ['Date'], now: start })
  const pin = pinOf(Ali)
  assert.match(pin, /^[0-9]{5}$/)
  const token = await api.login('DOGANLI', Ali, pin)
  t.mock.timers.tick(1200)
  for (let attempt = 0; attempt < 5; attempt++) {
    await fails(api.login('DOGANLI', Ali, '70717'), attempt === 4 ? 'KILITLI' : 'PIN_HATALI')
    t.mock.timers.tick(1200)
  }
  await fails(api.login('DOGANLI', Ali, pin), 'KILITLI')
  await fails(api.activity(token, 'login_ok'), 'ETKINLIK_GECERSIZ')
  await fails(api.activity(token, 'home', pin), 'ETKINLIK_GECERSIZ')
  await fails(api.activity('yanlış', 'home'), 'OTURUM_YOK')
  await fails(api.activity(token, 'profile', undefined, 'başka sınıf'), 'ARKADAS_YOK')
  for (const kind of ['conversation', 'message_sent', 'message_read']) {
    await fails(api.activity(token, kind), 'ETKINLIK_GECERSIZ')
    await fails(api.activity(token, kind, undefined, Elif), 'ETKINLIK_GECERSIZ')
  }
  await fails(api.activity(token, 'question', 'PIN: ' + pin), 'ETKINLIK_GECERSIZ')
  await api.activity(token, 'profile', undefined, Elif)
  await api.teacherLogin('', '')
  const names = await api.tActivityStudents()
  assert.deepEqual(Object.keys(names.find(s => s.id === Ali)).sort(), ['display_name', 'grade', 'id'])
  const loginEvents = await api.tActivity({ studentId: Ali, category: 'login' })
  assert.deepEqual(loginEvents.map(event => event.kind), [
    'login_locked', 'login_failed', 'login_failed', 'login_failed', 'login_failed', 'login_failed', 'login_ok',
  ])
  assert.equal(loginEvents[1].detail, 'KILITLI')
  assert.equal(loginEvents[0].student_name, 'Ali')
  assert.ok(loginEvents.every(e => e.source === 'server'))
  const inRange = await api.tActivity({
    studentId: Ali, category: 'login', from: new Date(start).toISOString(), until: new Date(start + 1200).toISOString(),
  })
  assert.deepEqual(inRange.map(event => event.kind), ['login_ok'])
  const appEvents = await api.tActivity({ studentId: Elif, category: 'messages' })
  assert.deepEqual(appEvents.map(({ kind, peer_id, source }) => [kind, peer_id, source]), [['profile', Elif, 'app']])
  const failures = await api.tActivity({ studentId: Ali, category: 'failures' })
  assert.deepEqual(failures, loginEvents.slice(0, 6))
  // Rastgele kimlikler ya da zaman damgasının rakamları PIN ile tesadüfen eşleşebilir.
  const payload = JSON.stringify((await api.tActivity({})).map(e => {
    assert.ok(!Object.keys(e).some(k => /pin|pass|token|secret/i.test(k)))
    return [e.kind, e.detail, e.student_name, e.peer_name]
  }))
  for (const secret of [pin, '70717', token]) assert.equal(payload.includes(secret), false)
  t.mock.timers.tick(600e3)
  const next = await login(Ali)
  t.mock.timers.tick(1200)
  await api.studentLogout(next)
  t.mock.timers.tick(1200)
  await api.tResetPin(Ali)
  assert.deepEqual((await api.tActivity({ studentId: Ali, category: 'login' })).slice(0, 3).map(e => e.kind), [
    'pin_reset', 'logout', 'login_ok',
  ])
})

test('arkadaş hareketleri yalnız profil ziyaretidir ve silinen hesabın ardından sahibinde kalır', async () => {
  const { Ali, Elif, Ayşe } = await demo()
  const [ali, elif, ayse] = [await login(Ali), await login(Elif), await login(Ayşe)]
  await api.activity(ali, 'profile', undefined, Elif)
  await api.activity(elif, 'profile', undefined, Ali)
  await api.activity(ayse, 'profile', undefined, Ali)
  await fails(api.activity(ali, 'profile'), 'ETKINLIK_GECERSIZ')
  await fails(api.activity(ali, 'profile', undefined, Ali), 'ARKADAS_YOK')
  await api.teacherLogin('', '')
  const filter = { studentId: Ali, peerId: Elif, category: 'messages' }
  const rows = await api.tActivity(filter)
  assert.equal(rows.length, 2)
  assert.ok(rows.every(row => row.kind === 'profile' && row.source === 'app'))
  assert.deepEqual(Object.keys(rows[0]).sort(),
    ['at', 'cursor', 'detail', 'id', 'kind', 'peer_id', 'peer_name', 'source', 'student_id', 'student_name'])
  assert.equal((await api.tActivity({ category: 'messages' })).length, 3)
  await api.tDeleteStudent(Elif)
  assert.equal((await api.tActivity(filter)).length, 2)
  assert.ok((await api.tActivity({ studentId: Elif })).some(e => e.kind === 'login_ok'))
})

test('diğer taraf süzgeci yalnız iki hesaplı hareketleri iki yönde bulur', async () => {
  const { Ali, Elif } = await demo()
  const ali = await login(Ali)
  const elif = await login(Elif)
  await api.activity(elif, 'question', '1')
  await api.activity(ali, 'profile', undefined, Elif)
  await api.activity(elif, 'profile', undefined, Ali)
  await api.teacherLogin('', '')
  const rows = await api.tActivity({ peerId: Elif })
  assert.equal(rows.length, 2)
  assert.ok(rows.every(event => event.kind === 'profile'))
  assert.deepEqual(new Set(rows.map(event => event.student_id)), new Set([Ali, Elif]))
  assert.deepEqual(await api.tActivity({ peerId: Elif, category: 'homework' }), [])
  assert.ok((await api.tActivity({ studentId: Elif })).some(event => event.kind === 'question'))
})

test('eski yazışma ve sohbet hareketleri tarayıcıdan silinir, profil ziyareti ve diğer hareketler kalır', async () => {
  const { Ali, Elif } = await demo()
  const ali = await login(Ali)
  await api.activity(ali, 'profile', undefined, Elif)
  await api.activity(ali, 'question', '1')
  const saved = JSON.parse(data.get(key))
  saved.immediateMessages = true
  saved.messages = [{ id: 'm', client_id: 'c', sender_id: Ali, recipient_id: Elif, text: 'Özel yazışma', note: null,
    status: 'approved', created_at: Date.now(), delivered_at: Date.now(), read_at: null, expires_at: Date.now() + 86400e3 }]
  const visit = saved.events.find(event => event.kind === 'profile')
  for (const kind of ['conversation', 'message_sent', 'message_read'])
    saved.events.push({ ...visit, id: 'eski-' + kind, kind, text: 'Özel yazışma', note: 'merhaba', read_at: visit.at })
  data.set(key, JSON.stringify(saved))
  await api.teacherLogin('', '')
  const all = await api.tActivity({})
  assert.deepEqual(all.map(event => event.kind).sort(), ['login_ok', 'profile', 'question'])
  assert.deepEqual((await api.tActivity({ category: 'messages' })).map(event => event.kind), ['profile'])
  assert.deepEqual(await api.tActivity({ category: 'correspondence' }), [])
  assert.doesNotMatch(data.get(key), /Özel yazışma|merhaba|"messages"|immediateMessages|message_sent|conversation/)
  assert.equal((await api.home(ali)).me.id, Ali) // öğrencinin oturumu sürer
})

test('aynı zamanlı 101 hareket: değişmeyen imleç, eksiksiz 50 + 50 + 1 ve 30 günlük saklama', async t => {
  const { Ali } = await demo()
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const token = await login(Ali)
  for (let index = 0; index < 101; index++) await api.activity(token, 'question', String(index + 1))
  await api.teacherLogin('', '')
  const filter = { category: 'homework' }
  const first = await api.tActivity(filter)
  const second = await api.tActivity({ ...filter, before: first.at(-1).id })
  const third = await api.tActivity({ ...filter, before: second.at(-1).id })
  assert.deepEqual([first.length, second.length, third.length], [50, 50, 1])
  assert.equal(new Set([...first, ...second, ...third].map(event => event.id)).size, 101)
  assert.deepEqual(await api.tActivity({ ...filter, before: third[0].id }), [])
  assert.deepEqual(await api.tActivity({ ...filter, before: 'yok' }), [])
  const db = JSON.parse(data.get(key))
  db.events = db.events.filter(e => e.id !== first.at(-1).id)
  data.set(key, JSON.stringify(db))
  assert.deepEqual(await api.tActivity({ ...filter, before: first.at(-1).cursor }), second)
  t.mock.timers.tick(30 * 86400e3)
  assert.deepEqual(await api.tActivity({}), [])
  assert.deepEqual(JSON.parse(data.get(key)).events, [])
})

test('canlı sözleşme: öğrenci anonim, öğretmen oturumlu, şifresiz öğrenci seçimi ve giriş kodları', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    const auth = request.headers.get('Authorization')
    if (url.pathname === '/auth/v1/token') return Response.json({
      access_token: 'ogretmen', refresh_token: 'r', expires_in: 3600, token_type: 'bearer', user: { id: 'ogrt' },
    })
    if (url.pathname === '/auth/v1/logout') return new Response(null, { status: 204 })
    if (url.pathname === '/rest/v1/classes') return Response.json({ id: 'sinif' })
    if (url.pathname === '/rest/v1/students') {
      calls.push(['students', Object.fromEntries(url.searchParams), auth])
      return Response.json([{ id: 'ali', display_name: 'Ali', grade: 3 }])
    }
    calls.push([url.pathname.split('/').at(-1), await request.json(), auth])
    if (url.pathname.endsWith('student_login')) return Response.json({ code: 'KILITLI', message: 'KILITLI' }, { status: 429 })
    return Response.json([])
  })
  const live = makeSupabaseApi('https://test.invalid', 'anon', 'TEST')
  await live.teacherLogin('ogretmen@example.test', 'örnek')
  await fails(live.login('TEST', 'ali', '20413'), 'KILITLI')
  await live.activity('T', 'profile', undefined, 'elif')
  await live.tActivity({})
  await live.tActivity({ studentId: 'ali', peerId: 'elif', category: 'messages', from: 'A', until: 'B', before: '123' })
  assert.deepEqual(await live.tActivityStudents(), [{ id: 'ali', display_name: 'Ali', grade: 3 }])
  await live.teacherLogout()
  const eventId = calls.find(([fn]) => fn === 'student_activity')[1].p_event_id
  assert.match(eventId, /^[0-9a-f-]{36}$/)
  assert.deepEqual(calls, [
    ['student_login', { p_class_code: 'TEST', p_student_id: 'ali', p_pin: '20413' }, 'Bearer anon'],
    ['student_activity', { p_event_id: eventId, p_token: 'T', p_kind: 'profile', p_detail: null, p_peer_id: 'elif' }, 'Bearer anon'],
    ['teacher_activity', { p_class_id: 'sinif', p_student_id: null, p_peer_id: null, p_category: null, p_from: null, p_until: null, p_before: null }, 'Bearer ogretmen'],
    ['teacher_activity', { p_class_id: 'sinif', p_student_id: 'ali', p_peer_id: 'elif', p_category: 'messages', p_from: 'A', p_until: 'B', p_before: '123' }, 'Bearer ogretmen'],
    ['students', { select: 'id,display_name,grade', class_id: 'eq.sinif', order: 'grade.asc,display_name.asc' }, 'Bearer ogretmen'],
  ])
})

test('Kenan ilk pozuyla rafta, önceki sahip pozu tekrar alırken yıldız ödemez', async t => {
  const pose = 'pose_goal_yildiz'
  const jersey = 'clothes_jersey_yildiz'
  const { Ali } = await demo()
  const token = await login(Ali)
  const saved = JSON.parse(data.get(key))
  const student = saved.students.find(s => s.id === Ali)
  student.stars_bonus = 70
  student.equipped = { pose }
  saved.purchases.push({ student_id: Ali, item_id: pose }, { student_id: Ali, item_id: jersey })
  data.set(key, JSON.stringify(saved))
  const shop = await api.shop()
  assert.equal(shop.find(item => item.id === pose).price, 15)
  assert.equal(shop.find(item => item.id === jersey).price, 35)
  await api.buy(token, pose, 15)
  await api.equip(token, 'pose', null)
  await api.equip(token, 'clothes', jersey)
  await api.equip(token, 'pose', pose)
  const home = await api.home(token)
  assert.deepEqual(home.me.equipped, { clothes: jersey, pose })
  assert.equal(home.owned.filter(id => id === pose).length, 1)
  assert.equal(home.me.stars, 20)

  const calls = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init)
    const path = new URL(request.url).pathname
    if (path.endsWith('/shop_items')) return Response.json(shop.filter(i => [pose, jersey].includes(i.id)))
    calls.push([path.split('/').at(-1), await request.json()])
    return Response.json(null)
  })
  const live = makeSupabaseApi('https://test.invalid', 'anon', 'TEST')
  assert.deepEqual((await live.shop()).map(item => item.id).sort(), [jersey, pose])
  await live.buy('T', pose, 15)
  await live.buy('T', 'pose_side', 0)
  await live.equip('T', 'pose', pose)
  await live.equipTogether('T', 'pose', pose, ['held'], { held: 'held_kite' })
  assert.deepEqual(calls, [
    ['buy_item', { p_token: 'T', p_item_id: pose, p_expected_price: 15 }],
    ['buy_item', { p_token: 'T', p_item_id: 'pose_side', p_expected_price: 0 }],
    ['equip_item', { p_token: 'T', p_item_id: pose, p_slot: 'pose' }],
    ['equip_together', { p_token: 'T', p_item_id: pose, p_slot: 'pose', p_clear: ['held'], p_expected: { held: 'held_kite' } }],
  ])
})

test('önceden ücretsiz alınan ve kayıtlı görünen ürünler bakiyeyi bozmaz, yeni seçim yalnız onaylanan fiyattan düşer', async () => {
  const { Ali } = await demo()
  const token = await login(Ali)
  const saved = JSON.parse(data.get(key))
  const st = saved.students.find(s => s.id === Ali)
  st.stars_bonus = 55
  st.equipped = { hair: 'hair_bob', face: 'hair_fringe' }
  saved.purchases.push({ student_id: Ali, item_id: 'clothes_hoodie' },
    { student_id: Ali, item_id: 'pet_frog', price_paid: 3 })
  data.set(key, JSON.stringify(saved))
  const before = await api.home(token)
  assert.equal(before.me.stars, 52)
  assert.equal(before.owned.includes('hair_bob'), true)
  assert.equal(before.owned.includes('hair_short'), false)
  assert.equal(before.owned.includes('hair_fringe'), false)
  await api.buy(token, 'clothes_hoodie', 10)
  await fails(api.buy(token, 'hair_short', 0), 'FIYAT_DEGISTI')
  await fails(api.buy(token, 'hair_short', 15), 'FIYAT_DEGISTI')
  await fails(api.buy(token, 'hair_short', null), 'FIYAT_DEGISTI')
  assert.equal((await api.home(token)).me.stars, 52)
  await api.buy(token, 'hair_short', 5)
  await api.equip(token, 'hair', 'hair_short')
  await api.buy(token, 'hair_short', 5)
  await api.buy(token, 'clothes_jersey_vlahovic', 35)
  await api.equip(token, 'clothes', 'clothes_jersey_vlahovic')
  await api.equip(token, 'hair', 'hair_bob')
  await fails(api.buy(token, 'pose_goal_yildiz', 15), 'YETERSIZ_YILDIZ')
  const after = await api.home(token)
  assert.equal(after.me.stars, 12)
  assert.equal(after.me.equipped.hair, 'hair_bob')
  assert.equal(after.me.equipped.clothes, 'clothes_jersey_vlahovic')
  assert.deepEqual(JSON.parse(data.get(key)).purchases.filter(p => p.student_id === Ali && p.item_id === 'hair_short')
    .map(p => p.price_paid), [5])
})

test('kesintide hareket ve çıkış güvenle yinelenir, yetki reddi ve şifre denemesi yinelenmez', async t => {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const req = new Request(input, init)
    const fn = new URL(req.url).pathname.split('/').at(-1)
    const data = await req.json()
    requests.push([fn, data])
    if (data.p_kind === 'avatar') return Response.json({ message: 'OTURUM_YOK' }, { status: 403 })
    if (fn === 'student_login' || requests.filter(([name]) => name === fn).length === 1)
      return Response.json({ message: 'geçici kesinti' }, { status: 503 })
    return Response.json(null)
  })
  const client = makeSupabaseApi('https://test.invalid', 'anon', 'TEST')
  await client.activity('oturum', 'home')
  await client.studentLogout('oturum')
  await fails(client.activity('oturum', 'avatar'), 'OTURUM_YOK')
  await fails(client.login('T', 'ogrenci', '20413'), 'geçici kesinti')
  assert.deepEqual(requests.map(([fn]) => fn),
    ['student_activity', 'student_activity', 'student_logout', 'student_logout', 'student_activity', 'student_login'])
  assert.deepEqual(requests[1][1], requests[0][1])
  assert.deepEqual(requests[3][1], requests[2][1])
})


test('özel oyuncu listesi ve PIN yalnız öğretmen oturumunda, gerçek öğrenci girişi anonim', async t => {
  const students = ['3-test', '4-test', 'normal'].map((id, i) => ({
    id, display_name: 'Aynı Ad', grade: i === 0 ? 3 : 4, pin: '83752',
  }))
  const privateList = students.slice(0, 2).map(({ id, grade }) => ({ id, grade, is_test: true }))
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init)
    const route = new URL(request.url).pathname
    const auth = request.headers.get('Authorization')
    if (route === '/auth/v1/token') return Response.json({
      access_token: 'ogretmen', refresh_token: 'r', expires_in: 3600, token_type: 'bearer', user: { id: 'ogrt' },
    })
    if (route === '/auth/v1/logout') return new Response(null, { status: 204 })
    if (route.endsWith('/roster')) {
      assert.equal(auth, 'Bearer anon')
      return Response.json({ class: { name: 'Deneme' }, students: [{ id: 'normal' }] })
    }
    if (route.endsWith('/student_login')) {
      assert.equal(auth, 'Bearer anon')
      const { p_student_id: id } = await request.json()
      return Response.json(id === 'normal' ? { token: 'S' } : { code: 'PIN_HATALI' })
    }
    assert.equal(auth, 'Bearer ogretmen')
    if (route.endsWith('/teacher_test_profiles')) return Response.json(privateList)
    if (route.endsWith('/teacher_test_login')) {
      const { p_class_code, p_student_id: id, p_pin } = await request.json()
      assert.equal(p_class_code, 'TEST')
      if (p_pin !== '4582') return Response.json({ code: 'PIN_HATALI' })
      const profile = { me: { id }, owned: [] }
      return Response.json({ test_profile: profile, snapshot: { home: profile }, prizes: { winners: [] } })
    }
    if (route === '/rest/v1/classes') return Response.json({ id: 'sinif' })
    if (route === '/rest/v1/students') return Response.json(students)
    if (route.endsWith('/teacher_star_balances')) return Response.json([{ student_id: 'normal', stars: 7 }])
    throw Error('Beklenmeyen çağrı')
  })
  const client = makeSupabaseApi('https://test.invalid', 'anon', 'TEST')
  await client.teacherLogin('ogretmen@example.test', 'örnek')
  try {
    assert.deepEqual((await client.roster('TEST')).students, [{ id: 'normal' }])
    assert.deepEqual(await client.tTestProfiles(), privateList)
    assert.deepEqual(await client.tStudents(), [{ ...students[2], stars: 7 }])
    for (const id of ['3-test', '4-test']) {
      await assert.rejects(client.login('TEST', id, '4582'), /PIN_HATALI/)
      await assert.rejects(client.tTestLogin(id, 'hatalı'), /PIN_HATALI/)
      const { snapshot, prizes } = await client.tTestLogin(id, '4582')
      assert.equal(snapshot.home.me.id, id)
      assert.deepEqual(prizes.winners, [])
    }
    assert.equal(await client.login('TEST', 'normal', '83752'), 'S')
  } finally { await client.teacherLogout() }
})
