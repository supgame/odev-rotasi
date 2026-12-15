// node --test scripts/vitrin-test.mjs
import assert from 'node:assert/strict'
import { accessSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { ITEMS, MANIFEST } from '../src/avatar/catalog.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const item = new Map(ITEMS.map((entry) => [entry.id, entry]))
const artPath = (src) => new URL('../public/av/' + src, import.meta.url)
const held = {
  held_camera: ['Fotoğraf makinesi', 25],
  held_basketball: ['Basketbol topu', 15],
  held_plant: ['Minik filiz', 18],
  held_gift: ['Sürpriz kutu', 20],
  held_boat: ['Yelkenli', 22],
}
const hats = ['hat_frog', 'hat_tophat', 'hat_dino', 'hat_propeller', 'hat_unicorn']
const stars = ['glasses_star_gold', 'glasses_star_purple']
const glasses = ['glasses_amber_hex', 'glasses_reef_sport', 'glasses_berry_wing']
const garments = {
  clothes_rally: ['clothes_tracksuit', 'rally'],
  clothes_daisy: ['clothes_dress', 'daisy'],
  clothes_cosmos: ['clothes_hoodie', 'cosmos'],
}
const fresh = [...Object.keys(held), ...hats, ...glasses, ...Object.keys(garments)]

const [bundle] = await build({
  root, configFile: false, envFile: false, mode: 'test', logLevel: 'error',
  plugins: [{
    name: 'vitrin-test-entry',
    resolveId(id) { if (id.endsWith('vitrin-entry')) return 'vitrin-entry' },
    load(id) {
      if (id === 'vitrin-entry') return [
        "export { heldArt, heldKind } from '/src/avatar/held.ts'",
        "export { sceneParts } from '/src/avatar/Avatar.tsx'",
        "export { headParts, headTop } from '/src/avatar/head.ts'",
        "export { audienceOf, inFilter } from '/src/avatar/gender.ts'",
        "export { printAt } from '/src/avatar/prints.ts'",
      ].join('\n')
    },
  }],
  build: { write: false, lib: { entry: 'vitrin-entry', formats: ['es'] }, rolldownOptions: { output: { codeSplitting: false } } },
})
const js = bundle.output.find((entry) => entry.type === 'chunk').code
const A = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))

test('Tüm yeni ürünler tek kayıtla katalogda, migration ve tek kurulumda yer alır', () => {
  assert.equal(item.size, ITEMS.length, 'yinelenen ürün kimliği')
  const sql = readFileSync(new URL('../supabase/migrations/0028_vitrin.sql', import.meta.url), 'utf8')
  const setup = readFileSync(new URL('../supabase/KURULUM_TEK_SEFER.sql', import.meta.url), 'utf8')
  const statements = sql.split('\n').filter((line) => !line.startsWith('--')).join('\n').trim()
  assert.equal(setup.split(sql.trim()).length, 2, '0028 tek kurulumda tam olarak bir kez bulunmalı')
  assert.match(statements, /^insert into public\.shop_items \(id, slot, name, price\) values\n[\s\S]+\non conflict \(id\) do nothing;$/)
  assert.equal((statements.match(/;/g) ?? []).length, 1)
  const rows = [...statements.matchAll(/^ {2}\('([^']+)', '([^']+)', '((?:[^']|'')+)', (\d+)\),?$/gm)]
    .map(([, id, slot, name, price]) => ({ id, slot, name: name.replaceAll("''", "'"), price: Number(price) }))
  assert.deepEqual(rows.sort((a, b) => a.id.localeCompare(b.id)), fresh
    .map((id) => {
      const { slot, name, price } = item.get(id)
      return { id, slot, name, price }
    }).sort((a, b) => a.id.localeCompare(b.id)))
})

test('Beş elde eşyası ortak filtrede ve gerçek sahnede çalışır', () => {
  for (const [id, [name, price]] of Object.entries(held)) {
    assert.deepEqual([item.get(id).slot, item.get(id).name, item.get(id).price], ['held', name, price])
    assert.equal(A.audienceOf(id), 'unisex')
    for (const filter of ['unisex', 'erkek', 'kiz', 'all']) assert.ok(A.inFilter(id, filter), id)
    const kind = A.heldKind(id)
    assert.equal(kind, id.slice(5))
    const art = A.heldArt(kind)
    for (const src of [art.item, art.fixed, art.page, art.top, art.burst].filter(Boolean)) accessSync(artPath(src))
    const scene = A.sceneParts('rabbit', { held: id, clothes: 'clothes_hoodie', ccolor: 'ccolor_blue' }, 'vitrin', null, false)
    assert.equal(scene.mode, 'elimde', id)
    assert.equal(scene.heldKind, kind)
    assert.ok(scene.heldPose?.body.dyes?.length && scene.heldPose?.front.dyes?.length, id)
  }
})

