import assert from 'node:assert/strict'
import test from 'node:test'
import { achievements, hasUnopened, markOpened, shortTitle, taskKey, topicKey } from '../src/student/homework.ts'

// Örnek veri: gerçek öğrenci ya da ödev bilgisi değildir.
const fakeStore = () => {
  const data = new Map()
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v) } }
}

test('ünlem yalnız açılan ödev için düşer ve öğrenciye özeldir', () => {
  const store = fakeStore()
  const pending = [taskKey('a'), taskKey('b')]
  assert.equal(hasUnopened('s1', pending, store), true)
  markOpened('s1', taskKey('a'), store)
  assert.equal(hasUnopened('s1', [taskKey('a')], store), false)
  assert.equal(hasUnopened('s1', pending, store), true)
  assert.equal(hasUnopened('s2', [taskKey('a')], store), true)
})

test('çok konulu ödevde hepsi açılınca kalkar, yeni ödevde yeniden çıkar', () => {
  const store = fakeStore()
  const pending = [topicKey('w1', 0), topicKey('w1', 3)]
  markOpened('s3', pending[0], store)
  assert.equal(hasUnopened('s3', pending, store), true)
  markOpened('s3', pending[1], store)
  assert.equal(hasUnopened('s3', pending, store), false)
  assert.equal(hasUnopened('s3', [topicKey('w2', 0)], store), true)
  assert.equal(hasUnopened('s3', [], store), false) // biten ödev bekleyen listesine girmez
})

test('kayıt yerel depoda kalıcıdır, depo bozulursa oturum boyunca hatırlanır', () => {
  const store = fakeStore()
  store.data.set('odevrotasi_opened_s4_task:eski', '1')
  assert.equal(hasUnopened('s4', [taskKey('eski')], store), false)
  markOpened('s4', taskKey('yeni'), store)
  assert.equal(store.data.get('odevrotasi_opened_s4_task:yeni'), '1')
  const broken = { getItem: () => { throw new Error() }, setItem: () => { throw new Error() } }
  assert.equal(hasUnopened('s5', [taskKey('a')], broken), true)
  markOpened('s5', taskKey('a'), broken)
  assert.equal(hasUnopened('s5', [taskKey('a')], broken), false)
})

test('bu hafta tek kez eklenir, aynı başlıkla tamamlanmış eski ödev korunur', () => {
  const past = [
    { title: 'Eski', correct: 2, total: 4, stars_earned: 5, created_at: '2030-01-01' },
    { title: 'Bu', correct: 4, total: 4, stars_earned: 9, created_at: '2030-01-08' },
  ]
  const result = { correct: 4, total: 4, stars_earned: 9, items: [] }
  assert.deepEqual(achievements(past, 'Bu', result).map((p) => p.title), ['Bu', 'Bu', 'Eski'])
  assert.deepEqual(achievements(past.slice(0, 1), 'Bu', result).map((p) => p.title), ['Bu', 'Eski'])
  assert.deepEqual(achievements(past, undefined, null).map((p) => p.title), ['Bu', 'Eski'])
  assert.equal(shortTitle('Matematik 01.01.2030 - 05.01.2030 Toplama'), 'Toplama')
  assert.equal(shortTitle('Serbest okuma'), 'Serbest okuma')
})

test('eski öğrenci yanıtı ve oturum hatası yeni öğrencinin ekranına ulaşmaz', async () => {
  const { homeRequests } = await import('../src/student/homeRequests.ts')
  const requests = homeRequests('a')
  const seen = []
  const read = (id, promise) => requests.read(id, () => promise, value => seen.push(value), err => seen.push(err))
  for (const end of ['resolve','reject']) {
    const later = Promise.withResolvers()
    const old = read('a', later.promise)
    requests.reset(null)
    requests.reset('b')
    await read('b', Promise.resolve('yeni'))
    later[end](end === 'reject' ? new Error('OTURUM_YOK') : 'eski')
    await old
    await read('a', Promise.resolve('eski çağrı'))
    requests.reset('a')
  }
  assert.deepEqual(seen, ['yeni', 'yeni'])
  const late = Promise.withResolvers()
  const earlier = read('a', late.promise)
  await read('a', Promise.resolve('son'))
  late.resolve('önceki')
  await earlier
  assert.equal(seen.at(-1), 'son')
})
