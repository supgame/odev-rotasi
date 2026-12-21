// Sohbet kaldırıldı: arayüzde, istemcide ve demo kaydında yolu kalmamalı. Şifreleri sistem verir.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import test, { after, before } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

// Örnek veri: gerçek öğrenci bilgisi değildir. Ağ istekleri taklittir, .env okunmaz.
const KEY = 'odevrotasi_demo_v1'
const data = new Map()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: {
  getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k),
} })
let vite, mockApi, makeSupabaseApi, makePreviewApi, activity, ERR, uuid, Classmates
before(async () => {
  vite = await createServer({ appType: 'custom', envFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null } })
  const load = path => vite.ssrLoadModule('/src/' + path)
  ;({ mockApi } = await load('data/mock.ts'))
  ;({ makeSupabaseApi } = await load('data/supabaseApi.ts'))
  ;({ makePreviewApi } = await load('data/preview.ts'))
  ;({ ERR } = await load('data/types.ts'))
  ;({ uuid } = await load('data/requestId.ts'))
  ;({ Classmates } = await load('student/Classmates.tsx'))
  activity = await load('data/activity.ts')
})
after(() => vite?.close())

const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
const fails = (promise, code) => assert.rejects(promise, error => error.message === code)
const db = () => JSON.parse(data.get(KEY))
const validPin = pin => /^[1-9][0-9]{4}$/.test(pin) && !/^(.)\1+$/.test(pin) &&
  !'01234567890'.includes(pin) && !'09876543210'.includes(pin)
const METHODS = ['messageCounts', 'messages', 'sendMessage', 'readMessages']

test('sohbet dosyaları, istekleri ve metinleri kaynakta yok', () => {
  for (const path of ['data/messages.ts', 'data/demoMessages.ts', 'data/outfit.ts', 'teacher/TeacherChat.tsx', 'teacher/TeacherChat.css',
    'teacher/chatModel.ts', 'student/OutfitCard.tsx', 'student/OutfitShare.tsx', 'student/OutfitShare.css', 'student/classmateMessages.ts'])
    assert.equal(existsSync(new URL('src/' + path, root)), false, path)
  const banned = /student_(?:message|send_|read_message)\w*|\b(?:messageCounts|sendMessage|readMessages|QUICK_NOTES|TeacherChat|OutfitShare|OutfitCard|DemoMessage|ClassmateMessage)\b|MESAJ_\w+|KOMBIN_\w+|ARKADAS_HAZIR_DEGIL|\.tchat|\.activity-message/
  for (const path of readdirSync(new URL('src/', root), { recursive: true })) {
    if (/\.(tsx?|css)$/.test(path)) assert.equal(banned.exec(read('src/' + path))?.[0], undefined, path)
  }
})

test('demo, canlı ve önizleme istemcisinde mesaj yöntemi yok', () => {
  const home = { me: { id: 'a' }, classmates: [], owned: [], goal: {} }
  const clients = [mockApi, makeSupabaseApi('https://test.invalid', 'anon', 'TEST'), makePreviewApi({ home, tasks: [], practice: null }, [])]
  for (const client of clients) for (const name of METHODS) assert.equal(name in client, false, name)
  assert.ok(Object.keys(ERR).every(code => !/MESAJ|KOMBIN|HAZIR_DEGIL/.test(code)))
  assert.ok(ERR.ARKADAS_YOK)
})

test('hareket sözlüğü: profil Arkadaşlar altında, sohbet türleri kaldırılmış', () => {
  assert.deepEqual(Object.keys(activity.ACTIVITY_GROUPS.messages), ['profile'])
  assert.equal(activity.ACTIVITY_CATEGORY_LABELS.messages, 'Arkadaşlar')
  assert.equal(activity.describeActivity('profile').category, 'messages')
  for (const kind of ['conversation', 'message_sent', 'message_read']) {
    assert.equal(activity.APP_ACTIVITY_KINDS.has(kind), false)
    assert.equal(activity.isRemovedActivity({ kind }), true)
  }
  for (const group of Object.values(activity.ACTIVITY_GROUPS))
    for (const [kind, label] of Object.entries(group)) {
      assert.equal(activity.isRemovedActivity({ kind }), false, kind)
      assert.doesNotMatch(label, /mesaj|sohbet/i)
    }
})

test('demo: örnek şifreler geçerli ve benzersiz, öğrenci kendi şifresini seçemez', async () => {
  data.clear()
  const { students } = await mockApi.roster('')
  assert.ok(students.every(student => student.has_pin === true && !('pin' in student)))
  const pins = db().students.map(student => student.pin)
  assert.ok(pins.every(validPin))
  assert.equal(new Set(pins).size, students.length)
  assert.deepEqual((await mockApi.tStudents()).map(student => student.pin), pins)
  for (const wrong of ['1234', '99998', '', pins[1]]) await fails(mockApi.login('', students[0].id, wrong), 'PIN_HATALI')
  assert.equal(db().students[0].pin, pins[0])
  assert.ok(await mockApi.login('', students[0].id, pins[0]))
})

