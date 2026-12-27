// node --test scripts/poz-kiyafet-test.mjs — Pozlar sekmesi, gol sevinci + kıyafet birlikteliği, ortak başlangıç avatarı. Ağ ve tarayıcı gerekmez.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'vite'

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const [output] = await build({
  configFile: false, envFile: false, mode: 'test', logLevel: 'error',
  define: { __SUNUM_SURUM__: '"test"' },
  plugins: [{
    name: 'test-entry',
    resolveId(id) { if (id.endsWith('test-entry')) return 'test-entry' },
    load(id) {
      if (id === 'test-entry') return [
        "export * from '/src/student/shopTrial.ts'",
        "export { currentId } from '/src/avatar/Avatar.tsx'",
        "export { audienceOf, inFilter, isRecommended } from '/src/avatar/gender.ts'",
      ].join('\n')
    },
  }],
  build: { write: false, minify: false, lib: { entry: 'test-entry', formats: ['es'] } },
})
const A = await import('data:text/javascript;base64,' + Buffer.from(output.output.find((o) => o.type === 'chunk').code).toString('base64'))

const GOAL = 'pose_goal_yamal', JERSEY = 'clothes_jersey_messi'
const HAT = 'hat_crown', GLASSES = 'glasses_round_black'
const ids = (t) => A.trialsOf(t).map(([s, id]) => s + ':' + id).sort()

test('Başlangıç avatarı kız, erkek ve her seed için aynı sabit görünümdür', () => {
  const want = { skin: 'skin_wheat', hcolor: 'hcolor_dark_brown', hair: 'hair_short', clothes: 'clothes_tshirt', ccolor: 'ccolor_blue',
    fshape: 'fshape_oval', ears: 'ears_small', eyes: 'eyes_brown', cheek: 'cheek_none', mouth: 'mouth_expression',
    nose: 'nose_original', brow: 'brow_expression', eshape: 'eshape_expression' }
  for (const gender of ['kiz', 'erkek', null, undefined]) for (const seed of ['a', 'b', 'öğrenci-17', '']) {
    for (const [slot, id] of Object.entries(want)) assert.equal(A.currentId({}, slot, seed, gender), id, `${gender} ${seed} ${slot}`)
  }
  assert.equal(A.audienceOf('hair_short'), 'unisex') // ortak saç: her filtrede görünür
  const src = read('src/avatar/Avatar.tsx')
  assert.doesNotMatch(src, /STARTER_SMILES|GENDER_DEFAULTS|GDEF/)
  assert.doesNotMatch(read('src/avatar/gender.ts'), /GENDER_DEFAULTS/)
})

test('Seçilen takılılar başlangıç varsayılanına ezilmez', () => {
  const eq = { hair: 'hair_ponytail', skin: 'skin_dark', clothes: 'clothes_hoodie', ccolor: 'ccolor_red' }
  for (const [slot, id] of Object.entries(eq)) assert.equal(A.currentId(eq, slot, 'x', 'erkek'), id)
})

test('Gol sevinci normal kıyafet, renk, şapka ve gözlükle aynı anda denenir; tek tek geri alınır', () => {
  const eq = {}
  let t = A.NO_TRIAL
  for (const [slot, id] of [['clothes', 'clothes_hoodie'], ['ccolor', 'ccolor_red'], ['hat', HAT], ['glasses', GLASSES], ['pose', GOAL]]) {
    t = A.tryOn('dog', eq, t, slot, id)
    assert.deepEqual(t.cleared, {}, slot)
  }
  assert.equal(ids(t).length, 5)
  assert.deepEqual(A.previewOf(eq, t), { clothes: 'clothes_hoodie', ccolor: 'ccolor_red', hat: HAT, glasses: GLASSES, pose: GOAL })
  for (const slot of ['pose', 'ccolor', 'hat', 'clothes', 'glasses']) {
    const before = ids(t).length
    t = A.untry('dog', eq, t, slot)
    assert.equal(ids(t).length, before - 1, slot)
    assert.ok(!(slot in A.previewOf(eq, t)) || A.previewOf(eq, t)[slot] === undefined)
  }
  assert.deepEqual(A.trialsOf(t), [])
})

test('Deneme sırası fark etmez: kıyafet ya da renk sonradan denenince poz düşmez', () => {
  const eq = { pose: GOAL }
  for (const [slot, id] of [['clothes', 'clothes_hoodie'], ['ccolor', 'ccolor_red'], ['hat', HAT], ['glasses', GLASSES]]) {
    const t = A.tryOn('dog', eq, A.NO_TRIAL, slot, id)
    assert.equal(A.previewOf(eq, t).pose, GOAL, slot)
    assert.deepEqual(t.cleared, {}, slot)
    assert.deepEqual(A.equipConflicts('dog', eq, slot, id), [], slot)
  }
  const eq2 = { clothes: 'clothes_hoodie', ccolor: 'ccolor_red', hat: HAT, glasses: GLASSES }
  assert.deepEqual(A.equipConflicts('dog', eq2, 'pose', GOAL), [])
  assert.deepEqual(A.hiddenParts('dog', { ...eq2, pose: GOAL }), [])
})

