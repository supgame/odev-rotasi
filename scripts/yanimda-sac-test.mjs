import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { A, createCanvas } from './canli-piksel-node.mjs'
import { applyAlpha, changedBounds, changes, n, rgba } from './canli-piksel-raster.mjs'
import { drawFore, paintChild, projected, scene, sceneClip } from './canli-piksel-sahne.mjs'

const props = { animal: 'fox', seed: 'canli-piksel', size: 260, pet: true, alive: false }
const base = {
  clothes: 'clothes_tshirt', ccolor: 'ccolor_white', skin: 'skin_tan',
  hcolor: 'hcolor_dark_brown', pet: 'pet_owl', pose: 'pose_side',
}
const forAvatar = (equipped, extra = {}) => createElement(A.Avatar, { ...props, equipped, ...extra })
const markup = renderToStaticMarkup(createElement('div', null, forAvatar(base), forAvatar(base)))
const maskIds = [...markup.matchAll(/<clipPath id="([^"]+)" clipPathUnits="objectBoundingBox">/g)].map(m => m[1])
assert.equal(maskIds.length, 2)
assert.equal(new Set(maskIds).size, 2)
for (const id of maskIds) assert(markup.includes(`url(&quot;#${id}&quot;)`))
assert(markup.includes(`d="${A.SIDE_HEAD_CLIP}"`))

for (const [eq, extra] of [
  [{ pet: undefined }, {}],
  [{ pet: 'pet_cat' }, {}],
  [{ pet: 'pet_dog', pose: 'pose_hug' }, {}],
  [{ pet: 'pet_trex' }, {}],
  [{ pet: 'pet_parrot', pose: 'pose_shoulder' }, {}],
  [{ held: 'held_book' }, {}],
  [{ clothes: 'clothes_jersey_icardi' }, {}],
  [{ clothes: 'clothes_jersey_icardi', pose: 'pose_goal_icardi' }, {}],
  [{}, { legacyPose: true }],
  [{}, { frame: false }],
]) {
  const equipped = { ...base, ...eq }
  const selected = A.sceneOf(props.animal, equipped, props.seed, undefined, extra.frame ?? true,
    extra.frame ?? true, extra.legacyPose)
  assert.equal(selected.sideHeadClip, false, JSON.stringify([eq, extra]))
  assert.notEqual(scene(equipped, selected).clip, 'side-head')
  assert.doesNotMatch(renderToStaticMarkup(forAvatar(equipped, extra)), /data-av-side-head-clip/)
}

async function render(s, size, split, companion = true) {
  const [image, g] = projected(size, s.outer)
  if (companion) await drawFore(g, s.behind, size)
  await paintChild(g, s, size, split)
  if (companion) await drawFore(g, s.fore, size)
  applyAlpha(image, sceneClip(s, size))
  return image
}

const normal = scene({ ...base, hair: 'hair_short' })
assert.equal(normal.clip, 'side-head')
const before = { ...normal, clip: 'ordinary' }
const oldMask = rgba(sceneClip(before, n)), newMask = rgba(sceneClip(normal, n))
const frameOnly = rgba(sceneClip({ ...normal, clip: 'none' }, n))
let stencilGain = 0
let maxCurveAlphaDelta = 0
for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
  const a = (y * n + x) * 4 + 3
  assert(newMask[a] <= frameOnly[a], `Kart aşıldı: ${x},${y}`)
  const delta = newMask[a] - oldMask[a]
  if (x >= n * normal.outer[0] || y >= Math.ceil(n * (normal.outer[1] + .86 * normal.outer[2]))) {
    // SVG yolu ve Canvas yuvarlatılmış çerçevesi aynı eğriyi farklı örnekleyebilir.
    maxCurveAlphaDelta = Math.max(maxCurveAlphaDelta, Math.abs(delta))
    assert(Math.abs(delta) <= 8, `Sağ/alt klip değişti: ${x},${y}`)
  } else if (delta > 0) {
    stencilGain++
  }
}
assert(stencilGain > 0)
const leftGain = delta => {
  const gain = []
  for (let i = 0; i < delta.length; i += 12) if (delta.readUInt32LE(i) % n < n * normal.outer[0]) {
    gain.push(delta.subarray(i, i + 12))
  }
  return Buffer.concat(gain)
}
assert.equal(leftGain(changes(await render(before, n, true), await render(normal, n, true))).length, 0)

const cell = 260
const gap = 10
const label = 23
const sheet = createCanvas(4 * (cell + gap) + gap, 2 * (cell + label + gap) + gap)
const g = sheet.getContext('2d')
g.fillStyle = '#fcfbf5'
g.fillRect(0, 0, sheet.width, sheet.height)
const report = []
for (const [row, hat] of [undefined, 'hat_sailor'].entries()) {
  for (const [column, hair] of ['hair_afro', 'hair_curly_long'].entries()) {
    const after = scene({ ...base, hair, hat })
    const prior = { ...after, clip: 'ordinary' }
    assert.equal(after.clip, 'side-head')
    for (const split of [false, true]) {
      const [oldFrame, nextFrame] = [await render(prior, n, split), await render(after, n, split)]
      const delta = leftGain(changes(oldFrame, nextFrame))
      const [oldChild, nextChild] = [await render(prior, n, split, false), await render(after, n, split, false)]
      assert.deepEqual(delta, leftGain(changes(oldChild, nextChild)), 'Hayvan ilişkisi değişti')
      if (hair === 'hair_afro' && hat) assert.equal(delta.length, 0)
      else assert(delta.length > 0, 'Saç görünümü değişmedi')
      report.push({ hair, hat: hat ?? null, split, pixels: delta.length / 12, bounds: delta.length ? changedBounds(delta) : null })
    }
    for (const [i, s] of [prior, after].entries()) {
      const x = gap + (2 * column + i) * (cell + gap)
      const y = gap + row * (cell + label + gap)
      g.fillStyle = '#153f39'
      g.font = '600 14px sans-serif'
      g.fillText(`${hair === 'hair_afro' ? 'Afro' : 'Uzun bukle'} · ${hat ? 'Şapkalı' : 'Şapkasız'} · ${i ? 'Sonra' : 'Önce'}`, x, y + 16)
      g.fillStyle = '#e9f3ef'
      g.beginPath()
      g.moveTo(x + cell * .02, y + label + cell * .32)
      g.ellipse(x + cell * .42, y + label + cell * .32, cell * .40, cell * .28, 0, Math.PI, 1.5 * Math.PI)
      g.ellipse(x + cell * .58, y + label + cell * .32, cell * .40, cell * .28, 0, 1.5 * Math.PI, 2 * Math.PI)
      g.ellipse(x + cell * .76, y + label + cell * .83, cell * .22, cell * .16, 0, 0, .5 * Math.PI)
      g.ellipse(x + cell * .24, y + label + cell * .83, cell * .22, cell * .16, 0, .5 * Math.PI, Math.PI)
      g.closePath()
      g.fill()
      g.drawImage(await render(s, cell, true), x, y + label)
    }
  }
}
const output = new URL('../.check/sac-cerceve/', import.meta.url)
await mkdir(output, { recursive: true })
await writeFile(new URL('once-sonra-260.png', output), sheet.toBuffer('image/png'))
await writeFile(new URL('olcum.json', output), JSON.stringify({ size: n, stencilGain, maxCurveAlphaDelta, report }, null, 2) + '\n')
console.log(`Yanımdaki saç klibi: ${stencilGain} genişletilmiş maske pikseli, ${report.length} görsel karşılaştırma.`)
