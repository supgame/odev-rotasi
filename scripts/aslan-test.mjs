// node --test scripts/aslan-test.mjs — aslan webp katmanlarının yerleşimi ve ağız yaması. ImageMagick 7 ister.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const path = (p) => fileURLToPath(new URL('../' + p, import.meta.url))
const load = (p) => {
  const file = path(p)
  const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', file]).toString().split(' ').map(Number)
  const data = execFileSync('magick', [file, '-depth', '8', 'rgba:-'], { maxBuffer: 1 << 26 })
  assert.equal(data.length, w * h * 4, p)
  return { w, h, data }
}
const json = (p) => JSON.parse(readFileSync(path(p), 'utf8'))
/** Koşulu sağlayan piksellerin [x, y, genişlik, yükseklik] kutusu. */
const box = (img, hit) => {
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (hit((y * img.w + x) * 4)) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
  }
  return [x0, y0, x1 - x0 + 1, y1 - y0 + 1]
}
const solid = (img, min = 128) => box(img, (i) => img.data[i + 3] >= min)
// Tam saydam pikselin RGB değeri görünmez; kodlayıcı onu serbestçe yazar.
const same = (a, b, i) => (a.data[i + 3] === 0 && b.data[i + 3] === 0) || a.data.compare(b.data, i, i + 4, i, i + 4) === 0

const rest = load('public/av/held/pet-lion-rest.webp')
const roar = load('public/av/held/pet-lion-roar.webp')
const cradle = load('public/av/pose/v2/cradle-lion-pet.webp')
const detail = load('public/av/pose/v2/cradle-lion-detail.webp')
const reaction = load('public/av/pose/v2/cradle-lion-roar.webp')
const card = load('public/av/pet/lion.webp')
const master = load('gelistirme/v3_denetim/aralik15-sabah/aslan/normal.png')

test('tuval, alt çizgi, yükseklik, merkez ve kaynak oranı', () => {
  const [, , mw, mh] = solid(master)
  for (const [img, size, height, bottom, center] of [[rest, 512, 225, 472, 285.5], [card, 256, 234, 245, 128]]) {
    assert.deepEqual([img.w, img.h], [size, size])
    const [x, y, w, h] = solid(img)
    assert.equal(h, height)
    assert.equal(y + h, bottom)
    assert.ok(Math.abs(x + w / 2 - center) <= 1, `merkez ${x + w / 2}`)
    assert.ok(Math.abs(w / h / (mw / mh) - 1) < 0.01, `oran ${w}x${h}`)
  }
})

test('neredeyse görünmez alfa artığı yok', () => {
  for (const img of [rest, roar, card]) {
    const a = solid(img, 1), b = solid(img)
    for (let k = 0; k < 4; k++) assert.ok(Math.abs(a[k] - b[k]) <= 2, `${a} / ${b}`)
  }
})

test('tepki yalnız ağız çevresinde değişir, alfa aynıdır', () => {
  assert.ok(rest.data.equals(cradle.data), 'kucak ve Elimde aynı çizim')
  const [x, y, w, h] = box(rest, (i) => !same(rest, roar, i))
  assert.ok(w > 10 && w <= 45 && h > 10 && h <= 36, `${w}x${h}`)
  assert.ok(x >= 232 && x + w <= 274 && y >= 303 && y + h <= 339, `${x},${y}`)
  for (let i = 3; i < rest.data.length; i += 4) assert.equal(roar.data[i], rest.data[i])
})

test('kucak ağız yamaları aynı kutuda ve alttaki çizimle birebir', () => {
  const place = solid(detail, 1)
  assert.deepEqual(solid(reaction, 1), place)
  const [x, y, w, h] = place
  for (const [patch, full] of [[detail, rest], [reaction, roar]]) {
    for (let py = y; py < y + h; py++) for (let px = x; px < x + w; px++) assert.ok(same(patch, full, (py * 512 + px) * 4), `${px},${py}`)
  }
  // Yama, karelerin farkının tamamını kapatır: tepki yaması giyince tam tepki karesi elde edilir.
  for (let i = 0; i < rest.data.length; i += 4) if (!same(rest, roar, i)) assert.ok(reaction.data[i + 3] === roar.data[i + 3])
})

test('manifest dokunma alanı, dönme noktası ve sınırlar çizimle uyumlu', () => {
  const lion = json('public/av/pose/v2/manifest.json').companions.lion
  const { scale, dx, dy } = lion.petPlace
  const scene = (x, y) => [(x - 256) * scale + 256 + dx, (y - 256) * scale + 256 + dy]
  const [x, y, w, h] = solid(rest, 1)
  const want = [...scene(x, y), w * scale, h * scale]
  lion.petRect.forEach((v, k) => assert.ok(Math.abs(v - want[k]) <= 1.5, `petRect ${lion.petRect} / ${want}`))
  const [px, py, pw, ph] = solid(detail, 1)
  const mouth = scene(px + pw / 2, py + ph / 2)
  lion.reaction.pivot.forEach((v, k) => assert.ok(Math.abs(v - mouth[k]) <= 3, `pivot ${lion.reaction.pivot} / ${mouth}`))
  const bounds = json('public/av/held/pet-frames.json').lion.bounds
  assert.deepEqual(bounds, [x, y, w, h].map((v) => v / 512))
})
