// node --test scripts/poz-katman-test.mjs
// Gerçek sahne katmanlarını ve WebP'leri denetler. Vite ve ImageMagick kullanır.
import { createHash } from 'node:crypto'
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

assert.equal(closet.length, 37)
assert.deepEqual(Object.keys(manifest).sort(), ['icardi', 'trossard', 'yamal', 'yildiz'])

for (const [pose, entries] of Object.entries(manifest)) {
  const dir = `goal/${pose}`
  const armSrc = `${dir}/${pose === 'yildiz' ? 'arms_ten' : 'arms'}.webp`
  const jerseyArms = `${dir}/arms.webp`
  const jerseySrc = (jersey) => `${dir}/${jersey}.webp`
  const scene = (clothes, ccolor) => sceneParts('rabbit', { ...variant, clothes, ccolor, pose: 'pose_goal_' + pose }, 'test')
  test(`${pose}: 37 kıyafetin poz, kalıp, boya, ten ve katman sırası`, () => {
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
        assert.equal(arms.mask, undefined, label)
        const { sourceClip, sourceHem, ...original } = sp.garment
        if ((jersey && pose !== 'yildiz') || template === 'clothes_tshirt') assert.equal(sourceClip, undefined, label)
        else assert.match(sourceClip, /^M0 0H512V.*Z$/, label)
        const short = ['clothes_overalls', 'clothes_football', 'clothes_striped_tee']
        if (pose === 'trossard' && short.includes(garment.id)) {
          // Manşetlerin iki dikişi kesilen kenarları baştan sona izlemeli.
          assert.match(sourceHem, /^M142 442C[\d ]+110 407 M399 408C[\d ]+370 442$/, label)
          for (const curve of sourceHem.slice(1).split(' M')) assert.ok(sourceClip.includes(curve), label)
        } else assert.equal(sourceHem, undefined, label)
        if (garment.raw.tintable === false) {
          assert.deepEqual(original, { src: art.src }, label)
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
    const rasters = decode([...new Set([armSrc, jerseyArms, ...jerseys, ...Object.values(entries).flatMap(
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
      // İki özgün varlık da korunur. Maç formasında da ten önkolu en üste gelir.
      const fingerprint = src => createHash('sha256').update(readFileSync(new URL(src, AV))).digest('hex')
      assert.equal(fingerprint(jerseyArms), '510b11712eb8a43690fbe1a379b0be23a9a6ac13f1edf205f528fbd1acd7b589')
      assert.equal(fingerprint(armSrc), 'd9b1fa7bfb4be5a9d35b2bb254301d056432a7f80fb79beb4880412df9bf089c')
      const hands = rasters.get(jerseyArms)
      let shared = 0
      for (let i = 3; i < STRIDE; i += 4) {
        if (hands[i] < 220) continue
        assert.ok(arms[i] >= 200, 'El silüeti diğer kıyafetlerde de korunmalı')
        shared++
      }
      assert.ok(shared > 5000)
      for (const src of [...Object.values(entries).map((art) => art.src), ...jerseys]) {
        const body = rasters.get(src)
        const layer = jerseys.includes(src) ? hands : arms
        for (const [left, right] of [[62, 137], [375, 448]]) {
          let sampled = 0
          for (let x = left; x <= right; x++) {
            let y = 375
            while (y <= 427 && body[4 * (y * SIDE + x) + 3] < 170) y++
            if (y > 427) continue
            sampled++
            for (let row = 375; row < y; row++) {
              const px = 4 * (row * SIDE + x) + 3
              const merged = 255 - (255 - layer[px]) * (255 - body[px]) / 255
              assert.ok(merged >= 158, `${src}: açık dirsek birleşimi ${x},${row}`)
            }
          }
          assert.ok(sampled > 20, src)
        }
      }
    }
  })
}
