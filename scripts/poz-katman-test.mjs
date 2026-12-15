// node --test scripts/poz-katman-test.mjs
// Gerçek sahne katmanlarını ve WebP'leri denetler. Vite ve ImageMagick kullanır.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { build } from 'vite'

const AV = new URL('../public/av/', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('goal/clothes.json', AV)))
const ENTRY = 'poz-katman-test-entry'
const [bundle] = await build({
  configFile: false, envFile: false, logLevel: 'error',
  define: { __SUNUM_SURUM__: '"test"' },
  plugins: [{
    name: 'poz-katman-test',
    resolveId(id) {
      if (id.endsWith(ENTRY)) return ENTRY
      if (id === 'virtual:sunum-gorseller') return '\0virtual:sunum-gorseller'
    },
    load(id) {
      if (id === '\0virtual:sunum-gorseller') return 'export default null'
      if (id === ENTRY) return [
        "export { sceneParts } from '/src/avatar/Avatar.tsx'",
        "export { ITEMS } from '/src/avatar/catalog.ts'",
      ].join('\n')
    },
  }],
  build: { write: false, cssCodeSplit: true, lib: { entry: ENTRY, formats: ['es'] },
    rolldownOptions: { output: { codeSplitting: false } } },
})
const chunk = bundle.output.find((o) => o.type === 'chunk')
const { sceneParts, ITEMS } = await import('data:text/javascript;base64,' + Buffer.from(chunk.code).toString('base64'))
const closet = ITEMS.filter(({ slot }) => slot === 'clothes')
const item = (id) => ITEMS.find((it) => it.id === id)
const variant = { skin: 'skin_tan', hair: 'hair_curly_long', hcolor: 'hcolor_dark_brown', hat: 'hat_crown' }

const SIDE = 512
const STRIDE = SIDE * SIDE * 4
function decode(paths) {
  const bytes = execFileSync('magick', [...paths.map((src) => new URL(src, AV).pathname), '-alpha', 'on', '-depth', '8', 'rgba:-'],
    { maxBuffer: (paths.length + 1) * STRIDE })
  assert.equal(bytes.length, paths.length * STRIDE, 'Her katman 512×512 olmalı')
  return new Map(paths.map((src, i) => [src, bytes.subarray(i * STRIDE, (i + 1) * STRIDE)]))
}

function cuffPixels(tee, arms) {
  const offsets = []
  for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) {
    if (x * x + y * y <= 49) offsets.push([x, y])
  }
  const seam = []
  for (let y = 320; y < 512 - 7; y++) for (let x = 8; x < 512 - 7; x++) {
    const alpha = 4 * (y * SIDE + x) + 3
    if (tee[alpha] <= 168 || arms[alpha] >= 153) continue
    if (offsets.some(([dx, dy]) => arms[alpha + 4 * (dy * SIDE + dx)] >= 153)) seam.push(alpha)
  }
  return seam
}

assert.equal(closet.length, 36)
assert.deepEqual(Object.keys(manifest).sort(), ['icardi', 'trossard', 'yamal', 'yildiz'])

