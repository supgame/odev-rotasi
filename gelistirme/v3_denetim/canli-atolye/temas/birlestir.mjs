import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const width = 512
const height = 512
const area = { left: 165, right: 338, top: 438, bottom: 511 }
const paths = new URL('.', import.meta.url)
const { values: options } = parseArgs({
  options: {
    output: { type: 'string' },
    comparison: { type: 'string' },
    'mask-dir': { type: 'string' },
  },
})
assert(options.output, 'Kullanım: node birlestir.mjs --output <katman.webp> [--comparison <karsilastirma.png>] [--mask-dir <dizin>]')
const maskDir = options['mask-dir'] ?? fileURLToPath(new URL('../../../../public/av/pose/reach/', paths))
const beforePath = fileURLToPath(new URL('orijinal.webp', paths))
const patchPath = fileURLToPath(new URL('imagegen.png', paths))
const afterPath = resolve(options.output)
const comparisonPath = options.comparison && resolve(options.comparison)
assert(afterPath !== comparisonPath, 'Katman ve karşılaştırma yolları ayrı olmalı.')

function magick(args, input) {
  return execFileSync('magick', args, { input, maxBuffer: 2 ** 23 })
}

function decode(path, resize = [], input) {
  const pixels = magick([path, ...resize, '-depth', '8', 'rgba:-'], input)
  assert.equal(pixels.length, width * height * 4)
  return pixels
}

const source = decode(beforePath)
const patch = decode(patchPath, ['-resize', '512x512'])
const cloth = decode(join(maskDir, 'reach-low-tshirt-cloth-mask.webp'))
const skin = decode(join(maskDir, 'reach-low-tshirt-skin-mask.webp'))

function index(x, y) {
  return (y * width + x) * 4
}

function interior(x, y) {
  const i = index(x, y)
  return cloth[i] === 255 && skin[i] === 0 && source[i + 3] >= 250 && patch[i + 3] >= 250
}

function smoothStep(amount) {
  const t = Math.max(0, Math.min(1, amount))
  return t * t * (3 - 2 * t)
}

function weight(x, y) {
  if (x < area.left || x > area.right || y < area.top || y > area.bottom) return 0
  for (let d = -2; d <= 2; d++) {
    if (!interior(x + d, y)) return 0
  }
  let distance = 6
  for (let d = 3; d < 6; d++) {
    if (!interior(x - d, y) || !interior(x + d, y)) {
      distance = d
      break
    }
  }
  const upperFade = smoothStep((y - area.top) / (478 - area.top))
  const sideFade = smoothStep((distance - 2) / 4)
  return upperFade * sideFade
}

const output = Buffer.from(source)
for (let y = area.top; y <= area.bottom; y++) {
  for (let x = area.left; x <= area.right; x++) {
    const mix = weight(x, y)
    if (!mix) continue
    const i = index(x, y)
    for (let channel = 0; channel < 3; channel++) {
      const base = source[i + channel]
      const generated = Math.max(0, patch[i + channel] - 5)
      output[i + channel] = Math.round(base + (generated - base) * mix)
    }
  }
}

const webp = magick(['-size', '512x512', '-depth', '8', 'rgba:-', '-define', 'webp:lossless=true',
  '-define', 'webp:exact=true', 'webp:-'], output)

const result = decode('webp:-', [], webp)
assert(result.equals(output), 'WebP must preserve all raw RGBA values')
const report = { width, height, alphaChanged: 0, outsideChanged: 0, rgbChanged: 0, maxRgbDifference: 0 }
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = index(x, y)
    if (source[i + 3] !== result[i + 3]) report.alphaChanged++
    const diff = Math.max(...[0, 1, 2].map(k => Math.abs(source[i + k] - result[i + k])))
    if (!diff) continue
    if (!weight(x, y) || !interior(x, y)) report.outsideChanged++
    report.rgbChanged++
    report.maxRgbDifference = Math.max(report.maxRgbDifference, diff)
  }
}
assert.equal(report.alphaChanged, 0)
assert.equal(report.outsideChanged, 0)
assert(report.rgbChanged > 0)
writeFileSync(afterPath, webp)
console.log(JSON.stringify(report, null, 2))

if (comparisonPath) {
  magick([beforePath, afterPath, '-background', '#f8f8f8', '-alpha', 'remove',
    '-alpha', 'off', '+append', comparisonPath])
}
