// node --test scripts/dukkan-test.mjs — dükkân aynası, deneme çakışmaları, kedi ve aslan. Ağ ve tarayıcı gerekmez.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { build } from 'vite'

const [output] = await build({
  configFile: false, envFile: false, mode: 'test', logLevel: 'error',
  define: { __SUNUM_SURUM__: '"test"' },
  plugins: [{
    name: 'test-entry',
    resolveId(id) { if (id.endsWith('test-entry')) return 'test-entry' },
    load(id) {
      if (id === 'test-entry') return [
        "export * from '/src/student/shopTrial.ts'",
        "export { sceneOf, sceneParts, companionOf, availablePoses, poseOf } from '/src/avatar/Avatar.tsx'",
        "export { bondFor, buddyFor } from '/src/avatar/bond.ts'",
        "export { heldPetFrames } from '/src/avatar/held.ts'",
        "export { fx, SPECIES } from '/src/avatar/catalog.ts'",
      ].join('\n')
    },
  }],
  build: { write: false, minify: false, lib: { entry: 'test-entry', formats: ['es'] } },
})
const chunk = output.output.find((o) => o.type === 'chunk')
const A = await import('data:text/javascript;base64,' + Buffer.from(chunk.code).toString('base64'))

const KITE = 'held_kite', JERSEY = 'clothes_jersey_icardi', GOAL = 'pose_goal_icardi'
const shown = (eq, t) => A.sceneOf('dog', A.previewOf(eq, t), 'x', null, true, true)

test('91 hayvan, eski emojiler ve boş hesaplar kendiliğinden arkadaş veya kucakla başlamaz', () => {
  assert.equal(A.SPECIES.length, 91)
  for (const animal of ['none', '', 'eski-kayit', ...A.SPECIES.flatMap(s => [s.id, s.emoji])]) {
    for (const eq of [{}, { pose: 'pose_hug' }, { pose: 'pose_shoulder' }, { pet: 'pet_silinmis' }, { pet: 'lion' }]) {
      assert.equal(A.companionOf(animal, eq), null, animal)
      assert.equal(A.sceneParts(animal, eq, 'ilk').mode, 'portre', animal)
      assert.equal(A.canUsePetPose(animal, eq, 'pose_hug'), false)
    }
    assert.deepEqual(A.equipConflicts(animal, { clothes: JERSEY, pose: 'pose_hug' }, 'held', KITE), ['clothes'])
  }
})
test('Aynada denenen hayvan geri alınır, satın alma onu takmaz, seçilen hayvan poz satın almaya zorlamaz', () => {
  for (const { id } of A.SPECIES) {
    const pet = 'pet_' + id
    const trial = A.tryOn('🦁', {}, A.NO_TRIAL, 'pet', pet)
    assert.equal(A.companionOf('🦁', A.previewOf({}, trial))?.id, id)
    assert.equal(A.companionOf('🦁', A.previewOf({}, A.untry('🦁', {}, trial, 'pet'))), null)
    assert.equal(A.companionOf('dog', { pet })?.id, id)
    assert.ok(['reach','side'].includes(A.poseOf({ pet }, id)), id)
  }
  assert.equal(A.sceneOf('lion', { pet: 'pet_lion', pose: 'pose_hug' }, 'x', null, true, true).pose, 'hug')
  assert.equal(A.sceneOf('lion', { pose: 'pose_hug' }, 'x', null, true, true).p, null)
})

