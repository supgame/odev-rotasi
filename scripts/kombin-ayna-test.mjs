// node --test scripts/kombin-ayna-test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'vite'

const [output] = await build({
  configFile: false, envFile: false, mode: 'test', logLevel: 'error',
  plugins: [{
    name: 'test-entry',
    resolveId(id) { if (id.endsWith('test-entry')) return 'test-entry' },
    load(id) {
      if (id === 'test-entry') return [
        "export * from '/src/student/shopTrial.ts'",
        "export { SHOP_ITEMS } from '/src/data/shopItems.ts'",
        "export { currentId, sceneOf } from '/src/avatar/Avatar.tsx'",
      ].join('\n')
    },
  }],
  build: { write: false, minify: false, lib: { entry: 'test-entry', formats: ['es'] } },
})
const chunk = output.output.find((entry) => entry.type === 'chunk')
const { NO_TRIAL, SHOP_ITEMS, currentId, hiddenParts, previewOf, rebaseTrial, sceneOf, tryOn, untry } =
  await import('data:text/javascript;base64,' + Buffer.from(chunk.code).toString('base64'))

const avatar = (look) => sceneOf('none', look, 'seed', null, true, true)
const slotOf = new Map(SHOP_ITEMS.map((item) => [item.id, item.slot]))
const worn = (look) => Object.fromEntries(Object.entries(look).filter(([, id]) => id))
const isValid = (look) => Object.entries(worn(look)).every(([slot, id]) => slotOf.get(id) === slot)
const tryAll = (saved, look) => Object.entries(look).reduce((trial, [slot, id]) => tryOn('none', saved, trial, slot, id), NO_TRIAL)

test('boş ve eski görünüm aynada temel giysiyle çizilir, kayıt değişmez', () => {
  assert.equal(currentId({}, 'clothes', 'seed'), 'clothes_tshirt')
  assert.equal(currentId({}, 'ccolor', 'seed'), 'ccolor_blue')
  const old = Object.freeze({ clothes: 'clothes_old', hair: 'eyes_brown', face: undefined, pet: 'lion', pose: 'pose_hug' })
  assert.equal(currentId(old, 'clothes', 'seed'), 'clothes_tshirt')
  assert.equal(avatar(old).pose, avatar({}).pose)
  assert.deepEqual(previewOf(old, NO_TRIAL), old)
})

test('ayna takılı olmayan ürünü dener, yüz seçimini ve kaydı korur', () => {
  const saved = Object.freeze({ skin: 'skin_brown', eyes: 'eyes_brown' })
  const trial = tryOn('none', saved, NO_TRIAL, 'held', 'held_kite')
  assert.deepEqual(previewOf(saved, trial), { ...saved, held: 'held_kite' })
  const changed = tryOn('none', saved, trial, 'held', 'held_football')
  assert.equal(previewOf(saved, changed).held, 'held_football')
  assert.equal(previewOf(saved, trial).held, 'held_kite')
  assert.deepEqual(saved, { skin: 'skin_brown', eyes: 'eyes_brown' })
  assert.ok(isValid(previewOf(saved, changed)))
})

test('kucak, forma ve sevinç aynada çakışan parçayı gizler', () => {
  const pet = 'pet_cat'
  const hug = { pet, pose: 'pose_hug', held: 'held_kite' }
  assert.deepEqual(hiddenParts('none', hug).map(({ slot }) => slot), ['held'])
  assert.equal(avatar(hug).pose, 'hug')

  const jersey = { pet, pose: 'pose_hug', clothes: 'clothes_jersey_icardi', ccolor: 'ccolor_blue', held: 'held_kite' }
  assert.deepEqual(hiddenParts('none', jersey).map(({ slot }) => slot).sort(), ['held', 'pose'])
  assert.equal(avatar(jersey).pose, 'side')

  const goal = { pet, pose: 'pose_goal_icardi', ccolor: 'ccolor_blue', held: 'held_kite' }
  assert.deepEqual(hiddenParts('none', goal).map(({ slot }) => slot), ['held'])
  assert.equal(avatar(goal).goal, 'icardi')

  // Papağan kucağa alınmaz: yanda durur, uçurtma elde kalır.
  const parrot = { pet: 'pet_parrot', pose: 'pose_hug', held: 'held_kite' }
  assert.deepEqual(hiddenParts('none', parrot), [])
  assert.equal(avatar(parrot).pose, 'side')
})

test('tam görünüm denemesi yalnız denenen yuvaları değiştirir, bırakınca kayıtlı görünüm döner', () => {
  const saved = Object.freeze({
    skin: 'skin_brown', fshape: 'fshape_oval', eyes: 'eyes_brown', mouth: 'mouth_expression',
    hat: 'hat_pom_red', bg: 'bg_forest', pet: 'pet_parrot', pose: 'pose_shoulder',
    hair: 'hair_braids', hcolor: 'hcolor_dark_brown', ccolor: 'ccolor_blue',
  })
  const tried = Object.freeze({ clothes: 'clothes_rally', ccolor: 'ccolor_gold', bg: 'bg_sea', pet: 'pet_cat', pose: 'pose_hug' })
  const trial = tryAll(saved, tried)
  const look = previewOf(saved, trial)
  for (const slot of ['skin', 'fshape', 'eyes', 'mouth', 'hat', 'hair', 'hcolor']) assert.equal(look[slot], saved[slot])
  for (const [slot, id] of Object.entries(tried)) assert.equal(look[slot], id)
  assert.ok(isValid(look))
  assert.equal(avatar(look).pose, 'hug')
  // Elde tutulan eşya kucağı düşürür; eşya bırakılınca kayıtlı poz aynaya döner.
  const held = tryOn('none', saved, trial, 'held', 'held_football')
  assert.equal(avatar(previewOf(saved, held)).item, 'football')
  assert.notEqual(avatar(previewOf(saved, held)).pose, 'hug')
  assert.deepEqual(worn(previewOf(saved, untry('none', saved, trial, ...Object.keys(tried)))), saved)
  assert.equal(saved.pet, 'pet_parrot')
})

test('aynadan çıkarma takılı parçayı silmez, diğer denemeleri taşır ve Dene tekrar ekler', () => {
  const saved = Object.freeze({ hat: 'hat_pom_red', pet: 'pet_cat', pose: 'pose_hug' })
  const trial = tryAll(saved, { hair: 'hair_braids', bg: 'bg_sea', clothes: 'clothes_rally', hat: 'hat_chef' })
  const without = untry('none', saved, trial, 'hat')
  assert.deepEqual(previewOf(saved, without), { ...saved, hair: 'hair_braids', bg: 'bg_sea', clothes: 'clothes_rally' })
  assert.equal(previewOf(saved, tryOn('none', saved, without, 'hat', 'hat_chef')).hat, 'hat_chef')
  // Kayıt değişince denemeler yeni görünümün üstüne yeniden kurulur.
  const next = Object.freeze({ pet: 'pet_dog' })
  assert.deepEqual(previewOf(next, rebaseTrial('none', next, without)), { ...next, hair: 'hair_braids', bg: 'bg_sea', clothes: 'clothes_rally' })
  assert.deepEqual(previewOf(saved, NO_TRIAL), saved)

  const goal = tryOn('none', saved, NO_TRIAL, 'pose', 'pose_goal_icardi')
  assert.equal(previewOf(saved, goal).pose, 'pose_goal_icardi')
  assert.equal(previewOf({}, rebaseTrial('none', {}, goal)).pose, 'pose_goal_icardi') // sevinç hayvansız da kalır
})
