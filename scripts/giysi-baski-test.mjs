import assert from 'node:assert/strict'
import test from 'node:test'
import { A, asset, clearAllCache } from './canli-piksel-node.mjs'
import { surfaceLayer } from '../src/avatar/motion/surface.ts'

// Bu noktalar çizim üstünden seçildi. Yarı saydam dişler de düz kumaş
// rengini korumalı. Maskenin tamamen siyah olduğu noktalara güvenme.
const details = [
  ['clothes/tracksuit', 'rally', [254, 430], [256, 430], [256, 374]],
  ['pose/reach/reach-low-tracksuit-body', 'rally', [256, 354], [260, 421], [264, 490]],
  ['pose/reach/reach-mid-tracksuit-body', 'rally', [256, 365], [258, 410], [261, 470]],
  ['pose/v2/cradle-tracksuit-body', 'rally', [237, 345], [237, 405], [236, 448]],
  ['pose/v2/palm-tracksuit-body', 'rally', [196, 326], [195, 372], [188, 437]],
  ['pose/v2/palm-vest-body', 'rally', [190, 443], [190, 469], [190, 495]],
  ['pose/v2/palm-raincoat-body', 'daisy', [190, 425], [189, 468], [178, 449]],
  ['pose/v2/palm-pajama-body', 'cosmos', [193, 466], [182, 454]],
  ['pose/v2/palm-blazer-body', 'rally', [185, 486], [191, 486]],
  ['pose/v2/palm-plaid-shirt-body', 'rally', [197, 415], [197, 456], [197, 497]],
  ['held/tracksuit-body', 'rally', [252, 354], [252, 414], [252, 457]],
  ['goal/yamal/clothes/tracksuit', 'rally', [256, 383], [256, 442]],
  ['goal/icardi/clothes/tracksuit', 'rally', [255, 384], [255, 442]],
  ['goal/trossard/clothes/tracksuit', 'rally', [254, 378], [254, 430]],
  ['goal/yildiz/clothes/tracksuit', 'rally', [252, 398], [251, 459]],
  ['clothes/hoodie', 'cosmos', [228, 407], [228, 431], [284, 424]],
  ['pose/reach/reach-low-hoodie-body', 'cosmos', [237, 359], [279, 369]],
  ['pose/reach/reach-mid-hoodie-body', 'cosmos', [230, 393], [279, 399]],
  ['pose/v2/cradle-hoodie-body', 'cosmos', [225, 358], [263, 355]],
  ['pose/v2/palm-hoodie-body', 'cosmos', [182, 356], [221, 341]],
  ['held/hoodie-body', 'cosmos', [224, 402], [280, 403]],
  ['goal/yamal/clothes/hoodie', 'cosmos', [231, 419], [279, 419]],
  ['goal/icardi/clothes/hoodie', 'cosmos', [230, 417], [279, 402]],
  ['goal/trossard/clothes/hoodie', 'cosmos', [227, 416], [284, 424]],
  ['goal/yildiz/clothes/hoodie', 'cosmos', [216, 420], [283, 420]],
  ['goal/yildiz/clothes/dress', 'daisy', [182, 344], [328, 345]],
]

const maskOf = name => (name.includes('-body') ? name.replace('-body', '-cloth-mask') : name + '_mask') + '.webp'

test('hazır baskı fermuar dişleri, ön ipler ve krem yaka dikişini düz kumaş renginde bırakır', async () => {
  for (const [name, print, ...points] of details) {
    const src = name + '.webp', mask = maskOf(name)
    for (const n of [192, 320, 512]) {
      const draw = async color => (await A.draw([{ src, mask, ref: 128, color }], n))
        .getContext('2d').getImageData(0, 0, n, n).data
      const flat = await draw('3a407c')
      const patterned = await draw('3a407c:' + print)
      const where = src + ' @ ' + n
      let changed = 0, sameAlpha = true
      for (let i = 0; i < flat.length; i += 4) {
        if (flat[i + 3] !== patterned[i + 3]) sameAlpha = false
        if (flat[i] !== patterned[i]) changed++
      }
      assert(sameAlpha && changed > n * n * .002, where + ' komşu kumaş baskısı')
      for (const [x, y] of points) {
        const i = 4 * (Math.floor(y * n / 512) * n + Math.floor(x * n / 512))
        assert.deepEqual(flat.subarray(i, i + 4), patterned.subarray(i, i + 4), where + ' (' + x + ',' + y + ')')
      }
    }
    clearAllCache()
  }
})

test('dikiş kanalı arma konumunu ayırır, baskının alfası ve kumaşta görünen yüzey değişmez', async () => {
  for (const name of ['clothes/dress', 'clothes/dress-card', 'pose/v2/palm-dress-body', 'held/dress-body']) {
    const src = name + '.webp'
    const im = await asset(src), mask = await asset(maskOf(name))
    for (const n of [192, 320, 512]) {
      const draw = key => surfaceLayer(im, mask, { src: key }, n).getContext('2d').getImageData(0, 0, n, n).data
      const before = draw('referans'), after = draw(src)
      let blue = 0, equal = true
      for (let i = 0; i < before.length; i += 4) {
        if (before[i] !== after[i] || before[i + 1] !== after[i + 1] || before[i + 3] !== after[i + 3]) equal = false
        if (after[i + 2] > 64 && after[i + 1] > 160) blue++
      }
      assert(equal && blue > n / 4, src + ' @ ' + n + ' dikiş ' + blue)
    }
  }
})
