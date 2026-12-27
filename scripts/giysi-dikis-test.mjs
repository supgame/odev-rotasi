import test from 'node:test'
import assert from 'node:assert/strict'
import { asset, clearAllCache } from './canli-piksel-node.mjs'
import { surfaceLayer } from '../src/avatar/motion/surface.ts'

// Kaynak WebP'lerden okunan yaka, ip, sürgü ve düğme noktaları.
// Katmanı kaydırmak veya tüm nakşı gizlemek bu testi geçirmemeli.
const marks = [
  ['clothes/blazer', [207, 356], [308, 357], [231, 412], [257, 390], [254, 499]],
  ['clothes/winter_coat', [256, 362], [256, 445]],
  ['pose/v2/cradle-winter-coat-body', [236, 363], [235, 427]],
  ['held/tailored/winter_coat-body-v1', [253, 351], [253, 415]],
  ['goal/yildiz/clothes/winter_coat', [257, 391], [257, 460]],
  ['clothes/raincoat', [256, 382], [256, 435], [256, 491]],
  ['clothes/raincoat-card', [256, 210], [256, 292], [256, 376]],
  ['pose/reach/reach-mid-raincoat-body', [253, 366], [253, 412], [253, 459]],
  ['held/tailored/raincoat-body-v1', [252, 359], [252, 411]],
  ['clothes/hoodie', [228, 401], [284, 400]],
  ['pose/v2/palm-hoodie-body', [183, 340], [221, 340]],
  ['pose/reach/reach-low-tracksuit-body', [255, 349], [262, 450]],
  ['goal/trossard/clothes/tracksuit', [254, 376], [253, 476]],
  ['clothes/knit_sweater', [228, 363], [256, 374]],
  ['held/knit_sweater-body', [218, 337], [255, 349]],
  ['clothes/knit_sweater-card', [192, 162], [254, 194]],
  ['clothes/pajama-card', [222, 198], [303, 196]],
  ['goal/yamal/clothes/pajama', [228, 379], [283, 379]],
  ['pose/reach/reach-mid-vest-body', [258, 418]],
  ['pose/v2/palm-vest-body', [196, 389], [192, 416], [190, 443], [190, 469], [190, 495]],
  ['pose/v2/palm-raincoat-body', [196, 336], [195, 380], [190, 425], [189, 468]],
  ['pose/v2/palm-pajama-body', [200, 356], [195, 410], [193, 466], [182, 454]],
  ['pose/v2/palm-blazer-body', [195, 361], [192, 405], [185, 486]],
  ['pose/v2/palm-plaid-shirt-body', [197, 339], [197, 375], [197, 415], [197, 456], [197, 497]],
  ['pose/reach/reach-low-blazer-body', [202, 359], [309, 359]],
  ['pose/reach/reach-mid-blazer-body', [200, 374], [311, 374]],
  ['goal/icardi/clothes/plaid_shirt', [212, 376], [301, 378]],
  ['goal/trossard/clothes/plaid_shirt', [217, 374], [299, 374]],
]

function maskPath(source) {
  if (source === 'held/tailored/raincoat-body-v1') return 'held/raincoat-cloth-mask.webp'
  return (source.includes('-body') ? source.replace('-body', '-cloth-mask') : source + '_mask') + '.webp'
}

test('desen ön kapama ve yaka parçalarının altında kalır, kumaş boyası ve saydam kenarlar korunur', async () => {
  for (const [name, ...points] of marks) {
    const src = name + '.webp'
    const [image, mask] = await Promise.all([asset(src), asset(maskPath(name))])
    for (const size of [192, 320, 512]) {
      const pixels = key => surfaceLayer(image, mask, { src: key }, size)
        .getContext('2d').getImageData(0, 0, size, size).data
      const before = pixels('karsilastirma')
      const after = pixels(src)
      let oldArea = 0, newArea = 0, alphaChanged = false
      for (let i = 1; i < before.length; i += 4) {
        if (before[i] > 160) oldArea++
        if (after[i] > 160) newArea++
        if (before[i + 2] !== after[i + 2]) alphaChanged = true
      }
      const where = src + ' @ ' + size
      assert(!alphaChanged, where + ' kaynak şeffaflığı değişti')
      assert(newArea > oldArea / 2 && newArea < oldArea, where + ' kumaş alanı')
      for (const [x, y] of points) {
        const index = 4 * (Math.floor(y * size / 512) * size + Math.floor(x * size / 512))
        assert.equal(after[index + 1], 0, where + ' (' + x + ',' + y + ')')
      }
      if (name === 'clothes/blazer') {
        for (const x of [206, 308]) {
          const index = 4 * (Math.floor(398 * size / 512) * size + Math.floor(x * size / 512))
          assert(after[index + 1] >= 250, where + ' yaka iğnesi için katın içi açık olmalı')
        }
      }
    }
    clearAllCache()
  }
})
