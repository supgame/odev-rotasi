import assert from 'node:assert/strict'
import { test } from 'node:test'
import { A, canvas } from './canli-piksel-node.mjs'
import { factorCatalog } from './canli-piksel-carpan.mjs'
import { reactionFrames, scene } from './canli-piksel-sahne.mjs'
import { n, applyAlpha, changes, composeScene, inkFootprint, decodeDelta, encodeProof, renderProof } from './canli-piksel-raster.mjs'

const child = { hair: 'hair_short', clothes: 'clothes_hoodie', pose: 'pose_side' }

test('kurbağa şapkasına dokununca yıldız, gözlük yapan ellerin arkasında kaybolmaz', async () => {
  for (const pose of ['pose_goal_trossard', 'pose_goal_yildiz', 'pose_goal_yamal', 'pose_goal_icardi', 'pose_side']) {
    for (const split of [false, true]) {
      const eq = { ...child, pose, hat: 'hat_frog' }
      const frame = await renderProof({ eq, kind: 'tap', name: eq.hat, branch: 0, split })
      assert.ok(frame.delta.length > 0, pose + ' ' + split)
    }
  }
})

test('önce birleşen iki renk, tek başına yuvarlanıp kaybolan ince mürekkebi görünür kılabilir', () => {
  const pixel = color => {
    const layer = canvas(n)
    const g = layer.getContext('2d')
    g.fillStyle = color
    g.fillRect(75, 95, 1, 1)
    return layer
  }
  const ink = pixel('rgba(255,0,0,.36)')
  const stencil = pixel('rgba(0,0,0,.004)')
  const back = pixel('rgb(60,200,10)')
  const before = composeScene(stencil, back)
  const after = composeScene(stencil, back, ink)
  const delta = changes(before, after)
  assert.equal(delta.length, 12)
  assert.equal(delta.readUInt32LE(), 95 * n + 75)
  const { support, rect } = inkFootprint({ ink, stencil }, 'cloth')
  assert.deepEqual([...support], [95 * n + 75])
  assert.deepEqual(rect, [63, 77, 25, 29])
  applyAlpha(ink, stencil)
  assert.equal(ink.data()[4 * (95 * n + 75) + 3], 0)
  assert.equal(inkFootprint({ ink, stencil }, 'cloth').support.length, 0)
})

test('piksel değişimi aynı olsa bile aynı yerde farklı saç veya yaka varsa kanıt değişir', () => {
  const picture = canvas(n)
  const g = picture.getContext('2d')
  g.fillStyle = 'red'
  g.fillRect(160, 135, 1, 1)
  const delta = changes(canvas(n), picture)
  const first = encodeProof(delta, picture, 'hat')
  g.fillStyle = 'blue'
  g.fillRect(160, 178, 1, 1)
  const other = encodeProof(delta, picture, 'hat')
  assert.ok(!first.equals(other))
  assert.ok(decodeDelta(first).equals(decodeDelta(other)))
})

test('kaplan ve kartal aynı çocuk kutusunda farklı yönlere bakar', () => {
  const eagle = scene({ ...child, pet: 'pet_eagle' })
  const tiger = scene({ ...child, pet: 'pet_tiger' })
  assert.deepEqual(eagle.box, tiger.box)
  assert.notDeepEqual(eagle.splitBase.gaze, tiger.splitBase.gaze)
  assert.notDeepEqual(eagle.childFactor, tiger.childFactor)
})

test('flaşın iki hali kedinin üç haliyle ve her iki ifadeyle birleşir', () => {
  const camera = { ...child, held: 'held_camera', pet: 'pet_cat' }
  const normal = scene(camera)
  const happy = scene({ ...camera, __mood: 'happy' })
  assert.notDeepEqual(normal.content, happy.content)
  assert.notDeepEqual(normal.childFactor, happy.childFactor)
  for (const current of [normal, happy]) {
    const all = [current.fore, ...reactionFrames(current)]
    assert.equal(all.length, 6)
    const variants = new Map()
    for (const layers of all) {
      const pet = layers.at(-1).src
      const states = variants.get(pet) ?? new Set()
      states.add(layers.some(l => l.src?.endsWith('camera-flash.svg')))
      variants.set(pet, states)
    }
    assert.equal(variants.size, 3)
    for (const states of variants.values()) assert.deepEqual(states, new Set([true, false]))
  }
  const options = { clothes: [child.clothes], pets: ['cat'], hairs: [child.hair], hats: [undefined], items: ['held_camera'] }
  const plan = factorCatalog(options)
  assert.equal(plan.rows, 1)
  assert.equal(plan.smiles, 1)
  assert.equal(factorCatalog(options, false).smiles, 0)
})

test('alçak ve orta uzanmada eşofmanın fermuarı kapalı, iki yanındaki yüzey açık kalır', async () => {
  for (const [pet, pose] of [['cat', 'low'], ['elephant', 'mid']]) {
    const view = scene({ ...child, clothes: 'clothes_tracksuit', pet: 'pet_' + pet })
    const { layers } = JSON.parse(A.regionKey(view.content, false, true, 512))
    assert.equal(layers[0].src, 'pose/reach/reach-' + pose + '-tracksuit-body.webp')
    const image = await A.draw(layers, 512, 'surfaces')
    const channel = (x, y) => image.getContext('2d').getImageData(x, y, 1, 1).data[1]
    for (const y of [367, 392, 415, 438]) {
      for (const x of [258, 260]) assert.equal(channel(x, y), 0)
      for (const x of [230, 281]) assert.ok(channel(x, y) > 235)
    }
  }
})