test('Gol sevinci formayla da yan yana durur; renk yalnız formayı geçici çıkarır, sevinci değil', () => {
  assert.deepEqual(A.hiddenParts('dog', { clothes: JERSEY, pose: GOAL }), [])
  const eq = { clothes: JERSEY, pose: GOAL }
  const t = A.tryOn('dog', eq, A.NO_TRIAL, 'ccolor', 'ccolor_red')
  assert.equal(A.previewOf(eq, t).pose, GOAL)
  assert.equal(A.previewOf(eq, t).ccolor, 'ccolor_red')
  assert.deepEqual(A.equipConflicts('dog', eq, 'ccolor', 'ccolor_red'), [])
})

test('Elimde ile sevinç/kucak gerçek çakışmaları korunur', () => {
  assert.deepEqual(A.equipConflicts('dog', { pose: GOAL }, 'held', 'held_kite'), ['pose'])
  assert.deepEqual(A.equipConflicts('dog', { held: 'held_kite' }, 'pose', GOAL), ['held'])
  assert.deepEqual(A.equipConflicts('dog', { clothes: 'clothes_hoodie', held: 'held_kite' }, 'pose', GOAL), ['held'])
  assert.deepEqual(A.hiddenParts('dog', { held: 'held_kite', pose: GOAL }), [{ slot: 'held', by: ['pose'] }])
  assert.deepEqual(A.equipConflicts('dog', { clothes: JERSEY }, 'held', 'held_kite'), ['clothes'])
})

test('Dükkân: Pozlar bağımsız sekme, Arkadaşım altında poz yok, hayvansız gol sevinci, yedek forma mesajı yok', () => {
  const shop = read('src/student/Shop.tsx')
  assert.match(shop, /name: 'Pozlar', categories: \[\{ label: 'Pozlar', slot: 'pose' \}\]/)
  const friend = shop.slice(shop.indexOf("name: 'Arkadaşım'"), shop.indexOf('const CATALOG'))
  assert.doesNotMatch(friend, /slot: 'pose'/)
  assert.match(shop, /Gol sevinçleri/)
  assert.match(shop, /ile duruşlar/)
  assert.doesNotMatch(shop, /mavi|antrenman|Sevinçte yalnız formalar/i)
  assert.match(shop, /filterable/) // Pozlar cinsiyet filtresiyle boşalmaz
  assert.match(shop, /disabled=\{value !== 'all' && !available\.some/) // boş filtre seçilemez
  assert.match(shop, /: 'all'\n/) // seçili filtre boşsa Tümü'ne dönülür
})

test('Dört dükkân bölümü ayrı düğmelerdir, büyük yazıda dar satıra sıkışmaz', () => {
  const shop = read('src/student/Shop.tsx')
  const groups = shop.slice(shop.indexOf('const SECTIONS:'), shop.indexOf('const CATALOG'))
  assert.deepEqual([...groups.matchAll(/\{ name: '([^']+)', categories:/g)].map(m => m[1]),
    ['Giyin', 'Görünüşüm', 'Pozlar', 'Arkadaşım'])
  const menu = shop.match(/<nav className="shop-sections"[^>]*>([\s\S]*?)<\/nav>/)?.[1]
  assert.match(menu, /SECTIONS\.map\([\s\S]*<button[\s\S]*aria-pressed=\{section === index\}[\s\S]*\{group\.name\}/)
  const css = read('src/student/shop.css')
  assert.match(css, /:is\(\.shop-sections,[^)]+\)\s*\{[^}]*display:\s*flex;[^}]*flex-wrap:\s*wrap/)
  assert.match(css, /:is\(\.shop-sections,[^)]+\) button\s*\{[^}]*flex:\s*1 1 0;[^}]*min-inline-size:\s*min-content/)
})

test('0032: gol sevinci ile normal kıyafet birbirini silmez, 0029 değişmedi', () => {
  const sql = read('supabase/migrations/0032_poz_kiyafet.sql')
  assert.match(sql, /create or replace function public\.equip_together/)
  assert.doesNotMatch(sql, /not v_jersey and v_goal/)
  assert.match(sql, /v_busy_hands and v_jersey/)
  assert.match(sql, /\(v_goal or v_busy_hands\) and v_held/)
  assert.match(read('supabase/migrations/0029_birlikte_tak.sql'), /not v_jersey and v_goal/)
  assert.match(read('scripts/pg-vitrin-test.sh'), /0032_poz_kiyafet\.sql/)
})
