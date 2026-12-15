// node --test scripts/esya-test.mjs — dükkânın Kız/Erkek/Unisex filtresi. Ağ ve tarayıcı gerekmez.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'vite'

const [output] = await build({
  configFile: false, envFile: false, mode: 'test', logLevel: 'error',
  plugins: [{
    name: 'test-entry',
    resolveId(id) { if (id.endsWith('test-entry')) return 'test-entry' },
    load(id) {
      if (id === 'test-entry') return [
        "export * from '/src/avatar/gender.ts'",
        "export { SHOP_ITEMS } from '/src/data/shopItems.ts'",
      ].join('\n')
    },
  }],
  build: { write: false, minify: false, lib: { entry: 'test-entry', formats: ['es'] } },
})
const A = await import('data:text/javascript;base64,' + Buffer.from(output.output[0].code).toString('base64'))
const ids = A.SHOP_ITEMS.map((i) => i.id)

test('Varsayılan filtre profilin grubu, profil yoksa tümü', () => {
  assert.equal(A.defaultFilter('kiz'), 'kiz')
  assert.equal(A.defaultFilter('erkek'), 'erkek')
  assert.equal(A.defaultFilter(null), 'all')
  assert.equal(A.defaultFilter(undefined), 'all')
  assert.deepEqual(A.SHOP_FILTERS.map((f) => f.value), ['kiz', 'erkek', 'unisex', 'all'])
})

test('Renkler, hayvanlar, meslekler, ten ve arka planlar ortak', () => {
  const jobs = ['clothes_doctor', 'clothes_chef', 'clothes_firefighter', 'clothes_astronaut', 'hat_chef', 'hat_fire', 'hat_pilot']
  const common = ids.filter((id) => /^(ccolor|hcolor|pet|skin|bg)_/.test(id))
  assert.ok(common.length > 20)
  for (const id of [...common, ...jobs]) {
    assert.ok(ids.includes(id), id)
    assert.equal(A.audienceOf(id), 'unisex', id)
  }
})

test('Futbol koleksiyonu erkek grubunda ve erkeğe önerili', () => {
  const football = ids.filter((id) => /^(clothes_jersey|pose_goal)_/.test(id))
  assert.equal(football.length, 12)
  for (const id of football) {
    assert.equal(A.audienceOf(id), 'erkek', id)
    assert.ok(A.isRecommended(id, 'erkek'), id)
    assert.ok(A.inFilter(id, 'all') && !A.inFilter(id, 'kiz') && !A.inFilter(id, 'unisex'), id)
  }
})

test('Filtreler gerçekten ayırır; ortaklar her filtrede, Tümü eksiksiz', () => {
  const shown = (f) => ids.filter((id) => A.inFilter(id, f))
  assert.deepEqual(shown('all'), ids)
  for (const id of shown('unisex')) assert.ok(shown('kiz').includes(id) && shown('erkek').includes(id), id)
  assert.ok(shown('kiz').includes('clothes_dress') && !shown('erkek').includes('clothes_dress'))
  assert.ok(shown('erkek').includes('hair_buzz') && !shown('kiz').includes('hair_buzz'))
})

test('Renk çeşitleri aynı grupta kalır', () => {
  const models = new Map()
  for (const id of ids.filter((i) => /^(hat|glasses)_[a-z_]+_[a-z]+$/.test(i))) {
    const key = id.replace(/_[^_]+$/, '')
    models.set(key, new Set([...(models.get(key) ?? []), A.audienceOf(id)]))
  }
  for (const [key, groups] of models) assert.equal(groups.size, 1, key)
})

test('Dükkân: sahip olunan, takılı ve denenen filtreden bağımsız; boş rafta Tümü düğmesi', () => {
  const shop = readFileSync(new URL('../src/student/Shop.tsx', import.meta.url), 'utf8')
  assert.match(shop, /home\.owned\.includes\(it\.id\) \|\| wornId\(it\.slot\) === it\.id \|\| trial\.look\[it\.slot\] === it\.id/)
  assert.match(shop, /inFilter\(it\.id, filter\) \|\| kept\(it\)/)
  assert.match(shop, /Tümünü göster/)
})
