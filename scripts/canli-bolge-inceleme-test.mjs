import assert from 'node:assert/strict'
import test from 'node:test'
import { coverage, interval } from './canli-bolge-inceleme.mjs'

function page(id, first, last, hex) {
  return { id, first, last, total: last - first + 1, tiles: last - first + 1, sha256: hex.repeat(64), mapping: 'e'.repeat(64) }
}
const pages = [page(1, 1, 2, 'a'), page(2, 3, 5, 'b'), page(3, 6, 7, 'c')]
function record(name, from, to, first, last) {
  const [count, sha] = interval(pages, from, to, first, last)
  return [name, from, to, first, last, count, 'GEÇER', sha, 'Sınama verisi'].map(String)
}
const left = record('a', 1, 1, 1, 2)
const right = record('b', 2, 3, 3, 7)

test('tam rapor her hücreyi bir kez kapsar, kısmi rapor eksiği bildirir', () => {
  assert.deepEqual(coverage(pages, [right, left], true),
    { reviews: 2, accepted: 7, pages: 3, waiting: 0, next: undefined })
  assert.deepEqual(coverage(pages, [right], false),
    { reviews: 1, accepted: 5, pages: 2, waiting: 1, next: 1 })
  assert.throws(() => coverage(pages, [right], true))
  assert.throws(() => coverage([], [], true))
})

test('geçerli kapsamın üzerine tekrar eklenemez, ad ve sayfa çakışması reddedilir', () => {
  assert.throws(() => coverage(pages, [left, right.with(0, 'a')], true))
  assert.throws(() => coverage(pages, [left, record('c', 1, 2, 1, 5)], false))
  assert.throws(() => coverage(pages, [left, right, left.with(0, 'c')], true))
})

test('görüntü baytları, karar, sınır, not veya adet hatalıysa onay yok', () => {
  for (const [index, value] of [[1, '1'], [2, '2'], [3, '4'], [4, '8'], [5, '4'], [6, 'EKSİK'],
    [6, 'GEÇMEZ'], [7, 'a'.repeat(64)], [8, ''], [8, 'Hatalı\tsütun']]) {
    assert.throws(() => coverage(pages, [left, right.with(index, value)], true))
  }
  for (const change of [{ id: 3 }, { first: 4 }, { total: 2 }, { tiles: 1 }, { sha256: 'd'.repeat(64) },
    { mapping: 'd'.repeat(64) }, { mapping: null }]) {
    assert.throws(() => coverage(pages.with(1, { ...pages[1], ...change }), [left, right], true))
  }
})
