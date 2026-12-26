import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'vite'
import { makeSupabaseApi } from '../src/data/supabaseApi.ts'

const entryId = 'onizleme-test-entry'
const [bundle] = await build({
  configFile: false,
  envFile: false,
  logLevel: 'error',
  plugins: [{
    name: entryId,
    resolveId(id) { if (id.endsWith(entryId)) return entryId },
    load(id) {
      if (id === entryId) return [
        "export { assignmentSnapshot, assignmentStatus, nextAssignmentChange } from '/src/teacher/assignmentPreview.ts'",
        "export { mockApi } from '/src/data/mock.ts'",
        "export { makePreviewApi } from '/src/data/preview.ts'",
      ].join('\n')
    },
  }],
  build: {
    write: false,
    lib: { entry: entryId, formats: ['es'] },
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
const entry = bundle.output.find(output => output.type === 'chunk')
const moduleCode = entry.code + '\n//# sourceURL=onizleme-test-bundle.js'
const { mockApi, makePreviewApi, assignmentSnapshot, assignmentStatus, nextAssignmentChange } = await import('data:text/javascript;base64,' + Buffer.from(moduleCode).toString('base64'))

const PREVIEW = 'preview'
const REAL = 'example-real-token'
const now = Date.now()
const at = hour => new Date(now + hour * 3600e3).toISOString()
const question = { id: 'q', type: 'mc', text: '2 + 2?', options: ['3', '4'], answer: 1, explanation: '2 + 2 = 4.' }
const assignment = { id: 'open', grade: 3, title: 'Ortak test', opens_at: at(-2), closes_at: at(1), questions: [question] }
const task = { id: 'assigned', title: 'Bireysel test', instruction: 'Oku.', kind: 'audio', closes_at: at(1), submitted_at: null }
const equipped = { clothes: 'clothes_jersey_icardi' }
const student = { id: 'student', display_name: 'Örnek', animal: 'none', grade: 3, stars: 20, equipped, gender: null }
const peer = { id: 'peer', display_name: 'Arkadaş', animal: 'none', equipped: {}, gender: null }
const { answer: _answer, explanation: _explanation, ...studentQuestion } = question
const openHome = {
  me: student,
  owned: [equipped.clothes],
  assignment: { id: assignment.id, title: assignment.title, closes_at: assignment.closes_at, questions: [studentQuestion] },
  my_result: null,
  past: [],
  classmates: [peer],
  goal: { target: 100, reward: 'Birlikte oyun', current: 40 },
}
const catalog = [
  { id: equipped.clothes, slot: 'clothes', name: 'Forma', price: 20 },
  { id: 'held_kite', slot: 'held', name: 'Uçurtma', price: 10 },
  { id: 'hat_cap_blue', slot: 'hat', name: 'Şapka', price: 30 },
]
const success = {
  correct: 1, total: 1, stars_earned: 11,
  items: [{ id: 'q', given: 1, answer: 1, ok: true, explanation: question.explanation }],
}

function replaceGlobal(t, key, descriptor) {
  const original = Object.getOwnPropertyDescriptor(globalThis, key)
  Object.defineProperty(globalThis, key, { configurable: true, ...descriptor })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, key, original)
    else delete globalThis[key]
  })
}

function seedDemo(t, overrides = {}) {
  const recipient = { student_id: student.id, submitted_at: null, expires_at: null }
  const { stars: _stars, ...mockStudent } = student
  const seed = {
    cls: { name: 'Örnek Sınıf', code: 'TEST', goal_target: 100, goal_reward: 'Birlikte oyun' },
    students: [
      { ...mockStudent, pin: '24681', stars_bonus: 20 },
      { ...peer, pin: '35792', grade: 4, stars_bonus: 20 },
    ],
    assignments: [
      { ...assignment, id: 'closed', opens_at: at(-4), closes_at: at(-3) },
      { ...assignment, id: 'open-older', opens_at: at(-3) },
      assignment,
      { ...assignment, id: 'later', opens_at: at(4), closes_at: at(5) },
      { ...assignment, id: 'next', opens_at: at(2), closes_at: at(3) },
      { ...assignment, id: 'other-grade', grade: 4, opens_at: at(1), closes_at: at(2) },
    ],
    sessions: { [REAL]: student.id },
    fails: {},
    purchases: [{ student_id: student.id, item_id: equipped.clothes, price_paid: 0 }],
    submissions: [],
    teacher: true,
    tasks: [
      { ...task, recipients: [recipient, { ...recipient, student_id: peer.id }] },
      { ...task, id: 'submitted', recipients: [{ ...recipient, submitted_at: at(-1), expires_at: at(24) }] },
      { ...task, id: 'closed', closes_at: at(-1), recipients: [recipient] },
      { ...task, id: 'peers-only', recipients: [{ ...recipient, student_id: peer.id }] },
    ],
    ...overrides,
  }
  let value = JSON.stringify(seed)
  const writes = []
  replaceGlobal(t, 'localStorage', { value: {
    getItem: key => { assert.equal(key, 'odevrotasi_demo_v2'); return value },
    setItem: (key, data) => { assert.equal(key, 'odevrotasi_demo_v2'); value = data; writes.push(data) },
  } })
  return { seed, writes }
}

