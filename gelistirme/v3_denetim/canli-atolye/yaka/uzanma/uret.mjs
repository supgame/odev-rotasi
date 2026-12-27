import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sinamayiYap } from './denetle.mjs'

const here = dirname(fileURLToPath(import.meta.url))
if (!process.argv[2] || process.argv.length > 3) {
  throw new Error('Kullanım: node uret.mjs yeni-cikti-dizini')
}
const output = resolve(process.argv[2])
mkdirSync(output)
const source = resolve(here, 'asil')
const left = 81
const top = 275
const width = 350
const height = 231

// Sınırlar kumaştaki bozukluğun etrafındaki yerel birleştirme maskeleridir.
const details = {
  'reach-low-football': {
    polygon: '126,34 214,34 220,50 212,76 200,88 144,88 129,79 120,58',
    football: true,
  },
  'reach-mid-football': {
    polygon: '125,41 214,41 222,57 214,86 203,105 143,105 127,91 119,64',
    football: true,
  },
  'reach-low-striped_tee': {
    polygon: '119,40 221,40 221,69 219,116 220,153 124,153 123,101 121,75',
  },
  'reach-mid-striped_tee': {
    polygon: '120,49 222,49 223,81 222,118 218,170 126,170 122,116 122,79',
  },
}

function magick(args, input) {
  return execFileSync('magick', args, { input, maxBuffer: 4 * 1024 * 1024 })
}
const rgba = (file, extra = []) => magick([file, ...extra, '-depth', '8', 'rgba:-'])
const fit = (value, from, to) => Math.min(1, Math.max(0, (value - from) / (to - from)))
const mix = (keep, patch, weight) => Math.round(keep * (1 - weight) + patch * weight)
const rgbMin = (bytes, i) => Math.min(bytes[i], bytes[i + 1], bytes[i + 2])
function write(file, bytes) {
  magick(['-size', '512x512', '-depth', '8', 'rgba:-', '-define', 'webp:lossless=true',
    '-define', 'webp:exact=true', file], bytes)
}
const neighborhood = [0, -4, 4, -2048, 2048]

function stripeJump(image, mid, start, end) {
  const cuts = x => {
    let previous
    const boundaries = []
    for (let y = mid ? 63 : 53; y <= 160; y++) {
      const i = ((y + top) * 512 + x + left) * 4
      const green = image[i + 1] > image[i] + 4 && image[i + 1] > image[i + 2] + 4
      if (previous !== undefined && green !== previous) boundaries.push(y)
      previous = green
    }
    assert.equal(boundaries.length, mid ? 3 : 4, 'Şerit sınırı sayısı')
    return boundaries
  }
  let jump = 0
  for (let x = start; x < end; x++) {
    const right = cuts(x + 1)
    jump = Math.max(jump, ...cuts(x).map((y, i) => Math.abs(y - right[i])))
  }
  return jump
}

for (const [name, { polygon, football }] of Object.entries(details)) {
  const before = rgba(resolve(source, name + '-body.webp'))
  const skin = rgba(resolve(source, name + '-skin-mask.webp'))
  const cloth = football ? rgba(resolve(source, name + '-cloth-mask.webp')) : undefined
  const result = Buffer.from(before)
  const newCloth = cloth && Buffer.from(cloth)
  const generated = rgba(resolve(here, 'imagegen', name + '.png'),
    ['-filter', 'Lanczos', '-resize', String(width)])
  const generatedHeight = generated.length / (width * 4)
  assert.ok(Math.abs(generatedHeight - height) < 12)
  const matte = magick(['-size', width + 'x' + height, 'xc:black', '-fill', 'white',
    '-draw', 'polygon ' + polygon, '-blur', '0x4', '-depth', '8', 'gray:-'])
  const touched = new Uint8Array(512 * 512)

  for (let y = 30; y < 177; y++) {
    for (let x = 104; x < 238; x++) {
      const i = ((top + y) * 512 + left + x) * 4
      const patch = (y * width + x) * 4
      const weight = matte[y * width + x] / 255
      if (weight < .02 || before[i + 3] < 245 || neighborhood.some(o => skin[i + o] > 2)) continue
      if (football && (rgbMin(before, i) > 137 || rgbMin(generated, patch) > 137)) continue
      const [r, g, b] = generated.subarray(patch, patch + 3)
      if (football && r - b > 26) continue
      for (let k = 0; k < 3; k++) result[i + k] = mix(before[i + k], generated[patch + k], weight)
      if (newCloth) {
        const luma = .2126 * r + .7152 * g + .0722 * b
        newCloth.fill(mix(cloth[i], 255 * fit(luma, 20, 49), weight), i, i + 3)
      }
      touched[i / 4] = 1
    }
  }
  const bodyPath = resolve(output, name + '-body.webp')
  write(bodyPath, result)
  const actual = rgba(bodyPath)
  let bodyDiff = 0, maskDiff = 0
  if (newCloth) write(resolve(output, name + '-cloth-mask.webp'), newCloth)
  const dye = newCloth && rgba(resolve(output, name + '-cloth-mask.webp'))
  assert.equal(actual.length, 512 * 512 * 4)
  for (let i = 0; i < before.length; i += 4) {
    const changed = before[i + 3] > 0 && !before.subarray(i, i + 3).equals(actual.subarray(i, i + 3))
    const changedMask = dye && !dye.subarray(i, i + 4).equals(cloth.subarray(i, i + 4))
    assert.equal(actual[i + 3], before[i + 3], name + ' alfa')
    if (changed || changedMask) {
      assert.ok(touched[i / 4] && skin[i] <= 2, name + ' ten veya yama dışı')
      if (football) assert.ok(rgbMin(before, i) <= 137, name + ' beyaz şerit')
    }
    if (dye) assert.equal(dye[i + 3], cloth[i + 3], name + ' boya alfası')
    if (changedMask) assert.ok(dye[i] === dye[i + 1] && dye[i] === dye[i + 2], name + ' yamanın boya kanalları')
    if (changed) bodyDiff++
    if (changedMask) maskDiff++
  }
  assert.ok(bodyDiff > 500 && (!football || maskDiff > 100), name + ' yama')
  console.log(name, { kumaş: bodyDiff, boya: maskDiff, alfa: 0, etkinTen: 0, yamaDışı: 0 })
  if (!football) {
    const mid = name.includes('-mid-')
    const columns = [[135, 147], [196, 211]]
    const previous = columns.map(([l, r]) => stripeJump(before, mid, l, r))
    const current = columns.map(([l, r]) => stripeJump(actual, mid, l, r))
    assert.ok(previous.every((jump, i) => jump > current[i]) && current.every(jump => jump <= 2), name + ' şerit çentiği')
    console.log('Şerit sıçraması (piksel)', previous, '→', current)
  }
}

await sinamayiYap({ source, output, root: resolve(here, '../../../../..') })
