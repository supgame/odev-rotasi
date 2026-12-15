import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const data = new Map()
const key = 'odevrotasi_demo_v1'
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
const send = (text) => ({ id: crypto.randomUUID(), text })

test('hesap hareketleri öğretmenle sınırlı, giriş denemeleri ayrıntılı, PIN ve token kayıtta yok', async t => {
  const { Ali, Elif } = await demo()
  await fails(api.tActivity({}), 'YETKISIZ')
  await fails(api.tActivityStudents(), 'YETKISIZ')
  const start = Date.now()
  t.mock.timers.enable({ apis: ['Date'], now: start })
  const token = await api.login('DOGANLI', Ali, '4682')
  t.mock.timers.tick(1200)
  for (let attempt = 0; attempt < 5; attempt++) {
    await fails(api.login('DOGANLI', Ali, '7717'), attempt === 4 ? 'KILITLI' : 'PIN_HATALI')
    t.mock.timers.tick(1200)
  }
  await fails(api.login('DOGANLI', Ali, '4682'), 'KILITLI')
  await fails(api.activity(token, 'login_ok'), 'ETKINLIK_GECERSIZ')
  await fails(api.activity(token, 'home', '4682'), 'ETKINLIK_GECERSIZ')
  await fails(api.activity('yanlış', 'home'), 'OTURUM_YOK')
  await fails(api.activity(token, 'profile', undefined, 'başka sınıf'), 'ARKADAS_YOK')
  await fails(api.activity(token, 'conversation'), 'ETKINLIK_GECERSIZ')
  await fails(api.activity(token, 'question', 'PIN: 4682'), 'ETKINLIK_GECERSIZ')
  await api.activity(token, 'profile', undefined, Elif)
  await api.teacherLogin('', '')
  const names = await api.tActivityStudents()
  assert.deepEqual(Object.keys(names.find(s => s.id === Ali)).sort(), ['display_name', 'grade', 'id'])
  const loginEvents = await api.tActivity({ studentId: Ali, category: 'login' })
  assert.deepEqual(loginEvents.map(event => event.kind), [
    'login_locked', 'login_failed', 'login_failed', 'login_failed', 'login_failed', 'login_failed', 'login_first',
  ])
  assert.equal(loginEvents[1].detail, 'KILITLI')
  assert.equal(loginEvents[0].student_name, 'Ali')
  assert.ok(loginEvents.every(e => e.source === 'server'))
  const inRange = await api.tActivity({
    studentId: Ali, category: 'login', from: new Date(start).toISOString(), until: new Date(start + 1200).toISOString(),
  })
  assert.deepEqual(inRange.map(event => event.kind), ['login_first'])
  const appEvents = await api.tActivity({ studentId: Elif, category: 'messages' })
  assert.deepEqual(appEvents.map(({ kind, peer_id, source }) => [kind, peer_id, source]), [['profile', Elif, 'app']])
  const failures = await api.tActivity({ studentId: Ali, category: 'failures' })
  assert.deepEqual(failures, loginEvents.slice(0, 6))
  // Rastgele kimlikler ya da zaman damgasının rakamları PIN ile tesadüfen eşleşebilir.
  const payload = JSON.stringify((await api.tActivity({})).map(e => {
    assert.ok(!Object.keys(e).some(k => /pin|pass|token|secret/i.test(k)))
    return [e.kind, e.detail, e.note, e.text, e.student_name, e.peer_name]
  }))
  for (const secret of ['4682', '7717', token]) assert.equal(payload.includes(secret), false)
  t.mock.timers.tick(600e3)
  const next = await api.login('DOGANLI', Ali, '4682')
  t.mock.timers.tick(1200)
  await api.studentLogout(next)
  t.mock.timers.tick(1200)
  await api.tResetPin(Ali)
  assert.deepEqual((await api.tActivity({ studentId: Ali, category: 'login' })).slice(0, 3).map(e => e.kind), [
    'pin_reset', 'logout', 'login_ok',
  ])
})

test('iki yönün mesajı ve okuma saati görünür, öğretmen incelemesi okundu durumunu değiştirmez', async t => {
  const { Ali, Elif, Ayşe } = await demo()
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const ali = await api.login('DOGANLI', Ali, '1234')
  const elif = await api.login('DOGANLI', Elif, '5678')
  const ayse = await api.login('DOGANLI', Ayşe, '5731')
  const body = 'Selam!  👋\n' + 'Uzun mesajı koru. '.repeat(25).trimEnd()
  const input = send(body)
  const sent = await api.sendMessage(ali, Elif, input)
  assert.deepEqual(await api.sendMessage(ali, Elif, input), sent)
  t.mock.timers.tick(1000)
  await api.sendMessage(elif, Ali, { id: crypto.randomUUID(), note: 'merhaba' })
  await api.sendMessage(ayse, Ali, send('Ayrı yazışma'))
  await api.teacherLogin('', '')
  const filter = { studentId: Ali, peerId: Elif, category: 'messages' }
  const rows = await api.tActivity(filter)
  assert.deepEqual(rows.map(({ kind, student_id, peer_id, text, note, read_at }) => [kind, student_id, peer_id, text, note, read_at]), [
    ['message_sent', Elif, Ali, null, 'merhaba', null],
    ['message_sent', Ali, Elif, body, null, null],
  ])
  assert.deepEqual(await api.messageCounts(elif), { [Ali]: 1 })
  t.mock.timers.tick(1000)
  await api.readMessages(elif, Ali, [sent.id])
  await api.readMessages(elif, Ali, [sent.id]) // yalnız ilk görünür okuma
  const now = new Date().toISOString()
  const [read, , original] = await api.tActivity(filter)
  assert.deepEqual([read.kind, read.student_id, read.peer_id, read.at, read.read_at, read.text], ['message_read', Elif, Ali, now, now, body])
  assert.equal(original.read_at, now)
  assert.equal((await api.tActivity(filter)).length, 3)
  const conversation = await api.tActivity({ ...filter, category: 'correspondence' })
  assert.equal(conversation.length, 2)
  assert.equal(conversation[1].read_at, now)
  assert.deepEqual(conversation.map(e => e.kind), ['message_sent', 'message_sent'])
  await api.tDeleteStudent(Elif)
  assert.deepEqual(await api.tActivity(filter), [])
  assert.ok((await api.tActivity({ studentId: Elif })).some(e => e.kind === 'login_first'))
})

