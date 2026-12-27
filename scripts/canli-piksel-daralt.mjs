// Bir kanalda renk üretemeyen katmanı yalnız gerçek alfa sınırı o
// kanalın bütün kaynaklarından ayrıysa çıkar. Çakışma, özgün çizicide kalır.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { A, asset, createCanvas } from './canli-piksel-node.mjs'

const footprints = new Map()
const narrowed = new Map()
let hatAliases

async function equalHatAlpha() {
  const shapes = new Map(), aliases = new Map()
  for (const { raw } of A.ITEMS.filter(item => item.slot === 'hat')) {
    const image = await asset(raw.layer)
    const c = createCanvas(image.width, image.height)
    const g = c.getContext('2d')
    g.drawImage(image, 0, 0)
    const d = g.getImageData(0, 0, c.width, c.height).data
    const alpha = Buffer.alloc(d.length / 4)
    for (let i = 0; i < alpha.length; i++) alpha[i] = d[i * 4 + 3]
    const hash = createHash('sha256').update(c.width + '×' + c.height).update(alpha).digest('hex')
    const previous = shapes.get(hash)
    if (previous) {
      assert.ok(previous.alpha.equals(alpha))
      aliases.set(raw.layer, previous.src)
    } else shapes.set(hash, { src: raw.layer, alpha })
  }
  return aliases
}

function memo(map, key, make, limit) {
  let result = map.get(key)
  if (result) return result
  result = make()
  map.set(key, result)
  if (map.size > limit) map.delete(map.keys().next().value)
  return result
}

function footprint(part, stage, n) {
  const layer = { ...part, stage }
  const key = JSON.stringify([n, layer])
  return memo(footprints, key, async () => {
    const img = await A.draw([layer], n, 'surfaces')
    const d = img.getContext('2d').getImageData(0, 0, n, n).data
    let left = n, right = -1, top = n, bottom = -1
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (!d[(y * n + x) * 4 + 3]) continue
      left = Math.min(left, x); right = Math.max(right, x)
      top = Math.min(top, y); bottom = Math.max(bottom, y)
    }
    return [left, right, top, bottom]
  }, 12_000)
}

const overlap = ([a, b, c, d], [x, u, y, v]) => a <= u && x <= b && c <= v && y <= d
const target = (layer, kind) => kind === 'hat' ? layer.src.startsWith('hat/') && !layer.mask : !!layer.mask

function channelKey(key, kind) {
  if (!key) return ''
  return memo(narrowed, kind + key, async () => {
    const parsed = JSON.parse(key)
    const { n, bottom, cover, roundedFrame } = parsed
    const hasHat = parsed.layers.some(layer => layer.src.startsWith('hat/'))
    const aliases = hasHat && !process.env.UYUM_NO_HAT_ALPHA_ALIAS
      ? await (hatAliases ??= equalHatAlpha()) : undefined
    // Yalnız tek renkli yüzey geçişinde renk varyantını eşle. Gerçek
    // kaplamada şapkanın rengi ve her parça dönüşümü aynen kalır.
    const layers = parsed.layers.map(layer => aliases?.has(layer.src) && !layer.mask
      ? { ...layer, src: aliases.get(layer.src) } : layer)
    const stage = layers[0]?.stage
    const active = layers.map(layer => target(layer, kind))
    if (!active.some(Boolean)) return ''
    const pixelBoxes = await Promise.all(layers.map(layer => footprint(layer, stage, n)))
    const targets = pixelBoxes.filter((_, i) => active[i])
    const kept = layers.filter((_, i) => active[i] || targets.some(box => overlap(pixelBoxes[i], box)))
      .map((layer, i) => ({ ...layer, stage: i === 0 ? stage : undefined }))
    return JSON.stringify({ cover: kind === 'cloth' ? cover : undefined, roundedFrame: kind === 'cloth' ? roundedFrame : undefined,
      layers: kept, hat: kind === 'hat', cloth: kind === 'cloth', n, bottom: kind === 'hat' ? 1 : bottom })
  }, 2_500)
}

export async function regionFor(key, kind, render, verify) {
  const reduced = await channelKey(key, kind)
  const area = reduced ? (await render(reduced))[kind] : undefined
  if (verify) {
    const original = (await render(key))[kind]
    assert.deepEqual(area, original, 'Daraltılan katman dizisi üretim maskesinden farklı: ' + kind)
  }
  return area
}
