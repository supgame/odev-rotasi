import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { completeStarResult, isStarSet, submitForStarGame } from '../src/review/starAccess.ts'
import { makeSupabaseApi } from '../src/data/supabaseApi.ts'
import bank from '../src/review/starRounds.json' with { type: 'json' }

const publicSets = process.env.STAR_ASSIGNMENTS ? JSON.parse(readFileSync(process.env.STAR_ASSIGNMENTS, 'utf8')) : null
const sample = Array.from({ length: 40 }, (_, index) => ({ id: 'q' + (index + 1), text: 'Deneme ' + index, type: 'mc', options: ['A', 'B', 'C'] }))
const result = (questions) => ({
  total: 40, correct: 0, stars_earned: 10, items: questions.map(q => ({ id: q.id, given: 0, answer: 1, ok: false })),
})
const home = (questions) => ({
  assignment: { id: 'bu-hafta', questions },
  me: { grade: 3, id: 'kendi', stars: 2 }, my_result: null,
})

test('Kağıt notu, eksik ders, kaymış satır veya geçersiz seçim oyunu açmaz', async () => {
  const ok = result(sample)
  assert.ok(completeStarResult(sample, ok))
  for (const incomplete of [
    null, { ...ok, total: 39 }, { ...ok, items: [] }, { ...ok, items: ok.items.slice(1) },
    { ...ok, items: ok.items.toReversed() },
    ...[null, -1, 0.5, '1', 3].map(given => ({ ...ok, items: ok.items.with(16, { id: 'q17', given }) })),
  ]) assert.equal(completeStarResult(sample, incomplete), false)
  assert.equal(await isStarSet(3, sample), false)
  assert.equal(await isStarSet(4, sample.slice(0, -1)), false)
})

test('Başarılı teslim bir kez yapılır, yıldızlar bir kez eklenir ve önceki görünüm değişmez', async () => {
  const original = home(sample)
  const saved = result(sample)
  let sends = 0
  const next = await submitForStarGame(original, async () => { sends++; return saved }, () => assert.fail())
  assert.equal(sends, 1)
  assert.equal(original.me.stars, 2)
  assert.equal(original.my_result, null)
  assert.equal(next.my_result, saved)
  assert.equal(next.me.stars, 12)
})

test('Teslim yanıtı kaybolursa taslak, farklı oturum, ödev veya tür kabul edilmez', async () => {
  const current = home(sample)
  const failure = new Error('bağlantı koptu')
  const rejected = () => Promise.reject(failure)
  for (const alt of [
    null, current, { ...current, my_result: result(sample) },
    { ...current, me: { ...current.me, id: 'başka' }, my_result: result(sample) },
    { ...current, assignment: { ...current.assignment, id: 'sonraki' }, my_result: result(sample) },
  ]) await assert.rejects(submitForStarGame(current, rejected, async () => alt), e => e === failure)
  await assert.rejects(submitForStarGame(current, rejected, rejected), e => e === failure)
})

test('İki oyunun soru sayısı, seçenek sınırları ve anahtarları sunucu ile aynı', () => {
  const sql = readFileSync('supabase/migrations/0053_odev_surumu.sql', 'utf8')
  for (const grade of [3, 4]) {
    const rounds = bank[grade]
    assert.equal(rounds.length, 6)
    for (const group of rounds) {
      assert.equal(group.variants.length, 7)
      for (const q of [group, ...group.variants]) {
        assert.ok(q.text && q.why && q.options[q.answer])
        assert.equal(new Set(q.options).size, q.options.length)
        assert.equal(q.answer, group.answer)
        assert.equal(q.options.length, group.options.length)
        if (grade === 4) assert.equal(q.weather.length, 6)
      }
    }
    const spec = sql.match(new RegExp('v_set.grade = ' + grade + ' then\\s+v_sizes := array\\[([0-9,]+)\\];\\s+v_key := array\\[([0-9,]+)\\]'))
    assert.ok(spec, 'Sınıf ' + grade)
    assert.equal(spec[1], rounds.map(q => q.options.length).join(','))
    assert.equal(spec[2], rounds.map(q => q.answer).join(','))
  }
})

