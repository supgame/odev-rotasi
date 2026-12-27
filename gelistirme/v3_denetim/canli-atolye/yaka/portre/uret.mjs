import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { denetle } from './denetle.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../../../../..')
if (!process.argv[2] || process.argv.length > 3) {
  throw new Error('Kullanım: node uret.mjs yeni-cikti-dizini')
}
const source = resolve(here, 'asil')
const dest = resolve(process.argv[2])
mkdirSync(dest)


// Birleştirme maskelerinin koordinatları referans kırpımına göredir.
const left = 41
const top = 272
const width = 430
const height = 240
const shapes = ['oval', 'round', 'heart', 'wide', 'square', 'long']
const variants = {
  football: {
    polygon: '153,33 278,33 283,59 268,107 245,121 188,121 161,107 148,66',
    useClothMask: true,
  },
  overalls: {
    polygon: '158,32 275,32 269,91 265,134 278,185 270,210 161,210 155,186 166,137 164,88',
  },
  striped_tee: {
    polygon: '156,31 276,31 272,76 275,111 275,239 154,239 154,110 159,76',
  },
}

const rgba = (file, extra = []) => magick([file, ...extra, '-depth', '8', 'rgba:-'])
function magick(args, input) {
  return execFileSync('magick', args, { input, maxBuffer: 4 * 1024 * 1024 })
}
const ramp = (value, from, to) => Math.min(1, Math.max(0, (value - from) / (to - from)))
const lerp = (a, b, amount) => a * (1 - amount) + b * amount
const whiteStripe = (rgb, i) => Math.min(rgb[i], rgb[i + 1], rgb[i + 2]) > 136
const write = (file, bytes) => magick([
  '-size', '512x512', '-depth', '8', 'rgba:-', '-define', 'webp:lossless=true', '-define', 'webp:exact=true', file,
], bytes)

const bareHead = Uint8Array.from({ length: 512 * 512 }, () => 255)
for (const shape of shapes) {
  const base = rgba(resolve(root, 'public/av/base/base_' + shape + '_small.webp'))
  for (let i = 0; i < bareHead.length; i++) bareHead[i] = Math.min(bareHead[i], base[i * 4 + 3])
}
function neckSupport(x, y) {
  const i = y * 512 + x
  const overlap = Math.min(bareHead[i], bareHead[i-1], bareHead[i+1], bareHead[i-512], bareHead[i+512])
  return ramp(overlap, 244, 255)
}

function stripeJumps(image, left, right) {
  const bounds = x => {
    const cuts = []
    let previous
    for (let y = 355; y < 505; y++) {
      const i = (y * 512 + x) * 4
      const green = image[i + 3] > 224 && image[i + 1] > image[i] + 4 && image[i + 1] > image[i + 2] + 4
      if (previous !== undefined && green !== previous) cuts.push(y)
      previous = green
    }
    assert.equal(cuts.length, 5, 'Gövdedeki yatay şerit sınırları')
    return cuts
  }
  let jump = 0
  for (let x = left; x < right; x++) {
    const next = bounds(x + 1)
    jump = Math.max(jump, ...bounds(x).map((y, i) => Math.abs(y - next[i])))
  }
  return jump
}

