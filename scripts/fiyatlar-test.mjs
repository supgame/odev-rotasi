import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { ITEMS, SPECIES, petItemId } from '../src/avatar/catalog.ts'
import { NEWLY_PRICED } from '../src/avatar/repriced.ts'

const rows = [...ITEMS, ...SPECIES.map(s => ({ ...s, id: petItemId(s.id), slot: 'pet' }))]
const read = name => readFileSync(new URL('../supabase/' + name, import.meta.url), 'utf8')
test('372 ürün içinde 23 saçın tümü ve her hayvan yıldızlı, ücretsizler yalnız temel görünüm', () => {
  assert.equal(new Set(rows.map(i => i.id)).size, 372)
  const hair = rows.filter(i => i.slot === 'hair')
  assert.equal(hair.length, 23)
  assert.equal(Math.min(...hair.map(i => i.price)), 5)
  assert.ok(rows.every(i => Number.isInteger(i.price) && i.price >= 0))
  const skins = rows.filter(i => i.slot === 'skin')
  assert.equal(skins.length, 5)
  assert.deepEqual(rows.filter(i => !i.price).map(i => i.id).sort(), [
    ...skins.map(i => i.id), 'hcolor_dark_brown', 'clothes_tshirt', 'ccolor_blue', 'face_smile',
    'fshape_oval', 'ears_small', 'eyes_brown', 'cheek_none', 'mouth_expression', 'nose_original',
    'brow_expression', 'eshape_expression', 'pose_side',
  ].sort())
})
test('0037 fiyatları katalog, yükseltme ve tek seferlik kurulumda aynı', () => {
  const migration = read('migrations/0037_fiyatlar.sql')
  const changes = Array.from(migration.matchAll(/\('([a-z0-9_]+)', (\d+)\)/g), ([, id, price]) => [id, Number(price)])
  assert.equal(changes.length, 82)
  assert.deepEqual(Object.fromEntries(changes), NEWLY_PRICED)
  for (const [id, price] of changes) assert.equal(rows.find(i => i.id === id)?.price, price, id)
  assert.ok(read('KURULUM_TEK_SEFER.sql').includes(migration.trim()))
})
