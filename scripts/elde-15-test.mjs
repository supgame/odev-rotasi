// node --test scripts/elde-15-test.mjs
// Piksel testi için npm ci yeterlidir. Özel Canvas kurulumu için UYUM_CANVAS verilebilir.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import react from '@vitejs/plugin-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { build } from 'vite'

const root = new URL('../', import.meta.url)
const art = JSON.parse(await readFile(new URL('public/av/held/art.json', root), 'utf8'))
const poses = JSON.parse(await readFile(new URL('public/av/held/poses.json', root), 'utf8'))
const oldKinds = ['football', 'book', 'toycar', 'flower', 'kite']
const newKinds = ['camera', 'basketball', 'plant', 'gift', 'boat']
const kinds = [...oldKinds, ...newKinds]
const entries = [
  "export { HELD_ACTION, heldArt, heldKind, heldPetPlacement, heldStringPath, heldStringPoints } from '/src/avatar/held.ts'",
  "export { sceneParts } from '/src/avatar/Avatar.tsx'",
  "export { ITEMS } from '/src/avatar/catalog.ts'",
  "export { HeldScene } from '/src/avatar/HeldScene.tsx'",
]
const [bundle] = await build({
  root: fileURLToPath(root), configFile: false, envFile: false, mode: 'test', base: './', logLevel: 'error',
  plugins: [react(), {
    name: 'elde-test-entry',
    resolveId(id) { if (id.endsWith('elde-test-entry')) return '\0elde-test-entry' },
    load(id) { if (id === '\0elde-test-entry') return entries.join('\n') },
  }],
  build: {
    write: false, minify: false, lib: { entry: 'elde-test-entry', formats: ['es'] },
    rolldownOptions: {
      external: /^react(?:\/|$)/,
      output: { codeSplitting: false, paths: (id) => import.meta.resolve(id) },
    },
  },
})
const js = bundle.output.find((output) => output.type === 'chunk').code
const { HELD_ACTION, heldArt, heldKind, heldPetPlacement, heldStringPath, heldStringPoints, HeldScene, sceneParts, ITEMS } =
  await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))

const srcParts = (a) => [a.item, a.fixed, a.page, a.top, a.burst].filter(Boolean)
const assetURL = (asset) => new URL('public/av/' + asset, root)
const render = (kind, playing) => renderToStaticMarkup(createElement(HeldScene, {
  art: heldArt(kind, 'hair_afro'), kind, playing, style: { top: 8, left: -9, width: 280, height: 280 },
  front: 'front-test', cordOcclusion: 'hair-test',
}))

test('Beş eski ve beş yeni kimlik tekillerdir, tüm çizim dosyaları vardır', async () => {
  assert.deepEqual(Object.keys(art).toSorted(), kinds.toSorted())
  assert.deepEqual(ITEMS.filter((item) => item.slot === 'held').map((item) => item.id).toSorted(),
    kinds.map((kind) => 'held_' + kind).toSorted())
  assert.equal(heldKind('held_missing'), undefined)
  assert.equal(heldKind('held_constructor'), undefined)
  assert.equal(heldKind('camera'), undefined)
  for (const kind of kinds) {
    assert.equal(heldKind('held_' + kind), kind)
    assert.ok(HELD_ACTION[kind], kind)
    const [x, y, w, h] = art[kind].target
    assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1 && y + h <= 1, kind)
    for (const asset of srcParts(art[kind])) {
      const bytes = await readFile(assetURL(asset))
      assert.ok(bytes.length > 100, asset)
      if (asset.endsWith('.svg')) assert.match(bytes.toString(), /viewBox="0 0 512 512"/, asset)
    }
  }
})