test('Yeni şapkalar her saçın kesim, örtü veya hacim kuralını uygular', () => {
  for (const id of hats) {
    const hat = item.get(id).raw
    accessSync(artPath(hat.layer))
    accessSync(artPath(hat.layer.replace('.webp', '.svg')))
    assert.equal(hat.fit.top.length, 64)
    assert.ok(hat.fit.top.some((top) => top < 512))
    const isTop = hat.fit.kind === 'top'
    if (!isTop) accessSync(artPath(hat.fit.cut))
    for (const hair of MANIFEST.slots.hair.items) {
      const input = { hair: item.get(hair.id), hcol: '533022', hat }
      const parts = A.headParts(input)
      const headwear = parts.front.find((p) => p.src === hat.layer)
      assert.ok(headwear?.shade, id + '/' + hair.id)
      assert.equal(A.headTop(headwear), Math.min(...hat.fit.top))
      const frontHair = parts.front.find((p) => p.src.startsWith('hair/'))
      assert.ok(frontHair, hair.id)
      if (isTop || hair.id === 'hair_headscarf') {
        assert.equal(frontHair.src, hair.layers.front, id)
        assert.equal(frontHair.cut, undefined, id)
        assert.equal(frontHair.scaleY, undefined, id)
      } else if (id === 'hat_propeller' && hair.id === 'hair_afro') {
        assert.equal(frontHair.src, hair.layers.frontUnderHat, id)
        assert.equal(frontHair.cut?.[0]?.src, hat.fit.cut, id)
        assert.ok(A.headTop(frontHair) >= 168 && A.headTop(frontHair) < 220)
      } else if (hair.id === 'hair_afro') {
        assert.equal(frontHair.cut, undefined, id)
        assert.equal(frontHair.scale, 0.85, id)
      } else {
        const useUnderHat = hair.fit.useUnderHat || hair.id === 'hair_space_buns'
        assert.equal(frontHair.src, useUnderHat ? hair.layers.frontUnderHat : hair.layers.front, id)
        assert.equal(frontHair.cut?.[0]?.src, hat.fit.cut, id)
        assert.ok(A.headTop(frontHair) > 120 && A.headTop(frontHair) < 220, id + '/' + hair.id)
      }
    }
  }
})

test('Gözlük çizimleri doğru ürün kimlikleriyle yüze ve kart kaynağına bağlanır', () => {
  for (const id of [...glasses, ...stars]) {
    const { raw, price } = item.get(id)
    const svg = readFileSync(artPath(raw.layer), 'utf8')
    assert.match(svg, /^<svg\b[^>]*viewBox="0 0 512 512"/)
    assert.equal(raw.tintable, false)
    const { front } = A.headParts({ glasses: raw })
    assert.equal(front[0].src, raw.layer)
    assert.equal(front[0].mask, undefined)
    if (stars.includes(id)) {
      assert.equal(price, 35)
      assert.match(raw.color, /^[0-9a-f]{6}$/, 'renk seçici için yıldız gözlük rengi')
    }
  }
})

test('Üç baskı portre, kucak, temas ve elde sahnelerinde kendi çizilmiş kalıplarıyla görünür', () => {
  const scenes = [
    ['portre', 'fox', {}, false],
    ['v2', 'rabbit', { pet: 'pet_rabbit', pose: 'pose_hug' }, true],
    ['temas', 'cat', { pet: 'pet_cat', pose: 'pose_side' }, true],
    ['elimde', 'fox', { held: 'held_football' }, false],
  ]
  for (const [id, [template, motif]] of Object.entries(garments)) {
    const garment = item.get(id)
    assert.deepEqual([garment.raw.template, garment.raw.print], [template, motif])
    assert.equal(garment.raw.layer, item.get(template).raw.layer)
    assert.ok(Array.from({ length: 64 }, (_, i) => 4 + 8 * i).some((y) =>
      Array.from({ length: 64 }, (_, i) => 4 + 8 * i).some((x) => A.printAt(motif, x, y))), motif)
    for (const [label, pet, eq, showPet] of scenes) {
      const outfit = { ...eq, ccolor: 'ccolor_blue', clothes: id }
      const actual = A.sceneParts(pet, outfit, 'vitrin', null, showPet)
      const base = A.sceneParts(pet, { ...outfit, clothes: template }, 'vitrin', null, showPet)
      const context = id + '/' + label + '/' + actual.mode
      assert.equal(actual.mode, base.mode, context)
      assert.equal(actual.mode, label, context)
      const geometry = (p) => [p.src, p.mask, p.sourceClip, p.dyes?.map((dye) => dye.mask)]
      const partsOf = (scene) => [...scene.kid, scene.heldPose?.front].filter(Boolean)
      assert.deepEqual(partsOf(actual).map(geometry), partsOf(base).map(geometry), context)
      const parts = partsOf(actual)
      const dyed = parts.flatMap((p) => [p.color, ...(p.dyes ?? []).map((dye) => dye.color)])
      assert.ok(dyed.some((color) => color?.endsWith(':' + motif)), context)
    }
  }
})