test('diğer taraf süzgeci yalnız iki hesaplı hareketleri iki yönde bulur', async () => {
  const { Ali, Elif } = await demo()
  const ali = await api.login('DOGANLI', Ali, '1234')
  const elif = await api.login('DOGANLI', Elif, '5678')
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

test('mesaj silinirken daha yeni okuma ve eski bekleyen mesajın teslim kayıtları kendi süresi kadar yaşar', async t => {
  const { Ali, Elif } = await demo()
  const start = Date.now()
  const retention = 30 * 86400e3
  t.mock.timers.enable({ apis: ['Date'], now: start })
  const ali = await api.login('DOGANLI', Ali, '1234')
  const elif = await api.login('DOGANLI', Elif, '5678')
  const noted = await api.sendMessage(ali, Elif, { id: crypto.randomUUID(), note: 'merhaba' })

  const saved = JSON.parse(data.get(key))
  delete saved.immediateMessages
  saved.messages.push({
    ...saved.messages[0], id: 'eski-bekleyen', client_id: crypto.randomUUID(), text: 'Artık silinmesi gereken metin',
    note: null, status: 'pending', delivered_at: null,
  })
  data.set(key, JSON.stringify(saved))

  t.mock.timers.tick(1000)
  await api.readMessages(elif, Ali, [noted.id])
  // Bu ilk erişim eski bekleyen mesajı uygun alıcısına teslim eder.
  const readAt = new Date(start + 1000).toISOString()
  t.mock.timers.tick(1000)
  await api.readMessages(elif, Ali, ['eski-bekleyen'])
  const laterReadAt = new Date(start + 2000).toISOString()
  await api.teacherLogin('', '')
  const filter = { studentId: Ali, peerId: Elif, category: 'messages' }
  const before = await api.tActivity(filter)
  assert.equal(before.length, 4)
  assert.equal(before.find(row => row.id === 'sent:eski-bekleyen').at, readAt)
  assert.equal(before.find(row => row.id === 'read:eski-bekleyen').text, 'Artık silinmesi gereken metin')

  t.mock.timers.tick(retention - 2000)
  assert.deepEqual(await api.messages(elif, Ali), { messages: [], wait_ms: 0, wait_message_id: null })
  const after = await api.tActivity(filter)
  assert.deepEqual(after.map(row => row.id).sort(), ['read:' + noted.id, 'read:eski-bekleyen', 'sent:eski-bekleyen'].sort())
  assert.ok(after.every(row => row.text === null && row.note === null))
  assert.deepEqual(after.map(row => [row.kind, row.at, row.student_name, row.peer_name, row.read_at]).sort(), [
    ['message_read', readAt, 'Elif', 'Ali', readAt],
    ['message_read', laterReadAt, 'Elif', 'Ali', laterReadAt],
    ['message_sent', readAt, 'Ali', 'Elif', null],
  ].sort())
  assert.deepEqual(JSON.parse(data.get(key)).messages, [])
  assert.doesNotMatch(data.get(key), /Artık silinmesi gereken metin|merhaba/)
  assert.deepEqual(await api.tActivity(filter), after)

  t.mock.timers.tick(1000)
  assert.deepEqual((await api.tActivity(filter)).map(row => row.id), ['read:eski-bekleyen'])
  t.mock.timers.tick(1000)
  assert.deepEqual(await api.tActivity(filter), [])
  assert.deepEqual(JSON.parse(data.get(key)).events, [])
})

test('aynı zamanlı 101 hareket: değişmeyen imleç, eksiksiz 50 + 50 + 1 ve 30 günlük saklama', async t => {
  const { Ali } = await demo()
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const token = await api.login('DOGANLI', Ali, '1234')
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
  await fails(live.login('TEST', 'ali', '0000'), 'KILITLI')
  await live.activity('T', 'profile', undefined, 'elif')
  await live.tActivity({})
  await live.tActivity({ studentId: 'ali', peerId: 'elif', category: 'messages', from: 'A', until: 'B', before: '123' })
  assert.deepEqual(await live.tActivityStudents(), [{ id: 'ali', display_name: 'Ali', grade: 3 }])
  await live.teacherLogout()
  const eventId = calls.find(([fn]) => fn === 'student_activity')[1].p_event_id
  assert.match(eventId, /^[0-9a-f-]{36}$/)
  assert.deepEqual(calls, [
    ['student_login', { p_class_code: 'TEST', p_student_id: 'ali', p_pin: '0000' }, 'Bearer anon'],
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
  const token = await api.login('DOGANLI', Ali, '1234')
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
  const token = await api.login('DOGANLI', Ali, '1234')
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
  await fails(client.login('T', 'ogrenci', '1111'), 'geçici kesinti')
  assert.deepEqual(requests.map(([fn]) => fn),
    ['student_activity', 'student_activity', 'student_logout', 'student_logout', 'student_activity', 'student_login'])
  assert.deepEqual(requests[1][1], requests[0][1])
  assert.deepEqual(requests[3][1], requests[2][1])
})