test('Durağan katmanlar korunur, sayfa ve patlama efektleri dokununca çizilir', async () => {
  const css = await readFile(new URL('src/avatar/heldScene.css', root), 'utf8')
  for (const kind of kinds) {
    const still = render(kind, false)
    const playing = render(kind, true)
    assert.ok(still.includes('./av/' + art[kind].item), kind)
    assert.match(still, /av-held-touch[^>]*mask-image:url\(&quot;front-test/)
    assert.ok(!still.includes('av-held-playing'), kind)
    assert.ok(playing.includes('av-held-playing'), kind)
    if (art[kind].top) assert.ok(still.includes('./av/' + art[kind].top), kind)
    for (const src of [art[kind].page, art[kind].burst].filter(Boolean)) {
      assert.ok(!still.includes(src), src)
      assert.ok(playing.includes('./av/' + src), src)
    }
    if (newKinds.includes(kind)) {
      assert.match(css, new RegExp('\\.av-held-playing\\.av-held-' + kind + ' .*\\{ animation:'), kind)
    }
  }
})

test('Uçurtma ipi makaradan ayrılır ve saç varyantlarında uçurtmanın bağlı kaldığı noktayı izler', () => {
  const base = heldArt('kite')
  for (const hair of [undefined, 'hair_short', 'hair_afro', 'hair_curly_long']) {
    const kite = heldArt('kite', hair)
    const points = heldStringPoints(kite.string)
    assert.deepEqual(points[0], [270, 428])
    assert.deepEqual(points.at(-1), [kite.pivot[0] * 512 + (kite.place?.[0] ?? 0), kite.pivot[1] * 512])
    assert.match(heldStringPath(kite.string), /^M 270 428 (C [\d. ]+){3}$/)
    const [left, top, w, h] = kite.string.bridge
    const overSleeve = points.filter(([x]) => x > 277 && x < 365)
    assert.ok(overSleeve.length && overSleeve.every(([x, y]) =>
      y < 417 && x > left && x < left + w && y > top && y < top + h
    ), 'İp makaranın üstünden çıkmalı ve manşetin içinde kaybolmamalı.')
    assert.ok(points.every(([x, y]) => x > 0 && x < 512 && y > 0 && y < 512), hair)
  }
  assert.deepEqual(heldArt('kite'), base)
  const kite = render('kite', false)
  assert.match(kite, /av-held-string-back/)
  assert.match(kite, /av-held-string-front[^>]*mask-image:[^>]*hair-test[^>]*mask-composite:subtract/)
  assert.match(kite, /clip-path="url\(#held-string-/)
  assert.ok(heldPetPlacement('cat', 'cat-test', false, 'kite').left > heldPetPlacement('cat', 'cat-test', false, 'book').left)
})

test('Öğrenci avatarı her katalog nesnesini kıyafetin ayrı el çizimiyle seçer', () => {
  const clothes = ITEMS.filter((item) => item.slot === 'clothes' && poses[item.raw.template ?? item.id])
  assert.ok(clothes.length >= 25)
  for (const item of clothes) {
    const pose = poses[item.raw.template ?? item.id]
    for (const kind of kinds) {
      const equipment = { clothes: item.id, held: 'held_' + kind, pose: 'pose_side' }
      const scene = sceneParts('cat', equipment, 'elde-test')
      assert.equal(scene.mode, 'elimde', item.id + '/' + kind)
      assert.equal(scene.heldObject.item, art[kind].item)
      assert.equal(scene.heldPose.body.src, pose.body)
      assert.equal(scene.heldPose.front.src, pose.front)
    }
  }
})

test('25 kıyafette nesneler her iki el maskesine değer ve temas gölgeleri parmaklarda kalır', async () => {
  const { createCanvas, loadImage } =
    (await import(process.env.UYUM_CANVAS ?? '@napi-rs/canvas')).default
  const pixels = new Map()
  const size = 512
  const rgba = (ctx) => ctx.getImageData(0, 0, size, size).data
  async function readPixels(asset) {
    if (!pixels.has(asset)) {
      const ctx = createCanvas(size, size).getContext('2d')
      ctx.drawImage(await loadImage(await readFile(assetURL(asset))), 0, 0)
      pixels.set(asset, rgba(ctx))
    }
    return pixels.get(asset)
  }
  const objects = new Map()
  for (const [kind, a] of Object.entries(art)) {
    const ctx = createCanvas(size, size).getContext('2d')
    if (a.fixed) ctx.drawImage(await loadImage(await readFile(assetURL(a.fixed))), 0, 0)
    if (a.place) {
      const [dx, dy, scale, degree] = a.place
      const [x, y] = a.pivot.map((p) => p * size)
      ctx.translate(dx + x, dy + y)
      ctx.rotate(degree * Math.PI / 180)
      ctx.scale(scale, scale)
      ctx.translate(-x, -y)
    }
    ctx.drawImage(await loadImage(await readFile(assetURL(a.item))), 0, 0)
    objects.set(kind, rgba(ctx))
  }
  for (const [clothes, pose] of Object.entries(poses)) {
    const [front, skin] = await Promise.all([readPixels(pose.front), readPixels(pose.frontSkinMask)])
    const hands = [[], []]
    for (let p = 0; p < size ** 2; p++) {
      const idx = p * 4
      if (front[idx + 3] >= 128 && skin[idx] * skin[idx + 3] / 255 >= 128) hands[Number(p % size >= 256)].push(idx)
    }
    for (const [kind, a] of Object.entries(art)) {
      for (const [x, y] of a.touch ?? []) {
        assert.ok(front[(y * size + x) * 4 + 3] >= 128, `${clothes}/${kind}: gölge (${x}, ${y})`)
      }
      const item = objects.get(kind)
      for (const [side, points] of hands.entries()) {
        const overlap = points.filter((idx) => item[idx + 3] >= 128)
        assert.ok(overlap.length > 45, `${clothes}/${kind}: el ${side}, ${overlap.length} piksel`)
      }
    }
  }
})