test('demo: ekleme ve sıfırlama benzersiz yeni şifre verir, sıfırlama oturumu ve kilidi kapatır', async t => {
  data.clear()
  const { students: [ali, elif] } = await mockApi.roster('')
  const [old, taken] = db().students.map(student => student.pin)
  const token = await mockApi.login('', ali.id, old)
  const other = await mockApi.login('', elif.id, taken)
  for (let i = 0; i < 5; i++) await mockApi.login('', ali.id, '70717').catch(() => {})
  await fails(mockApi.login('', ali.id, old), 'KILITLI')
  // Sırayla: eski şifre, başkasının şifresi, tek rakamlı, ardışık, ters ardışık ve ilk uygun sayı.
  const draws = [old, taken, 77777, 34567, 76543, 50213].map(Number)
  const random = t.mock.method(crypto, 'getRandomValues', array => { array[0] = draws.length ? draws.shift() - 10000 : 1; return array })
  await mockApi.tResetPin(ali.id)
  random.mock.restore()
  assert.equal(db().students[0].pin, '50213')
  await fails(mockApi.home(token), 'OTURUM_YOK')
  assert.equal((await mockApi.home(other)).me.id, elif.id)
  await fails(mockApi.login('', ali.id, old), 'PIN_HATALI')
  assert.ok(await mockApi.login('', ali.id, '50213'))
  await mockApi.tAddStudent({ display_name: 'Yeni', grade: 3, gender: null })
  const pins = db().students.map(student => student.pin)
  assert.equal(pins.length, 11)
  assert.ok(pins.every(validPin))
  assert.equal(new Set(pins).size, 11)
  assert.ok(await mockApi.login('', db().students.at(-1).id, pins.at(-1)))
})

test('eski demo kaydı: yazışma silinir, eksik ve 4 haneli şifre bir kez yenilenir, diğer kayıtlar kalır', async () => {
  data.clear()
  const { students: [ali, elif, mert] } = await mockApi.roster('')
  const saved = db()
  saved.students[0].pin = '4682'
  saved.students[1].pin = null
  saved.students[2].stars_bonus = 25
  saved.sessions = { eski: ali.id, gecerli: mert.id }
  saved.purchases = [{ student_id: mert.id, item_id: 'pet_frog', price_paid: 3 }]
  saved.immediateMessages = true
  saved.messages = [{ id: 'm', text: 'Özel yazışma', outfit: { hat: 'hat_chef' } }]
  data.set(KEY, JSON.stringify(saved))
  const list = await mockApi.tStudents() // yalnız okuyan istek bile şifreyi kalıcı yapar
  assert.ok(list.every(student => validPin(student.pin)))
  assert.equal(new Set(list.map(student => student.pin)).size, 10)
  assert.deepEqual((await mockApi.tStudents()).map(student => student.pin), list.map(student => student.pin))
  assert.equal(list[2].pin, saved.students[2].pin)
  await fails(mockApi.home('eski'), 'OTURUM_YOK')
  const home = await mockApi.home('gecerli')
  assert.equal(home.me.stars, 22)
  assert.deepEqual(home.owned, ['pet_frog'])
  assert.ok(home.classmates.some(mate => mate.id === elif.id))
  assert.doesNotMatch(data.get(KEY), /Özel yazışma|"messages"|immediateMessages|hat_chef/)
  assert.deepEqual(db().assignments, saved.assignments)
})

test('arkadaş listesi: alfabetik, seçilmemiş öğrenci baş harfle, özel bilgi ve mesaj izi yok', () => {
  const mate = (id, display_name, extra) => ({ id, display_name, animal: 'none', equipped: {}, gender: null, ...extra })
  const classmates = [mate('z', 'Zeynep'), mate('c', 'Çınar'), mate('a', 'Ali')]
  const render = (list, locked = false) => renderToStaticMarkup(h(Classmates, { home: { me: { id: 'ben' }, classmates: list }, token: 'T', locked }))
  const html = render([...classmates, mate('e', 'Ela', { gender: 'kiz', grade: 4, stars: 77 })])
  assert.match(html, /Sınıf arkadaşların/)
  assert.deepEqual([...html.matchAll(/aria-label="([^"]+) profilini aç"/g)].map(match => match[1]), ['Ali', 'Çınar', 'Ela', 'Zeynep'])
  assert.doesNotMatch(html, /77|4\. sınıf|<dialog|[Mm]esaj|[Ss]ohbet|mate-badge/)
  assert.match(render([mate('e', 'Ela', { equipped: { hat: 'hat_chef' } })]), /class="avatar/)
  assert.equal(render([]), '')
  assert.equal(render(classmates, true).match(/disabled=""/g).length, 3)
})

test('istek kimliği geçerli uuid; eski mesaj geçişi tek kurulumda bir kez ve gerçek kayıttan önce', () => {
  assert.match(uuid(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  const migration = read('supabase/migrations/0031_sinif_mesajlari.sql').trim()
  const setup = read('supabase/KURULUM_TEK_SEFER.sql')
  assert.equal(setup.split(migration).length, 2)
  assert.ok(setup.indexOf(migration) < setup.indexOf('-- Gerçek sınıf kaydı'))
})