for (const [garment, { polygon, useClothMask }] of Object.entries(variants)) {
  const before = rgba(source + '/' + garment + '.webp')
  const result = Buffer.from(before)
  const maskBefore = useClothMask ? rgba(source + '/' + garment + '_mask.webp') : null
  const maskResult = maskBefore && Buffer.from(maskBefore)

  // ImageGen resmi tek oranla küçülür ve özgün kırpımın başlangıcına oturur.
  const generated = rgba(resolve(here, 'imagegen', garment + '.png'), ['-filter', 'Lanczos', '-resize', String(width)])
  assert.equal(generated.length, width * height * 4)
  const matte = magick(['-size', width + 'x' + height, 'xc:black', '-fill', 'white', '-draw', 'polygon ' + polygon,
    '-blur', '0x5', '-depth', '8', 'gray:-'])
  const touched = new Uint8Array(512 * 512)
  let body = 0, alpha = 0, cloth = 0
  const distance = (at, bg) => Math.max(...[0, 1, 2].map((k) => Math.abs(generated[at + k] - generated[bg + k])))
  const firstCloth = Array.from({ length: width }, (_, x) => {
    const bg = (13 * width + x) * 4
    for (let y = 28; y <= 105; y++) {
      const i = (y * width + x) * 4
      if (distance(i, bg) > 25 && distance(i + 4 * width, bg) > 25) return y
    }
    return 106
  })
  for (let y = 32; y < height && y + top < 512; ++y) {
    for (let x = 130; x < 300; ++x) {
      const j = y * width + x
      const i = ((top + y) * 512 + left + x) * 4
      const at = j * 4
      const bg = (13 * width + x) * 4
      let mix = matte[j] / 255
      if (mix < .02) continue
      if (useClothMask && (whiteStripe(before, i) || whiteStripe(generated, at))) continue
      const edge = distance(at, bg)
      // Nötr fon yalnız yaka ağzında ayrılır. Gövde ve kollar mevcut alfayı korur.
      const oldAlpha = before[i + 3] / 255
      const isNeck = y <= 105 && x > 157 && x < 273
      const patchAlpha = !isNeck ? oldAlpha : y > firstCloth[x] ? 1 : y < firstCloth[x] - 1 ? 0 : ramp(edge, 12, 48)
      // Altındaki ten kenarı örtemediği yerde kumaşın özgün alfası korunur.
      if (patchAlpha < oldAlpha) mix *= neckSupport(left + x, top + y)
      const finalAlpha = lerp(oldAlpha, patchAlpha, mix)
      result[i + 3] = Math.round(finalAlpha * 255)
      if (result[i + 3] > 0) {
        for (let k = 0; k < 3; k++) {
          const opaqueRgb = patchAlpha
            ? Math.max(0, Math.min(255, (generated[at + k] - (1 - patchAlpha) * generated[bg + k]) / patchAlpha))
            : 0
          result[i + k] = Math.round(lerp(oldAlpha * before[i + k], patchAlpha * opaqueRgb, mix) / finalAlpha)
        }
      }
      if (maskResult) {
        const luma = .2126 * generated[at] + .7152 * generated[at + 1] + .0722 * generated[at + 2]
        const dye = result[i + 3] ? Math.round(lerp(maskBefore[i], 255 * patchAlpha * ramp(luma, 20, 41), mix)) : 0
        maskResult.fill(dye, i, i + 3)
      }
      touched[i / 4] = 1
    }
  }
  const file = dest + '/' + garment + '.webp'
  write(file, result)
  if (maskResult) write(dest + '/' + garment + '_mask.webp', maskResult)

  const decoded = rgba(file)
  const decodedMask = maskResult && rgba(dest + '/' + garment + '_mask.webp')
  for (let i = 0; i < before.length; i += 4) {
    const aDiff = before[i + 3] !== decoded[i + 3]
    const bDiff = aDiff || ((before[i+3] || decoded[i+3]) && !before.subarray(i, i + 3).equals(decoded.subarray(i, i + 3)))
    const mDiff = decodedMask && !maskBefore.subarray(i, i + 4).equals(decodedMask.subarray(i, i + 4))
    if (aDiff) {
      alpha++
      assert.ok(Math.floor(i / 4 / 512) < top + 107, 'alpha only changes at the neck opening')
    }
    if (bDiff) body++
    if (mDiff) cloth++
    if (bDiff || mDiff) assert.ok(touched[i / 4], 'pixels outside the registered patch remain unchanged')
    if (useClothMask && whiteStripe(before, i) && before[i + 3]) assert.ok(!bDiff && !mDiff, 'white shoulder bands remain unchanged')
    if (decodedMask) assert.ok(decodedMask[i] === decodedMask[i + 1] && decodedMask[i] === decodedMask[i + 2])
  }
  assert.ok(body && alpha && (!useClothMask || cloth))
  console.log(garment, { body, alpha, cloth, outside: 0 })
  if (garment === 'striped_tee') {
    const columns = [[211, 225], [286, 300]]
    const jumpsBefore = columns.map(([l, r]) => stripeJumps(before, l, r))
    const jumpsAfter = columns.map(([l, r]) => stripeJumps(decoded, l, r))
    assert.ok(jumpsBefore.every(jump => jump >= 4) && jumpsAfter.every(jump => jump <= 2),
      'Şerit geçişi iki onarım bölgesinde de yumuşamalı')
    console.log('Şerit sıçraması (piksel)', jumpsBefore, '→', jumpsAfter)
  }
}

await denetle({ root, source, dest, garments: Object.keys(variants) })
