import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { createElement as h } from 'react'
import { renderToStaticMarkup as html } from 'react-dom/server'
import { createServer } from 'vite'
import { ITEMS } from '../catalog.ts'
import { FABRICS } from './fabrics.ts'
import { clothMask, rotorBase, surfaceParts } from './surface.ts'
import { embroidery } from './embroidery.ts'

let server, HatArt, FabricArt, FabricMotif, hatBox
before(async () => {
  server = await createServer({
    envFile: false, appType: 'custom', logLevel: 'error',
    server: { middlewareMode: true, ws: false, watch: null },
  })
  ;({ HatArt } = await server.ssrLoadModule('/src/avatar/motion/HatArt.tsx'))
  ;({ FabricArt } = await server.ssrLoadModule('/src/avatar/motion/FabricArt.tsx'))
  ;({ FabricMotif } = await server.ssrLoadModule('/src/avatar/motion/FabricMotif.tsx'))
  ;({ hatBox } = await server.ssrLoadModule('/src/avatar/motion/regions.ts'))
})
after(async () => { await server?.close() })

test('yaka işlemesi yalnız prensesin raf kartında, kumaşın altında ve her renkte kendi kimliğinde', async () => {
  const { ItemPreview } = await server.ssrLoadModule('/src/avatar/Avatar.tsx')
  const cards = (id, colors) => html(h('main', null, ...colors.map(({ id: ccolor }) =>
    h(ItemPreview, { key: ccolor, id, slot: 'clothes', animal: 'fox', seed: 'ornek', equipped: { ccolor } }))))
  const colors = ITEMS.filter(it => it.slot === 'ccolor')
  assert.equal(colors.length, 17)
  const markup = cards('clothes_princess', colors)
  const gradients = [...markup.matchAll(/<linearGradient id="([^"]+)"/g)].map(match => match[1])
  assert.equal(new Set(gradients).size, colors.length * 2)
  for (const id of gradients) assert.ok(markup.includes('url(#' + id + ')'))
  assert.equal(markup.match(/<\/svg><img/g)?.length, colors.length)
  assert.doesNotMatch(cards('clothes_dress', colors), /linearGradient/)
})

test('60 şapka hem ortam hareketi hem bir dokunuş tepkisi taşır', async () => {
  const css = await readFile(new URL('./hats.css', import.meta.url), 'utf8')
  const hats = ITEMS.filter(it => it.slot === 'hat')
  assert.equal(hats.length, 60)
  const families = new Set()
  for (const { id } of hats) {
    const first = html(h(HatArt, { id, pulse: 0 }))
    const tap = html(h(HatArt, { id, pulse: 1 }))
    assert.match(first, /class="hat-art"/, id)
    assert.match(first, /data-hat-motion=/, id)
    assert.doesNotMatch(first, /data-hat-motion="tap"/, id)
    assert.match(tap, /data-hat-motion="tap"/, id)
    for (const [, key] of tap.matchAll(/data-hat-motion="(.*?)"/g)) assert.ok(css.includes("data-hat-motion='" + key + "'"), id + ' ' + key)
    families.add(first)
  }
  assert.ok(families.size >= 25, families.size)
  assert.equal(html(h(HatArt, { id: 'hat_constructor', pulse: 0 })), '')
})

test('yalnız kendi kumaş boyası olan 18 kalıpta tekil tasarım, 16 omuz nakşı ve iki geniş desen var', async () => {
  const textile = ITEMS.filter(it => it.slot === 'clothes' && it.raw.mask)
  assert.deepEqual(Object.keys(FABRICS).sort(), textile.map(it => it.id).sort())
  assert.equal(textile.length, 18)
  const css = await readFile(new URL('./fabric.css', import.meta.url), 'utf8')
  const designs = new Set()
  let marks = 0
  for (const { id } of textile) {
    const first = html(h(FabricArt, { id, pulse: 0 }))
    const odd = html(h(FabricArt, { id, pulse: 1 }))
    const even = html(h(FabricArt, { id, pulse: 2 }))
    assert.match(first, /class="fabric-art"/, id)
    assert.match(odd, /fa-tap-odd/, id)
    assert.match(even, /fa-tap-even/, id)
    assert.ok([...first.matchAll(/class="(fa-[a-z-]+)"/g)].some(([,name]) => css.includes('.' + name + ' ')), id)
    if (first.includes('class="fabric-motif"')) marks++
    designs.add(first)
  }
  assert.equal(marks, 16)
  assert.equal(designs.size, 18)
  assert.equal(html(h(FabricArt, { id: 'clothes_jersey_messi', pulse: 1 })), '')
  assert.equal(html(h(FabricArt, { id: 'constructor', pulse: 1 })), '')
})

