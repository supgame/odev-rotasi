import assert from 'node:assert/strict'
import { test } from 'node:test'
import reach from '../public/av/pose/reach/manifest.json' with { type: 'json' }
import { A } from './canli-piksel-node.mjs'

function contactLayers(eq) {
  const scene = A.sceneOf('fox', eq, 'isaret-bilek', null, true, true)
  const friend = scene.bond && { calm: true, cut: scene.bond.gesture === 'point' }
  return A.layers(eq, 'isaret-bilek', undefined, scene.cradle, null, scene.pilot, scene.contactLayout, scene.item, undefined, friend)
}

const outfit = {
  pet: 'pet_dragon', clothes: 'clothes_rally', hair: 'hair_curly_long',
  hcolor: 'hcolor_black', skin: 'skin_light', hat: 'hat_pilot', ccolor: 'ccolor_blue',
}

const context = async (parts) => (await A.draw(parts, 512)).getContext('2d')
const rgba = (image, x, y) => Array.from(image.getImageData(x, y, 1, 1).data)

test('uzun koyu buklenin kapattığı bilek, Rally çiziminin kendi ten ve kumaş maskeleriyle öne gelir', async () => {
  const layers = contactLayers(outfit)
  const wrist = layers.upper.at(-1)
  assert.equal(wrist.src, layers.contactArm.body.src)
  assert.deepEqual(wrist.dyes, layers.contactArm.body.dyes)
  assert.strictEqual(layers.blinkCover.at(-1), wrist)
  const [before, after, original] = await Promise.all([
    context(layers.upper.slice(0, -1)), context(layers.upper), context([layers.contactArm.body]),
  ])
  for (const [x, y] of [[407, 410], [419, 407], [424, 407]]) {
    const sample = rgba(after, x, y)
    const reference = rgba(original, x, y)
    assert.notDeepEqual(sample, rgba(before, x, y))
    assert.ok(sample.slice(0, 3).every((value, index) => Math.abs(value - reference[index]) <= 3))
  }
})

test('25 ayrı kol çizimi bileğe kadar görünür ve eski açık avuç ön katmana dönmez', async () => {
  for (const [source, { body }] of Object.entries(reach.poses.mid.garments)) {
    const clothes = A.ITEMS.find((item) => item.slot === 'clothes' && item.raw.layer === source)?.id
    assert.ok(clothes, source)
    const layers = contactLayers({ ...outfit, clothes })
    const wrist = layers.upper.at(-1)
    assert.equal(wrist.src, body, clothes)
    assert.deepEqual(wrist.dyes, layers.contactArm.body.dyes, clothes)
    const picture = await context([wrist])
    for (const [x, y] of [[402, 407], [416, 402], [421, 405], [425, 409]]) {
      assert.ok(rgba(picture, x, y)[3] >= 240, `${clothes} (${x}, ${y})`)
    }
    const palm = picture.getImageData(435, 354, 45, 69).data
    assert.equal(palm.some((value, index) => index % 4 === 3 && value > 0), false, clothes)
  }
})

test('saç uzunluğuna ve işaret pozuna göre doğru ön kol katmanı seçilir', () => {
  const point = contactLayers(outfit)
  for (const hair of ['hair_half_up', 'hair_wavy_long', 'hair_straight_long', 'hair_braids', 'hair_bangs_long']) {
    const layers = contactLayers({ ...outfit, hair })
    assert.deepEqual(layers.upper.at(-1), point.upper.at(-1), hair)
  }
  const short = contactLayers({ ...outfit, hair: 'hair_short' })
  assert.equal(short.upper.filter(({ src }) => src === short.contactArm.body.src).length, 1)
  const reach = contactLayers({ ...outfit, pet: 'pet_elephant' })
  assert.equal(reach.upper.at(-1).sourceClip, reach.contactArm.arm.sourceClip)
  assert.notEqual(reach.upper.at(-1).sourceClip, point.upper.at(-1).sourceClip)
})