test('Demo yalnız öğretmene, sınıf öğrencisinin normal evini ve etkin görevlerini verir', async t => {
  const { writes } = seedDemo(t, { messages: [{
    id: 'expired-private-message', client_id: 'sample', sender_id: student.id, recipient_id: peer.id,
    status: 'approved', text: 'Örnek gizli mesaj', note: null, read_at: null,
    created_at: now - 31 * 86400e3, delivered_at: null, expires_at: now - 86400e3,
  }] })
  await assert.rejects(mockApi.tPreview('absent'), { message: 'YETKISIZ' })
  const view = await mockApi.tPreview(student.id)
  assert.deepEqual(view.home, openHome)
  assert.deepEqual(view.tasks, [task, { ...task, id: 'submitted', submitted_at: at(-1) }])
  assert.deepEqual(view.practice, assignment)
  assert.doesNotMatch(JSON.stringify(view), /24681|35792|example-real-token|expires_at|recipients|expired-private-message/)
  replaceGlobal(t, 'window', { value: new EventTarget() })
  const unsubscribe = mockApi.onTeacherSessionChange(id => assert.equal(id, 'demo'))
  unsubscribe()
  assert.equal((await mockApi.tStudents()).length, 2)
  assert.deepEqual(writes, [])
  assert.deepEqual(await mockApi.home(REAL), view.home)

  await mockApi.teacherLogout()
  await assert.rejects(mockApi.tPreview(student.id), { message: 'YETKISIZ' })
  await assert.rejects(mockApi.home(PREVIEW), { message: 'OTURUM_YOK' })
  assert.deepEqual(await mockApi.home(REAL), view.home)
})

test('Açık ödev yoksa sınıf seviyesindeki en yakın planlı ödev denemeye seçilir', async t => {
  const next = { ...assignment, id: 'next', opens_at: at(2), closes_at: at(3) }
  seedDemo(t, { assignments: [
    { ...next, id: 'grade-four-first', grade: 4, opens_at: at(0.5) },
    { ...next, id: 'later', opens_at: at(2.5) },
    next,
  ] })
  const snapshot = await mockApi.tPreview(student.id)
  assert.equal(snapshot.home.assignment, null)
  assert.equal(snapshot.home.next_opens_at, next.opens_at)
  assert.deepEqual(snapshot.practice, next)
  assert.deepEqual((await makePreviewApi(snapshot, catalog).home(PREVIEW)).assignment, null)
  const practice = makePreviewApi(snapshot, catalog, true)
  assert.deepEqual((await practice.home(PREVIEW)).assignment.questions, [studentQuestion])
  assert.equal((await practice.home(PREVIEW)).next_opens_at, undefined)
  assert.deepEqual(await practice.submit(PREVIEW, next.id, { q: 1 }), success)
})

test('deneme açıldıktan sonra süre dolsa da o kopyadaki çalışmalar tamamlanır', async t => {
  seedDemo(t)
  const copy = makePreviewApi(await mockApi.tPreview(student.id), catalog)
  t.mock.method(Date, 'now', () => now + 6 * 3600e3)
  assert.deepEqual(await copy.submit(PREVIEW, assignment.id, { q: 1 }), success)
  assert.equal((await copy.studentTasks(PREVIEW))[0].id, task.id)
  await copy.submitTask(PREVIEW, task.id, 'data:audio/webm;base64,AQID')
  const reopened = await mockApi.tPreview(student.id)
  assert.equal(reopened.home.assignment, null)
  assert.deepEqual(reopened.tasks, [])
})