test('Aslan her sahnede aynı kalır, eski dokunuş ve omuz çizimi kullanılmaz', () => {
  assert.equal(A.bondFor('lion'), undefined)
  assert.equal(A.buddyFor('lion'), undefined)
  const scenes = [{}, { pose: 'pose_hug' }, { held: KITE }, { held: 'held_ball' }, { clothes: JERSEY }, { pose: GOAL }]
  for (const eq of scenes) {
    const s = A.sceneOf('lion', { ...eq, pet: 'pet_lion' }, 'x', null, true, true)
    assert.equal(s.bond, undefined, JSON.stringify(eq))
    assert.equal(s.buddy, undefined, JSON.stringify(eq))
  }
  assert.match(A.heldPetFrames('lion')?.rest ?? '', /pet-lion-rest/)
  assert.ok(existsSync(new URL('../public/av/pose/v2/cradle-lion-pet.webp', import.meta.url)))
  // Diğer yedi dokunuş hayvanı yerinde.
  for (const id of ['trex', 'tiger', 'dragon', 'eagle', 'wolf', 'horse', 'unicorn']) assert.ok(A.bondFor(id), id)
})

test('Elimde denemesi formayı ve kucağı geçici çıkarır, geri alınca döner', () => {
  const eq = { clothes: JERSEY, pose: 'pose_hug', pet: 'pet_dog' }
  const t = A.tryOn('dog', eq, A.NO_TRIAL, 'held', KITE)
  assert.deepEqual(t.cleared, { clothes: 'held', pose: 'held' })
  assert.ok(shown(eq, t).held, 'uçurtma görünür')
  assert.deepEqual(A.trialsOf(t), [['held', KITE]])
  assert.deepEqual(A.untry('dog', eq, t, 'held'), A.NO_TRIAL)
})

test('Forma, gol, kucak ve omuz denemesi eldeki eşyayı gizlemeden önce çıkarır (tersi)', () => {
  // Kucak köpekte, omuz papağanda çizili.
  for (const [pet, slot, id] of [['dog', 'clothes', JERSEY], ['dog', 'pose', GOAL], ['dog', 'pose', 'pose_hug'], ['parrot', 'pose', 'pose_shoulder']]) {
    const eq = { held: KITE, pet: 'pet_' + pet }
    const t = A.tryOn(pet, eq, A.NO_TRIAL, slot, id)
    assert.equal(t.cleared.held, slot, id)
    assert.equal(A.hiddenParts(pet, A.previewOf(eq, t)).length, 0, id)
  }
})

test('Formalı kucak denemesi formayı çıkarır; gol sevinci ile normal kıyafet birbirini silmez', () => {
  const a = A.tryOn('dog', { clothes: JERSEY, pet: 'pet_dog' }, A.NO_TRIAL, 'pose', 'pose_hug')
  assert.deepEqual(a.cleared, { clothes: 'pose' })
  const b = A.tryOn('dog', { pose: GOAL }, A.NO_TRIAL, 'clothes', 'clothes_hoodie')
  assert.deepEqual(b.cleared, {})
  assert.deepEqual(A.equipConflicts('dog', { pose: GOAL }, 'clothes', 'clothes_hoodie'), [])
  const c = A.tryOn('dog', { clothes: 'clothes_hoodie' }, A.NO_TRIAL, 'pose', GOAL)
  assert.deepEqual(c.cleared, {})
})

test('Önceki deneme çakışırsa o deneme düşer, takılı parça korunur', () => {
  const eq = { pet: 'pet_dog' }
  let t = A.tryOn('dog', eq, A.NO_TRIAL, 'clothes', JERSEY)
  t = A.tryOn('dog', eq, t, 'held', KITE)
  assert.deepEqual(A.trialsOf(t), [['held', KITE]])
  assert.deepEqual(t.cleared, {})
})

test('Takarken gizli kalacak ürün için çıkarılacaklar önceden bilinir', () => {
  assert.deepEqual(A.equipConflicts('dog', { clothes: JERSEY }, 'held', KITE), ['clothes'])
  assert.deepEqual(A.equipConflicts('dog', { held: KITE }, 'clothes', JERSEY), ['held'])
  assert.deepEqual(A.equipConflicts('dog', { held: KITE }, 'hat', 'hat_cap'), [])
  assert.deepEqual(A.equipConflicts('cat', { held: KITE, pose: 'pose_hug' }, 'held', 'held_ball'), [])
})