test('yeni yakalarda boyama maskesi tanınır, ten yüzeyine nakış uygulanmaz', async () => {
  const poses = JSON.parse(await readFile(new URL('../../../public/av/held/poses.json', import.meta.url), 'utf8'))
  for (const garment of ['football', 'raincoat', 'winter_coat']) {
    const pose = poses['clothes_' + garment]
    assert.match(pose.body, /held\/tailored\//)
    assert.equal(clothMask({ src: pose.body, dyes: [{ mask: pose.skinMask }, { mask: pose.clothMask }] }), pose.clothMask)
    assert.equal(clothMask({ src: pose.body, dyes: [{ mask: pose.skinMask }] }), undefined)
    for (const path of [pose.body, pose.skinMask, pose.clothMask]) {
      const f = await readFile(new URL('../../../public/av/' + path, import.meta.url))
      assert.equal(f.toString('ascii', 8, 12), 'WEBP', path)
    }
  }
})

test('çocuk ve ürün şapkasında konum, kesim ve dönen parçanın mil hizası korunur', () => {
  const head = { src: 'base/child.webp', stage: .8 }
  const hat = { src: 'hat/propeller.webp', dx: 32, dy: 16, scale: .75 }
  const layers = [head, hat]
  assert.equal(rotorBase(layers, false), layers)
  const spinning = rotorBase(layers, true)
  assert.equal(spinning[0], head)
  assert.deepEqual(spinning[1].sourceRows, [76, 512])
  assert.equal(hat.sourceRows, undefined)
  const [part] = surfaceParts(spinning, true, false)
  assert.equal(part.stage, .8)
  assert.deepEqual(part.sourceRows, [76, 512])
  const { x, y, w, h } = hatBox(part, part.stage)
  for (const [value, expected] of [[w, .6], [h, .6], [x, .25], [y, .325]]) assert.ok(Math.abs(value - expected) < 1e-9)
  assert.deepEqual(hatBox({ src: hat.src }), { x: 0, y: 0, w: 1, h: 1 })
})

test('renk değişikliği geometriyi değiştirmez, saçı ve gözlüğü yüzeyin üstünde tutar', () => {
  const parts = [
    { src: 'head.webp' },
    { src: 'clothes/hoodie.webp', mask: 'clothes/hoodie_mask.webp', color: 'eeeeee' },
    { src: 'hair/braids.webp', dx: 6 },
    { src: 'hat/frog.webp', cut: [{ src: 'cut.webp' }] },
    { src: 'glasses/ring.webp', dy: 4, sourceColumns: [0, 512] },
  ]
  const kept = surfaceParts(parts, true, true)
  assert.deepEqual(kept.map(p => p.src), parts.slice(1).map(p => p.src))
  assert.deepEqual(kept, surfaceParts(parts.map(p => ({ ...p, color: '111111' })), true, true))
  assert.equal(kept[1].dx, 6)
  assert.equal(kept[3].dy, 4)
  assert.deepEqual(kept[2].cut, parts[3].cut)
  assert.equal(surfaceParts(parts, true, false).length, 2)
  assert.deepEqual(surfaceParts(parts, false, false), [])
})

test('sağ ya da sol göğüs kapalıysa nakış açık alana taşınır ve gerçek en boy oranını korur', () => {
  const n = 320, rect = [45, 158, 235, 120]
  for (const right of [true, false]) {
    const field = new Uint8ClampedArray(n*n*4)
    for (let y = 158; y < 278; y++) for (let x = 45; x < 280; x++) {
      if (right ? x > 170 : x < 148) field[(y*n+x)*4+3] = 255
    }
    const p = embroidery(field, n, rect, .8, false)
    const cx = rect[0] + p.x * rect[2] / 280, cy = rect[1] + p.y * rect[3] / 190
    const size = p.w * rect[2] / 280
    assert.ok(size > 20)
    assert.ok(Math.abs(size - p.h * rect[3] / 190) < 1e-6)
    assert.ok(right ? cx - size/2 > 170 : cx + size/2 < 148)
    assert.ok(cy + size/2 < n * .8)
  }
  const anchor = embroidery(new Uint8ClampedArray(n*n*4), n, rect, .8, false)
  assert.deepEqual(anchor, { x: 0, y: 0, w: 0, h: 0 })
  assert.equal(html(h(FabricMotif, { id: 'clothes_hoodie', anchor })), '')
})
