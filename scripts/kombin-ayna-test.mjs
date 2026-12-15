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
        "export { isOutfit } from '/src/data/outfit.ts'",
        "export { currentId, sceneOf } from '/src/avatar/Avatar.tsx'",
      ].join('\n')
    },
  }],
  build: { write: false, minify: false, lib: { entry: 'test-entry', formats: ['es'] } },
})
const chunk = output.output.find((entry) => entry.type === 'chunk')
const { NO_TRIAL, isOutfit, outfitSnapshot, outfitTrialBase, previewOf, sceneOf, tryOn, untry, currentId } =
  await import('data:text/javascript;base64,' + Buffer.from(chunk.code).toString('base64'))

const avatar = (look) => sceneOf('none', look, 'seed', null, true, true)
const snapshot = (look) => outfitSnapshot('none', look, 'seed')
const trialBase = (saved, outfit) => outfitTrialBase('none', saved, outfit, 'seed')

test('boş ve eski görünümden geçerli, kısa bir temel kombin çıkar', () => {
  const base = { clothes: 'clothes_tshirt', ccolor: 'ccolor_blue' }
  assert.deepEqual(snapshot({}), base)
  assert.deepEqual(snapshot({ clothes: 'clothes_old', hair: 'eyes_brown', face: undefined, pet: 'lion', pose: 'pose_hug' }), base)
  assert.ok(isOutfit(base))
})

test('gönderim aynadaki denemeleri kopyalar, takılı olmayan ürün ve yüz seçimiyle gönderebilir', () => {
  const saved = Object.freeze({ skin: 'skin_brown', eyes: 'eyes_brown' })
  const trial = tryOn('none', saved, NO_TRIAL, 'held', 'held_kite')
  const draft = snapshot(previewOf(saved, trial))
  assert.equal(draft.held, 'held_kite')
  assert.equal(draft.skin, 'skin_brown')
  assert.equal(draft.eyes, 'eyes_brown')
  const changed = tryOn('none', saved, trial, 'held', 'held_football')
  assert.equal(snapshot(previewOf(saved, changed)).held, 'held_football')
  assert.equal(draft.held, 'held_kite')
  assert.deepEqual(saved, { skin: 'skin_brown', eyes: 'eyes_brown' })
  assert.ok(isOutfit(draft))
})

test('kucak, forma ve sevinç aynada gizledikleri parçaları karta taşımaz', () => {
  const pet = 'pet_cat'
  const hug = snapshot({ pet, pose: 'pose_hug', held: 'held_kite' })
  assert.equal(hug.pose, 'pose_hug')
  assert.equal(hug.held, undefined)
  assert.equal(avatar(hug).pose, 'hug')

  const jersey = snapshot({ pet, pose: 'pose_hug', clothes: 'clothes_jersey_icardi', ccolor: 'ccolor_blue', held: 'held_kite' })
  assert.equal(jersey.pose, 'pose_side')
  assert.equal(jersey.ccolor, undefined)
  assert.equal(jersey.held, undefined)
  assert.equal(avatar(jersey).pose, 'side')

  const goal = snapshot({ pet, pose: 'pose_goal_icardi', ccolor: 'ccolor_blue', held: 'held_kite' })
  assert.equal(goal.pose, 'pose_goal_icardi')
  assert.equal(goal.held, undefined)
  assert.equal(goal.ccolor, 'ccolor_blue')
  assert.equal(avatar(goal).goal, 'icardi')

  const incompatible = snapshot({ pet: 'pet_parrot', pose: 'pose_hug', held: 'held_kite' })
  assert.equal(incompatible.pose, 'pose_side')
  assert.equal(incompatible.held, 'held_kite')
})

test('gelen kombin alıcının ten ve yüzünü korur, diğer yuvaları tümüyle devralır', () => {
  const saved = Object.freeze({
    skin: 'skin_brown', fshape: 'fshape_oval', eyes: 'eyes_brown', mouth: 'mouth_expression',
    hat: 'hat_pom_red', bg: 'bg_forest', pet: 'pet_parrot', pose: 'pose_shoulder', held: 'held_kite',
    hair: 'hair_braids', hcolor: 'hcolor_dark_brown', ccolor: 'ccolor_blue',
  })
  const received = Object.freeze({
    skin: 'skin_tan', clothes: 'clothes_rally', hcolor: 'hcolor_dark_brown', ccolor: 'ccolor_gold',
    bg: 'bg_sea', pet: 'pet_cat', pose: 'pose_hug',
  })
  assert.ok(isOutfit(received))
  const look = trialBase(saved, received)
  for (const slot of ['skin', 'fshape', 'eyes', 'mouth']) assert.equal(look[slot], saved[slot])
  for (const slot of ['clothes', 'hcolor', 'ccolor', 'bg', 'pet', 'pose']) assert.equal(look[slot], received[slot])
  for (const slot of ['hat', 'held', 'hair']) assert.equal(look[slot], undefined)
  assert.equal(currentId(look, 'hair', 'seed'), 'hair_short')
  assert.equal(avatar(look).pose, 'hug')
  const changed = tryOn('none', look, NO_TRIAL, 'held', 'held_football')
  assert.equal(avatar(previewOf(look, changed)).item, 'football')
  const resent = snapshot(previewOf(look, changed))
  assert.equal(resent.held, 'held_football')
  assert.equal(resent.skin, saved.skin)
  assert.equal(resent.pose, 'pose_side')
  assert.deepEqual(previewOf(look, untry('none', look, changed, 'held')), look)
  assert.deepEqual(previewOf(saved, NO_TRIAL), saved)
  assert.equal(saved.pet, 'pet_parrot')
  assert.equal(received.pet, 'pet_cat')
})

test('aynadan çıkarma takılı parçayı silmez, diğer parçaları taşır ve Dene tekrar ekler', () => {
  const saved = Object.freeze({ hat: 'hat_pom_red', pet: 'pet_cat', pose: 'pose_hug' })
  const received = Object.freeze({ ...saved, hair: 'hair_braids', bg: 'bg_sea', clothes: 'clothes_rally' })
  assert.ok(isOutfit(received))
  const look = outfitTrialBase('none', saved, received, 'seed', null, ['hat', 'pet'])
  const reshared = snapshot(look)
  assert.equal(reshared.hat, undefined)
  assert.equal(reshared.pet, undefined)
  assert.equal(reshared.pose, undefined)
  assert.equal(reshared.hair, received.hair)
  assert.equal(reshared.bg, received.bg)
  assert.equal(reshared.clothes, received.clothes)
  const tried = tryOn('none', look, NO_TRIAL, 'hat', saved.hat)
  assert.equal(snapshot(previewOf(look, tried)).hat, saved.hat)
  assert.equal(snapshot(previewOf(look, untry('none', look, tried, 'hat'))).hat, undefined)
  assert.deepEqual(previewOf(saved, NO_TRIAL), saved)
  assert.equal(saved.hat, 'hat_pom_red')
  assert.equal(saved.pet, 'pet_cat')

  const goalOutfit = { ...received, pose: 'pose_goal_icardi' }
  const withoutPet = outfitTrialBase('none', saved, goalOutfit, 'seed', null, ['pet'])
  assert.equal(withoutPet.pet, undefined)
  assert.equal(withoutPet.pose, 'pose_goal_icardi')
})