test('Aynı yuvadaki forma denemesi normal kıyafete geçince eldeki eşya geri gelir', () => {
  const eq = { held: KITE, clothes: 'clothes_hoodie' }
  let t = A.tryOn('dog', eq, A.NO_TRIAL, 'clothes', JERSEY)
  assert.equal(A.previewOf(eq, t).held, undefined)
  t = A.tryOn('dog', eq, t, 'clothes', 'clothes_hoodie')
  assert.deepEqual(t.cleared, {})
  assert.ok(shown(eq, t).held)
})

test('Tekil geri alma yalnız ilgili değişiklikleri geri getirir ve tümünü geri alma kaydı verir', () => {
  const eq = { held: KITE, clothes: 'clothes_hoodie', hat: 'hat_cap' }
  let t = A.tryOn('dog', eq, A.NO_TRIAL, 'hat', 'hat_tophat')
  t = A.tryOn('dog', eq, t, 'clothes', JERSEY)
  assert.deepEqual(A.trialsOf(t), [['clothes', JERSEY], ['hat', 'hat_tophat']])
  assert.equal(A.previewOf(eq, A.untry('dog', eq, t, 'hat')).held, undefined)
  t = A.untry('dog', eq, t, 'clothes')
  assert.deepEqual(A.previewOf(eq, t), { ...eq, hat: 'hat_tophat' })
  assert.deepEqual(A.previewOf(eq, A.NO_TRIAL), eq)
})

test('Formanın yanında kayıtlı kucak ve omuz yazılmaz; forma çıkınca poz görünür', () => {
  for (const [pet, id, pose] of [['dog', 'pose_hug', 'hug'], ['parrot', 'pose_shoulder', 'shoulder']]) {
    const eq = { pet: 'pet_' + pet, pose: id, held: KITE }
    assert.deepEqual(A.equipConflicts(pet, eq, 'clothes', JERSEY), ['held'])
    assert.deepEqual(A.hiddenParts(pet, { pet: 'pet_' + pet, pose: id, clothes: JERSEY }), [{ slot: 'pose', by: ['clothes'] }])
    assert.equal(A.sceneOf(pet, { pet: 'pet_' + pet, pose: id, clothes: JERSEY }, 'x', null, true, true).pose, 'side')
    assert.equal(A.sceneOf(pet, { pet: 'pet_' + pet, pose: id }, 'x', null, true, true).pose, pose)
  }
})

test('Aynada denenen arkadaş için poz kaydetmeden önce arkadaş takılmalıdır', () => {
  assert.equal(A.canUsePetPose('cat', {}, 'pose_shoulder', 'parrot'), false)
  assert.equal(A.canUsePetPose('dog', {}, 'pose_hug', 'cat'), false)
  assert.equal(A.canUsePetPose('dog', { pet: 'pet_parrot' }, 'pose_hug', 'parrot'), false)
  assert.equal(A.canUsePetPose('dog', { pet: 'pet_parrot' }, 'pose_shoulder', 'parrot'), true)
  assert.equal(A.canUsePetPose('cat', {}, GOAL), true)
  const cat = A.tryOn('cat', {}, A.NO_TRIAL, 'pet', 'pet_parrot')
  const shoulder = A.tryOn('cat', {}, cat, 'pose', 'pose_shoulder')
  assert.equal(A.sceneOf('cat', A.previewOf({}, shoulder), 'x', null, true, true).pose, 'shoulder')
  assert.deepEqual(A.untry('cat', {}, shoulder, 'pet'), A.NO_TRIAL)
})