test('Deneme geçmişteki sonucu korur ve yeni kopyada aynı ödevi çözmeye izin verir', async t => {
  seedDemo(t, {
    submissions: [{
      student_id: student.id, assignment_id: assignment.id, correct: 0, total: 1,
      stars_earned: 10, answers: { q: 0 }, source: 'online', created_at: at(-1),
    }],
  })
  const snapshot = await mockApi.tPreview(student.id)
  const normal = makePreviewApi(snapshot, catalog)
  await assert.rejects(normal.submit(PREVIEW, assignment.id, { q: 1 }), { message: 'ZATEN_GONDERILDI' })
  const practice = makePreviewApi(snapshot, catalog, true)
  assert.equal((await practice.home(PREVIEW)).my_result, null)
  await assert.rejects(practice.submit(PREVIEW, assignment.id, { q: 2 }), { message: 'CEVAP_GECERSIZ' })
  assert.deepEqual(await practice.submit(PREVIEW, assignment.id, { q: 1 }), success)
  await assert.rejects(practice.submit(PREVIEW, assignment.id, { q: 1 }), { message: 'ZATEN_GONDERILDI' })
  assert.equal((await practice.home(PREVIEW)).me.stars, snapshot.home.me.stars + 11)
  assert.equal((await practice.home(PREVIEW)).goal.current, snapshot.home.goal.current + 11)
  assert.equal((await mockApi.home(REAL)).my_result.correct, 0)
})

test('Önizleme kopyaları ağ, web depolama ve gerçek öğrenci kimliği olmadan çalışır', async t => {
  for (const key of ['fetch', 'localStorage', 'sessionStorage', 'indexedDB']) {
    replaceGlobal(t, key, { get: () => { throw new Error(key + ' çağrıldı') } })
  }
  const snapshot = structuredClone({ home: openHome, tasks: [task], practice: assignment })
  const items = structuredClone(catalog)
  const first = makePreviewApi(snapshot, items)
  const second = makePreviewApi(snapshot, items)
  snapshot.home.me.display_name = 'Girdi değişti'
  snapshot.practice.questions[0].answer = 0
  items[1].price = 500
  await assert.rejects(first.home(REAL), { message: 'OTURUM_YOK' })
  await assert.rejects(first.activity(REAL, 'homework_open'), { message: 'OTURUM_YOK' })
  await first.activity(PREVIEW, 'homework_open')
  await first.studentLogout(PREVIEW)
  const initial = await first.home(PREVIEW)
  assert.deepEqual(initial, openHome)
  initial.me.equipped.clothes = 'Bozuldu'
  initial.assignment.questions[0].options.push('5')
  const shop = await first.shop()
  shop[1].price = 1
  await assert.rejects(first.buy(PREVIEW, catalog[1].id, 1), { message: 'FIYAT_DEGISTI' })
  await assert.rejects(first.buy(PREVIEW, catalog[2].id, 30), { message: 'YETERSIZ_YILDIZ' })
  await assert.rejects(first.equip(PREVIEW, 'held', catalog[1].id), { message: 'ESYA_TAKILAMAZ' })
  await first.buy(PREVIEW, catalog[1].id, 10)
  await first.buy(PREVIEW, catalog[1].id, 10)
  await first.equipTogether(PREVIEW, 'held', catalog[1].id, ['clothes'], equipped)
  assert.deepEqual((await first.home(PREVIEW)).me.equipped, { held: catalog[1].id })
  await first.equip(PREVIEW, 'held', null)
  await first.setGender(PREVIEW, 'kiz')
  const result = await first.submit(PREVIEW, assignment.id, { q: 1 })
  assert.deepEqual(result, success)
  result.items[0].answer = 0
  const changed = await first.home(PREVIEW)
  assert.equal(changed.me.stars, 21)
  assert.equal(changed.me.gender, 'kiz')
  assert.deepEqual(changed.me.equipped, {})
  assert.deepEqual(changed.my_result, success)
  assert.deepEqual(changed.assignment.questions, [studentQuestion])
  assert.deepEqual(await second.home(PREVIEW), openHome)
})

