import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { visibleRows } from '../src/avatar/motion/embroidery.ts'
import { A, loadImage } from './canli-piksel-node.mjs'
import { drawFore, place, projected, scene, sceneClip } from './canli-piksel-sahne.mjs'
import { motif } from './canli-piksel-raster.mjs'

test('iki v2 pozunda çerçevenin alt köşeleri ve kesim payı kumaşı sınırlar', async () => {
  const css = await readFile(new URL('../src/avatar/poseV2.css', import.meta.url), 'utf8')
  assert.match(css, /\.av-v2\s*\{[^}]*inset\(0 0 1% round 0 0 23% 23% \/ 0 0 15% 15%\)/)
  for (const name of ['palm', 'cradle']) {
    const rows = visibleRows(undefined, 320, 'pose/v2/' + name + '-blazer-body.webp')
    assert.equal(rows[160], Math.floor(320 * .99) - 2)
    assert(rows[0] < rows[40] && rows[40] < rows[160])
    assert.deepEqual([...rows], [...rows].reverse())
  }
  assert.equal(visibleRows(undefined, 320, 'clothes/blazer.webp'), undefined)
})

test('başörtüsü ve taçla Avucumda kitap nakışı baskı alanı ve ekran içinde görünür kalır', async () => {
  for (const hat of [undefined, 'hat_crown', 'hat_wizard_purple', 'hat_propeller']) {
    const eq = { clothes: 'clothes_blazer', hair: 'hair_headscarf', skin: 'skin_tan', hat,
      pet: 'pet_chick', pose: 'pose_side' }
    const s = scene(eq)
    assert.equal(s.clip, 'pilot')
    const key = A.regionKey(s.content, !!eq.hat, true, 320, 1, s.occlusion, s.roundedFrame)
    const area = (await A.getRegions(key)).cloth
    const cloth = await loadImage(area.image)
    const book = await motif(area, eq.clothes)
    const [x, y, w, h] = s.box
    const box = [x + area.x * w, y + area.y * h, area.w * w, area.h * h]
    const label = hat ?? 'şapkasız'
    const width = box[2] * s.outer[2] * 260 * area.anchor.w / 280
    assert(width >= 20, label + ' · nakış genişliği ' + width)
    for (const size of [128, 160, 260, 320]) {
      const pixels = canvas => canvas.getContext('2d').getImageData(0, 0, size, size).data
      function paint(image, bounds) {
        const [canvas, context] = projected(size, s.outer)
        place(context, image, bounds, size)
        return pixels(canvas)
      }
      const [front, fg] = projected(size, s.outer)
      await drawFore(fg, s.fore, size)
      const layer = pixels(front)
      const raw = paint(book, box)
      const fabric = paint(cloth, s.box)
      const mask = pixels(sceneClip(s, size))
      let visible = 0
      for (let i = 3; i < raw.length; i += 4) {
        if (raw[i] * fabric[i] * (255 - layer[i]) < 127.5 * 255 ** 2) continue
        visible++
        assert(mask[i] >= 128, label + ' · ' + size + ' px kitap alt kenarda kesildi')
      }
      assert(visible > 0, label + ' · ' + size + ' px kitap örtüldü')
    }
  }
})

test('yaka, kol ve kışlık montta işlemeye ayrılan alan saçla daralınca da kullanılabilir', async () => {
  // Kadraj payını açmak tek başına yetmez. Portrede küçük bir işaretin
  // kaybolduğu örneklerde kareyi dolduran gerçek nakış da görünmeli.
  for (const [clothes, hair, hat, palm, min] of [
    ['blazer', 'headscarf', 'grad_navy', false, 14],
    ['blazer', 'straight_long', 'grad_navy', false, 11],
    ['blazer', 'pigtails', 'grad_navy', false, 15],
    ['winter_coat', 'straight_long', 'pom_red', false, 19],
    ['winter_coat', 'side_part', 'pom_red', true, 25],
    ['vest', 'wavy_long', 'sailor', false, 20],
    ['vest', 'braids', 'cowboy_brown', true, 19],
  ]) {
    const eq = { clothes: 'clothes_' + clothes, hair: 'hair_' + hair, hat: 'hat_' + hat, pose: 'pose_side',
      ...(palm ? { pet: 'pet_chick' } : {}) }
    const s = scene(eq)
    const [x, y, w, h] = s.box
    const bottom = palm ? 1 : (.945 - y) / h
    const key = A.regionKey(s.content, true, true, 320, bottom, s.occlusion, s.roundedFrame)
    const area = (await A.getRegions(key)).cloth
    const box = [x + area.x * w, y + area.y * h, area.w * w, area.h * h]
    const side = 260 * s.outer[2] * area.anchor.w / 280 * box[2]
    const label = [clothes, hair, hat].join(' ')
    assert(side >= min, label + ' · ' + side)
    assert(Math.abs(side - 260 * s.outer[2] * area.anchor.h / 190 * box[3]) < 1e-4, label)
    const artwork = await motif(area, eq.clothes)
    const mask = await loadImage(area.image)
    for (const size of [160, 260]) {
      const pixels = canvas => canvas.getContext('2d').getImageData(0, 0, size, size).data
      const paint = (image, bounds) => {
        const [canvas, ctx] = projected(size, s.outer)
        place(ctx, image, bounds, size)
        return pixels(canvas)
      }
      const front = projected(size, s.outer)
      await drawFore(front[1], s.fore, size)
      const fg = pixels(front[0])
      const raw = paint(artwork, box)
      const matte = paint(mask, s.box)
      const frame = pixels(sceneClip(s, size))
      let visible = 0
      for (let i = 3; i < raw.length; i += 4) {
        if (raw[i] < 128) continue
        assert(matte[i] >= 128 && frame[i] >= 128 && fg[i] < 128, label + ' · ' + size + ' px kesik nakış')
        visible++
      }
      assert(visible > 10, label + ' · ' + size + ' px boya bulunamadı')
    }
  }
})
