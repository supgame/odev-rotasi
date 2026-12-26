// node --test scripts/birlikte-test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { build } from 'vite'
import { makeSupabaseApi } from '../src/data/supabaseApi.ts'

const [bundle] = await build({
  configFile: false, envFile: false, mode: 'test', logLevel: 'error',
  plugins: [{
    name: 'birlikte-test-entry',
    resolveId(id) { if (id.endsWith('birlikte-entry')) return 'birlikte-entry' },
    load(id) { if (id === 'birlikte-entry') return "export { mockApi } from '/src/data/mock.ts'" },
  }],
  build: { write: false, lib: { entry: 'birlikte-entry', formats: ['es'] }, rolldownOptions: { output: { codeSplitting: false } } },
})
const entry = bundle.output.find((output) => output.type === 'chunk')
const { mockApi } = await import('data:text/javascript;base64,' + Buffer.from(entry.code).toString('base64'))

const KEY = 'odevrotasi_demo_v2'
const TOKEN = 'me'
const JERSEY = 'clothes_jersey_icardi'
const HELD = 'held_kite'
const GOAL = 'pose_goal_icardi'
const HUG = 'pose_hug'
const HAT = 'hat_cap_blue'
const COLOR = 'ccolor_blue'
const HOODIE = 'clothes_hoodie'

function fixture(t, equipped, owned = [], { animal = '🐶', foreign = [], storageError = false } = {}) {
  const db = {
    cls: { name: 'Örnek', code: 'TEST' }, assignments: [], submissions: [], fails: {}, teacher: false,
    students: [
      { id: 'a', pin: '24681', animal, equipped },
      { id: 'b', pin: '35792', animal: 'fox', equipped: { hat: HAT } },
    ],
    sessions: { [TOKEN]: 'a' },
    purchases: [
      ...owned.map((item_id) => ({ student_id: 'a', item_id })),
      ...foreign.map((item_id) => ({ student_id: 'b', item_id })),
    ],
  }
  let stored = JSON.stringify(db)
  let writeCount = 0
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key) {
        assert.equal(key, KEY)
        return stored
      },
      setItem(key, json) {
        assert.equal(key, KEY)
        writeCount++
        if (storageError) throw new Error('QUOTA')
        stored = json
      },
    },
  })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else delete globalThis.localStorage
  })
  return {
    state: () => JSON.parse(stored),
    writes: () => writeCount,
  }
}

test('Bir çıkarma ve bir takma tek kayıt olur, görünümün diğer yuvaları ve alımlar korunur', async (t) => {
  const eq = { clothes: JERSEY, hat: HAT, ccolor: COLOR }
  const storage = fixture(t, eq, [HELD])
  const before = storage.state()
  await mockApi.equipTogether(TOKEN, 'held', HELD, ['clothes'], { hat: HAT, ccolor: COLOR, clothes: JERSEY })
  assert.equal(storage.writes(), 1)
  const after = storage.state()
  assert.deepEqual(after.students[0].equipped, { held: HELD, hat: HAT, ccolor: COLOR })
  assert.deepEqual(after.students[1], before.students[1])
  assert.deepEqual(after.purchases, before.purchases)
})

test('İki çakışma sıradan bağımsız ve tek kayıtla çözülür', async (t) => {
  const eq = { clothes: JERSEY, pose: HUG, hat: HAT, pet: 'pet_dog' }
  const storage = fixture(t, eq, [HELD])
  await mockApi.equipTogether(TOKEN, 'held', HELD, ['pose', 'clothes'], eq)
  assert.deepEqual(storage.state().students[0].equipped, { held: HELD, hat: HAT, pet: 'pet_dog' })
  assert.equal(storage.writes(), 1)
})

test('Forma kayıtlı kucak pozunu saklar, gol pozu normal kıyafeti saklar', async (t) => {
  await t.test('Forma', async (t) => {
    const eq = { held: HELD, pose: HUG, ccolor: COLOR }
    const storage = fixture(t, eq, [JERSEY])
    await mockApi.equipTogether(TOKEN, 'clothes', JERSEY, ['held'], eq)
    assert.deepEqual(storage.state().students[0].equipped, { clothes: JERSEY, pose: HUG, ccolor: COLOR })
  })
  await t.test('Gol', async (t) => {
    const eq = { held: HELD, clothes: HOODIE, ccolor: COLOR }
    const storage = fixture(t, eq, [GOAL])
    await mockApi.equipTogether(TOKEN, 'pose', GOAL, ['held'], eq)
    assert.deepEqual(storage.state().students[0].equipped, { pose: GOAL, clothes: HOODIE, ccolor: COLOR })
  })
})