test('Gol ya da forma önceki görünmez kıyafet denemesini düşürür ve kayıtlı rengi korur', () => {
  const eq = { clothes: 'clothes_hoodie', ccolor: 'ccolor_orange' }
  assert.deepEqual(A.equipConflicts('dog', { clothes: JERSEY, pose: GOAL }, 'ccolor', 'ccolor_blue'), [])
  const clothes = A.tryOn('dog', eq, A.NO_TRIAL, 'clothes', 'clothes_hoodie')
  const goal = A.tryOn('dog', eq, clothes, 'pose', GOAL)
  assert.deepEqual(A.trialsOf(goal), [['pose', GOAL], ['clothes', 'clothes_hoodie']])
  assert.deepEqual(A.previewOf(eq, goal), { ...eq, pose: GOAL })
  const color = A.tryOn('dog', eq, A.NO_TRIAL, 'ccolor', 'ccolor_blue')
  const jersey = A.tryOn('dog', eq, color, 'clothes', JERSEY)
  assert.deepEqual(A.trialsOf(jersey), [['clothes', JERSEY]])
  assert.equal(A.previewOf(eq, jersey).ccolor, eq.ccolor)
  assert.deepEqual(A.hiddenParts('dog', A.previewOf(eq, jersey)), [])
  assert.deepEqual(A.equipConflicts('dog', eq, 'clothes', JERSEY), [])
  assert.deepEqual(A.equipConflicts('dog', eq, 'pose', GOAL), [])
})


test('Hayvan denemesi kayıtlı kucağı etkinleştirse de eldeki deneme görünür kalır', () => {
  const eq = { pose: 'pose_hug' }
  let t = A.tryOn('cat', eq, A.NO_TRIAL, 'held', KITE)
  t = A.tryOn('cat', eq, t, 'pet', 'pet_dog')
  assert.deepEqual(A.trialsOf(t), [['pet', 'pet_dog'], ['held', KITE]])
  assert.ok(A.sceneOf('cat', A.previewOf(eq, t), 'x', null, true, true).held)
  t = A.untry('cat', eq, t, 'held')
  assert.equal(A.sceneOf('cat', A.previewOf(eq, t), 'x', null, true, true).pose, 'hug')
})

test('Papağan için Yanımda, forma denemesi kazakla değişince de geçerli kalır', () => {
  const eq = { pet: 'pet_parrot', clothes: 'clothes_jersey_messi', pose: GOAL }
  let t = A.tryOn('cat', eq, A.NO_TRIAL, 'clothes', JERSEY)
  t = A.tryOn('cat', eq, t, 'pose', 'pose_side')
  assert.equal(A.sceneOf('cat', A.previewOf(eq, t), 'x', null, true, true).pose, 'side')
  t = A.tryOn('cat', eq, t, 'clothes', 'clothes_hoodie')
  assert.deepEqual(A.trialsOf(t), [['clothes', 'clothes_hoodie'], ['pose', 'pose_side']])
  assert.equal(A.previewOf(eq, t).pose, 'pose_side')
  assert.equal(A.sceneOf('cat', A.previewOf(eq, t), 'x', null, true, true).pose, 'side')
  assert.equal(A.previewOf(eq, A.untry('cat', eq, t, 'pose')).pose, GOAL)
  assert.deepEqual(t.cleared, {})
})

test('Kucaktaki aslanın gövdesi, yüzü ve tepki çizimi 28 kıyafette aynı yere oturur', () => {
  const templates = Object.keys(JSON.parse(readFileSync(new URL('../public/av/held/poses.json', import.meta.url), 'utf8')))
  const clothes = [...templates, 'clothes_daisy', 'clothes_cosmos', 'clothes_rally']
  assert.equal(clothes.length, 28)
  for (const id of clothes) {
    const scene = A.sceneParts('cat', { pet: 'pet_lion', pose: 'pose_hug', clothes: id }, 'pafta', null, true)
    assert.equal(scene.mode, 'v2', id)
    const lion = scene.kid.filter(p => p.src.includes('cradle-lion-'))
    assert.equal(lion.length, 2, id)
    const place = scene.pilot.garment.petPlace
    for (const p of lion) assert.deepEqual([p.dx,p.dy,p.scale], [place.dx,place.dy,place.scale])
    assert.equal(scene.pilot.garment.reactionDetail, 'pose/v2/cradle-lion-roar.webp')
    const [x,y,w,h] = scene.pilot.garment.petRect
    assert.ok(x >= 220 && y >= 266 && x+w <= 360 && y+h >= 468 && y+h <= 478)
  }
})