test('Yeni oyun yalnız anonim öğrenci RPC’sine altı seçimi yollar, eski oyun aynı kalır', async t => {
  const reqs = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const req = new Request(input, init)
    reqs.push([new URL(req.url).pathname, req.headers.get('authorization'), await req.json()])
    return Response.json([{ rank: 1, mine: true, score: 4 }])
  })
  const api = makeSupabaseApi('https://test.invalid', 'deneme', 'sinif')
  const picks = [1, 3, 2, 1, 3, 0]
  assert.equal((await api.winterRound('oturum', 'odev', picks))[0].score, 4)
  await api.reviewRound('oturum', 'eski', [0, 1, 2, 0, 1, 2])
  assert.deepEqual(reqs[0], ['/rest/v1/rpc/save_winter_round', 'Bearer deneme', { p_token: 'oturum', p_assignment_id: 'odev', p_picks: picks }])
  assert.equal(reqs[1][0], '/rest/v1/rpc/save_review_round')
  assert.equal(reqs.length, 2)
})

if (publicSets) for (const grade of [3, 4]) {
  test(grade + '. sınıf gerçek açık soru alanlarıyla eşleşir, tek değişikliği reddeder ve kayıp yanıtı okur', async () => {
    const questions = publicSets[grade]
    const saved = { ...home(questions), my_result: result(questions) }
    saved.me.grade = grade
    assert.ok(await isStarSet(grade, questions))
    assert.ok(await isStarSet(grade, questions.map(q => ({ ...q, answer: 1, explanation: 'öğretmen' }))))
    assert.equal(await isStarSet(7 - grade, questions), false)
    for (const patch of [{ id: 'farklı' }, { text: 'farklı' }, { type: 'tf' }, { options: questions[17].options.toReversed() }])
      assert.equal(await isStarSet(grade, questions.with(17, { ...questions[17], ...patch })), false)
    const current = { ...saved, my_result: null }
    assert.equal(await submitForStarGame(current, async () => { throw Error('kesildi') }, async () => saved), saved)
  })
}

test('Güncel kupa sınıfı oturumdan öğrenir. Öğrenci ve öğretmen yarışma seçemez.', async t => {
  const reqs = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const req = new Request(input, init)
    const path = new URL(req.url).pathname
    if (path === '/auth/v1/token') return Response.json({
      access_token: 'ogretmen', refresh_token: 'r', expires_in: 3600, token_type: 'bearer', user: { id: 'ogrt' },
    })
    if (path === '/auth/v1/logout') return new Response(null, { status: 204 })
    reqs.push([path, req.headers.get('authorization'), await req.json()])
    return Response.json(path.endsWith('cups') ? [] : null)
  })
  const api = makeSupabaseApi('https://test.invalid', 'deneme', 'sinif')
  await api.teacherLogin('ogretmen@example.test', 'örnek')
  try {
    assert.equal(await api.currentCup('oturum'), null)
    assert.deepEqual(await api.tCurrentCups(), [])
    assert.deepEqual(reqs, [
      ['/rest/v1/rpc/student_current_cup', 'Bearer deneme', { p_token: 'oturum' }],
      ['/rest/v1/rpc/teacher_current_cups', 'Bearer ogretmen', { p_class_code: 'sinif' }],
    ])
    for (const name of ['race', 'tRaceRanks', 'starRound', 'icePrizes']) assert.equal(name in api, false)
  } finally { await api.teacherLogout() }
})

test('Buzda Gol kupası, ekranda ve profilde gösterilen yıldız sayıları', async () => {
  const { prizeName, prizeStars } = await import('../src/review/ice/prize.ts')
  assert.deepEqual([1, 2, 3].map(prizeName), ['Altın kupa ve 6 yıldız', 'Gümüş kupa ve 4 yıldız', 'Bronz kupa ve 2 yıldız'])
  assert.deepEqual([1, 1, 3, 4].map(prizeStars), [6, 6, 2, 0])
  for (const invalid of [0, -1, 4, 1.5, NaN, undefined]) {
    assert.equal(prizeName(invalid), '')
    assert.equal(prizeStars(invalid), 0)
  }
})

if (publicSets) test('Başka cihazda ödev sürümü değiştiğinde eski gönderi yeni taslağın üzerine yazılmaz', async () => {
  const latest = home(publicSets[3])
  const stale = home(publicSets[3].map(q => ({ ...q, id: 'eski-' + q.id })))
  let count = 0
  await assert.rejects(submitForStarGame(stale, async () => {
    count++
    throw Error('CEVAP_GECERSIZ')
  }, async () => latest), /ODEV_SURUMU_DEGISTI/)
  assert.equal(count, 1)
  assert.equal(latest.my_result, null)
  assert.equal(latest.me.stars, 2)
})