test('Görev teslimi yalnız zamanı kaydeder, teslim yeni kopyaya taşınmaz ve mesaj yöntemi yoktur', async () => {
  const task = { id: 'assigned-pair', title: 'Öykü', instruction: 'Oku. Kim geldi?\n\nAli geldi.', kind: 'audio', closes_at: at(1), submitted_at: null }
  const snapshot = { home: openHome, tasks: [task], practice: assignment }
  const first = makePreviewApi(snapshot, catalog)
  const second = makePreviewApi(snapshot, catalog)
  const media = 'data:audio/webm;base64,YQ=='
  await assert.rejects(first.submitTask(PREVIEW, task.id, 'invalid'), { message: 'MEDYA_GECERSIZ' })
  await assert.rejects(first.submitTask(PREVIEW, 'another-task', media), { message: 'SET_KAPALI' })
  await assert.rejects(first.submitTask(PREVIEW, task.id, [media, 'broken']), { message: 'MEDYA_GECERSIZ' })
  await assert.rejects(first.submitTask(PREVIEW, task.id, media), { message: 'MEDYA_GECERSIZ' })
  await assert.rejects(first.submitTask(PREVIEW, task.id, [media, media, media]), { message: 'MEDYA_GECERSIZ' })
  assert.deepEqual(await first.studentTasks(PREVIEW), [task])
  await first.submitTask(PREVIEW, task.id, [media, 'data:audio/ogg;base64,Yg=='])
  await assert.rejects(first.submitTask(PREVIEW, task.id, media), { message: 'ZATEN_GONDERILDI' })
  const [submitted] = await first.studentTasks(PREVIEW)
  assert.ok(Number.isFinite(Date.parse(submitted.submitted_at)))
  assert.deepEqual({ ...submitted, submitted_at: null }, task)
  assert.deepEqual(await second.studentTasks(PREVIEW), [task])
  for (const name of ['messageCounts', 'messages', 'sendMessage', 'readMessages']) assert.equal(name in first, false)
})

test('Canlı önizleme yalnız öğretmen kimliğiyle sınıf ve öğrenci parametrelerini gönderir', async t => {
  const endpoint = 'https://test.invalid'
  const teacherToken = 'test-teacher-access-token'
  const snapshot = { home: openHome, tasks: [task], practice: assignment }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    assert.equal(url.origin, endpoint)
    calls.push(url.pathname)
    switch (url.pathname) {
      case '/auth/v1/token':
        return Response.json({
          access_token: teacherToken, refresh_token: 'test-refresh-token', expires_in: 3600,
          token_type: 'bearer', user: { id: 'teacher-id' },
        })
      case '/auth/v1/logout':
        return new Response(null, { status: 204 })
      case '/rest/v1/classes':
        assert.equal(request.headers.get('Authorization'), 'Bearer ' + teacherToken)
        assert.equal(url.searchParams.get('code'), 'eq.TEST')
        return Response.json({ id: 'class-id' })
      case '/rest/v1/rpc/teacher_student_preview':
        assert.equal(request.headers.get('Authorization'), 'Bearer ' + teacherToken)
        assert.deepEqual(await request.json(), { p_class_id: 'class-id', p_student_id: student.id })
        return Response.json(snapshot)
      default:
        assert.fail('Beklenmeyen ağ isteği: ' + url.pathname)
    }
  })
  const api = makeSupabaseApi(endpoint, 'anon-test-key', 'TEST')
  await api.teacherLogin('teacher@example.test', 'test-password')
  try {
    assert.deepEqual(await api.tPreview(student.id), snapshot)
    assert.deepEqual(calls, ['/auth/v1/token', '/rest/v1/classes', '/rest/v1/rpc/teacher_student_preview'])
  } finally {
    await api.teacherLogout()
  }
})

test('Ödev satırı açılışta denemeye açılır, kapanışta düğme kalkar', () => {
  const start = Date.parse(assignment.opens_at)
  const end = Date.parse(assignment.closes_at)
  assert.deepEqual([start - 1, start, end - 1, end].map(t => assignmentStatus(assignment, t)),
    ['Bekliyor', 'Açık', 'Açık', 'Kapandı'])
  assert.equal(nextAssignmentChange([], now), Infinity)
  assert.deepEqual([start - 1, start, end].map(t => nextAssignmentChange([assignment], t)), [start, end, Infinity])
})

test('Dene seçili ödevi öğrenci hesabı olmadan ve yeni bir kopyada açar', async () => {
  for (const grade of [3, 4]) {
    const record = { ...assignment, id: 'row-' + grade, grade, title: grade + '. sınıf denemesi' }
    const original = structuredClone(record)
    const snapshot = assignmentSnapshot(record)
    const client = makePreviewApi(snapshot, [])
    const home = await client.home(PREVIEW)
    assert.equal(home.me.grade, grade)
    assert.equal(home.assignment.id, record.id)
    assert.equal(home.assignment.title, record.title)
    assert.deepEqual(home.assignment.questions, [studentQuestion])
    assert.deepEqual(home.classmates, [])
    await assert.rejects(client.submit(PREVIEW, 'other', { q: 1 }), /SET_KAPALI/)
    await client.saveProgress(PREVIEW, record.id, { q: 1 })
    assert.equal((await client.submit(PREVIEW, record.id, { q: 1 })).correct, 1)
    assert.deepEqual(record, original)
    assert.deepEqual(await makePreviewApi(assignmentSnapshot(record), []).home(PREVIEW), home)
  }
})