test('Geçersiz, yabancı, sahipsiz, yanlış yuvalı veya eskimiş istekler hiçbir yazma yapmaz', async (t) => {
  const eq = { clothes: JERSEY, pose: HUG, hat: HAT, pet: 'pet_dog' }
  const storage = fixture(t, eq, [HELD, HAT, 'pose_shoulder'], { foreign: ['held_football'] })
  const clear = ['clothes', 'pose']
  const cases = [
    [['missing', 'held', HELD, clear, eq], 'OTURUM_YOK'],
    [[TOKEN, 'held', HELD, clear, { ...eq, hat: 'hat_tophat' }], 'GORUNUM_DEGISTI'],
    [[TOKEN, 'held', HELD, clear, null], 'GORUNUM_DEGISTI'],
    [[TOKEN, 'hat', HAT, clear, eq], 'YUVA_GECERSIZ'],
    [[TOKEN, 'held', HAT, clear, eq], 'ESYA_TAKILAMAZ'],
    [[TOKEN, 'held', 'held_football', clear, eq], 'ESYA_TAKILAMAZ'],
    [[TOKEN, 'held', 'held_book', clear, eq], 'ESYA_TAKILAMAZ'],
    [[TOKEN, 'held', 'held_fake', clear, eq], 'ESYA_TAKILAMAZ'],
    [[TOKEN, 'held', null, clear, eq], 'ESYA_TAKILAMAZ'],
    [[TOKEN, 'held', HELD, ['clothes'], eq], 'BIRLIKTE_GECERSIZ'],
    [[TOKEN, 'held', HELD, ['clothes', 'hat'], eq], 'BIRLIKTE_GECERSIZ'],
    [[TOKEN, 'held', HELD, ['clothes', 'held'], eq], 'BIRLIKTE_GECERSIZ'],
    [[TOKEN, 'held', HELD, ['clothes', 'clothes'], eq], 'BIRLIKTE_GECERSIZ'],
    [[TOKEN, 'held', HELD, [], eq], 'BIRLIKTE_GECERSIZ'],
    [[TOKEN, 'pose', 'pose_shoulder', ['clothes'], eq], 'BIRLIKTE_GECERSIZ'],
  ]
  for (const [args, error] of cases) {
    await assert.rejects(mockApi.equipTogether(...args), new RegExp(error))
  }
  assert.deepEqual(storage.state().students[0].equipped, eq)
  assert.equal(storage.writes(), 0)
})

test('Aynı görünümden başlayan ikinci istek ilk kaydı ezemez', async (t) => {
  const eq = { clothes: JERSEY }
  const storage = fixture(t, eq, [HELD, 'held_book'])
  const [first, second] = await Promise.allSettled([
    mockApi.equipTogether(TOKEN, 'held', HELD, ['clothes'], eq),
    mockApi.equipTogether(TOKEN, 'held', 'held_book', ['clothes'], eq),
  ])
  assert.equal(first.status, 'fulfilled')
  assert.equal(second.status, 'rejected')
  assert.match(second.reason.message, /GORUNUM_DEGISTI/)
  assert.equal(storage.writes(), 1)
  assert.deepEqual(storage.state().students[0].equipped, { held: HELD })
})

test('Depolama hatası eski görünümü korur ve istekten hata olarak döner', async (t) => {
  const eq = { clothes: JERSEY }
  const storage = fixture(t, eq, [HELD], { storageError: true })
  await assert.rejects(mockApi.equipTogether(TOKEN, 'held', HELD, ['clothes'], eq), /QUOTA/)
  assert.deepEqual(storage.state().students[0].equipped, eq)
  assert.equal(storage.writes(), 1)
})

test('Canlı adaptör beklenen görünümü ve çıkarılacak yuvaları tek anonim RPC ile gönderir', async (t) => {
  const eq = { clothes: JERSEY, pose: HUG }
  const requests = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init)
    assert.equal(request.url, 'https://test.invalid/rest/v1/rpc/equip_together')
    assert.equal(request.headers.get('authorization'), 'Bearer anon-test')
    const body = await request.json()
    requests.push(body)
    if (body.p_expected.pose === HUG) return new Response(null, { status: 204 })
    return Response.json({ code: 'P0001', message: 'GORUNUM_DEGISTI' }, { status: 400 })
  })
  const api = makeSupabaseApi('https://test.invalid', 'anon-test', 'TEST')
  await api.equipTogether(TOKEN, 'held', HELD, ['clothes', 'pose'], eq)
  assert.deepEqual(requests, [{
    p_token: TOKEN, p_slot: 'held', p_item_id: HELD, p_clear: ['clothes', 'pose'], p_expected: eq,
  }])
  await assert.rejects(api.equipTogether(TOKEN, 'held', HELD, ['clothes'], {}), /GORUNUM_DEGISTI/)
})

test('Tek kurulum dosyası atomik işlemin migration metnini içerir', () => {
  const migration = readFileSync(new URL('../supabase/migrations/0029_birlikte_tak.sql', import.meta.url), 'utf8')
  const setup = readFileSync(new URL('../supabase/KURULUM_TEK_SEFER.sql', import.meta.url), 'utf8')
  assert.ok(setup.includes(migration.trim()))
})