for (const [pose, entries] of Object.entries(manifest)) {
  const dir = `goal/${pose}`
  const armSrc = `${dir}/${pose === 'yildiz' ? 'arms_star_v3' : 'arms'}.webp`
  const armMask = pose === 'yildiz' ? `${dir}/arms_star_v3_mask.webp` : undefined
  const jerseySrc = (jersey) => `${dir}/${pose === 'yildiz' ? 'jerseys/' : ''}${jersey}.webp`
  const scene = (clothes, ccolor) => sceneParts('rabbit', { ...variant, clothes, ccolor, pose: 'pose_goal_' + pose }, 'test')
  if (pose === 'yildiz') test('Yıldız pozu 36 kıyafetle de sahnede gizli, kayıtlı kıyafet görünür kalıyor', () => {
    for (const garment of closet) {
      const preview = scene(garment.id, 'ccolor_red')
      const normal = sceneParts('rabbit', { ...variant, clothes: garment.id, ccolor: 'ccolor_red' }, 'test')
      assert.notEqual(preview.mode, 'gol')
      assert.ok(!preview.kid.some(p => p.src.startsWith(dir + '/')), garment.id)
      assert.deepEqual(preview.kid, normal.kid, garment.id)
    }
  })
  else test(`${pose}: 36 kıyafetin poz, kalıp, boya, ten ve katman sırası`, () => {
    for (const garment of closet) {
      const label = `${pose}/${garment.id}`
      const jersey = garment.raw.jersey
      const template = garment.raw.template ?? garment.id
      const art = jersey ? { src: jerseySrc(jersey) } : entries[template]
      assert.ok(art, label)
      for (const ccolor of ['ccolor_red', 'ccolor_gold']) {
        const sp = scene(garment.id, ccolor)
        assert.equal(sp.mode, 'gol', label)
        assert.equal(sp.garment.src, art.src, label)
        const i = sp.kid.indexOf(sp.garment)
        assert.ok(i > sp.kid.findIndex((p) => p.sourceClip) && i > 0, label)
        assert.ok(sp.kid.slice(i + 1, -1).some((p) => p.src.startsWith('hat/')), label)
        const arms = sp.kid.at(-1)
        assert.equal(arms.src, armSrc, label)
        assert.equal(arms.color, item(variant.skin).raw.color, label)
        assert.equal(arms.ref, 190, label)
        assert.equal(arms.mask, armMask, label)
        if (garment.raw.tintable === false) {
          assert.deepEqual(sp.garment, { src: art.src }, label)
        } else {
          assert.ok(art.mask && art.ref > 0, label)
          assert.equal(sp.garment.mask, art.mask, label)
          assert.equal(sp.garment.color, item(ccolor).raw.color + (garment.raw.print ? ':' + garment.raw.print : ''), label)
          assert.equal(sp.garment.metallic, ccolor === 'ccolor_gold', label)
        }
      }
    }
    assert.equal(scene(undefined, 'ccolor_red').garment.src, entries.clothes_tshirt.src)
    assert.equal(scene('clothes_eski_kayit', 'ccolor_red').garment.src, entries.clothes_tshirt.src)
  })

  test(`${pose}: WebP alfa, kol birleşimi ve boya maskeleri`, () => {
    const jerseys = closet.filter((g) => g.raw.jersey).map((g) => jerseySrc(g.raw.jersey))
    const rasters = decode([...new Set([armSrc, ...(armMask ? [armMask] : []), ...jerseys, ...Object.values(entries).flatMap(
      ({ src, mask }) => mask ? [src, mask] : [src],
    )])])
    const arms = rasters.get(armSrc)
    const tee = rasters.get(entries.clothes_tshirt.src)
    const seam = pose === 'yildiz' ? [] : cuffPixels(tee, arms)
    assert.ok(pose === 'yildiz' || seam.length >= 100, `${pose}: referans kol dikişi`)
    for (const [id, { src, mask }] of Object.entries(entries)) {
      const garment = rasters.get(src)
      const label = `${pose}/${id}`
      let open = 0
      for (const px of seam) {
        const merged = 255 - (255 - arms[px]) * (255 - garment[px]) / 255
        if (merged < 158) open++
      }
      assert.ok(open <= 4, `${label}: ${open} açık birleşim pikseli`)
      assert.ok(garment[4 * (510 * SIDE + 256) + 3] > 235, `${label}: alt kenar`)
      if (!mask) continue
      const dye = rasters.get(mask)
      let coverage = 0
      for (let px = 0; px < STRIDE; px += 4) {
        if (!dye[px]) continue
        assert.ok(garment[px + 3], `${label}: boya alfa dışına taşıyor`)
        if (dye[px] > 128) coverage++
      }
      assert.ok(coverage >= 500, `${label}: boya maskesi boş`)
    }
    for (const src of jerseys) assert.ok(rasters.get(src)[4 * (510 * SIDE + 256) + 3] > 150, src)
    if (pose === 'yildiz') {
      const skinMask = rasters.get(armMask)
      const alpha = (x, y) => 4 * (y * SIDE + x) + 3
      for (let px = 0; px < STRIDE; px += 4) {
        if (skinMask[px]) assert.ok(arms[px + 3], 'Yıldız ten maskesi alfa dışına taşıyor')
      }
      for (const [x, y] of [[256, 272], [165, 314], [342, 314], [204, 410], [301, 410]]) {
        const px = alpha(x, y)
        assert.ok(arms[px] > 235 && skinMask[px - 3] > 230, `Yıldızın beş ucu: ${x},${y}`)
      }
      for (let y = 275; y <= 380; y++) for (let x = 252; x <= 260; x++) {
        const px = alpha(x, y)
        assert.ok(arms[px] > 235 && skinMask[px - 3] > 230, `Yıldız ortasında avuç teması: ${x},${y}`)
      }
      for (const [x, y] of [[42, 359], [469, 359], [178, 377], [324, 377]]) {
        const px = alpha(x, y)
        assert.ok(arms[px] > 235 && arms[px - 3] > 170, `Yıldız beyaz içliği: ${x},${y}`)
        assert.equal(skinMask[px - 3], 0, `İçlik ve manşet tene boyanmaz: ${x},${y}`)
      }
      const dark = item('skin_dark').raw.color.slice(0, 2)
      const darkRed = (x, y) => {
        const [r, g, b] = arms.subarray(alpha(x, y) - 3, alpha(x, y))
        return parseInt(dark, 16) * (.2126 * r + .7152 * g + .0722 * b) / 190
      }
      for (const x of [234, 300]) {
        assert.ok(skinMask[alpha(x, 341) - 3] > 230, `Yıldız el konturu ten maskesinde: ${x}`)
        assert.ok(Math.min(darkRed(x - 6, 341), darkRed(x + 6, 341)) - darkRed(x, 341) >= 38,
          `En koyu tende de el ve katlı parmaklar ayrılır: ${x}`)
      }
      for (const src of [...Object.values(entries).map((art) => art.src), ...jerseys]) {
        const body = rasters.get(src)
        for (const [left, right] of [[62, 137], [375, 448]]) for (let x = left; x <= right; x++) {
          let y = 375
          while (y <= 427 && body[alpha(x, y)] < 170) y++
          if (y > 427) continue
          for (let row = 375; row < y; row++) {
            const px = alpha(x, row)
            const merged = 255 - (255 - arms[px]) * (255 - body[px]) / 255
            assert.ok(merged >= 158, `${src}: açık dirsek birleşimi ${x},${row}`)
          }
        }
      }
      const juve = rasters.get(jerseySrc('yildiz'))
      for (let y = 372; y < 434; y++) for (let x = 246; x <= 263; x++) {
        const px = alpha(x, y) - 3
        assert.ok(Math.min(juve[px], juve[px + 1], juve[px + 2]) >= 226, `Juventus beyaz şeridi ${x},${y}`)
      }
      for (const src of [entries.clothes_tshirt.src, ...jerseys]) {
        const body = rasters.get(src)
        for (let y = 366; y <= 422; y++) for (let x = 225; x <= 286; x++) {
          assert.ok(body[alpha(x, y)] > 240, `${src}: eski elin kumaş oyuğu: ${x},${y}`)
        }
        for (const x of [60, 452]) {
          assert.equal(body[alpha(x, 351)], 0, `${src}: önkol forma alfasından ayrılmalı`)
        }
      }
    }
  })
}
