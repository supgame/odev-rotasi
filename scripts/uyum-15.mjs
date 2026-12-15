// Tarayıcısız piksel denetimi (uyum-pafta'nın ölçüm kısmı; pafta çizmez).
// Katalog, pozlar ve eşyalar her çalıştırmada güncel klasörden okunur.
//   node scripts/uyum-15.mjs              (hepsi)
//   node scripts/uyum-15.mjs elde cene    (yalnız seçilenler: sapka uclu gozluk elde cene baski)
// Canvas: UYUM_CANVAS ya da /tmp/odev-uyum (npm install --prefix /tmp/odev-uyum @napi-rs/canvas@1.2.1)
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = join(root, process.env.UYUM_RAPOR || 'gelistirme/v3_denetim/aralik15/olcum')
const { createCanvas, DOMMatrix, Path2D, Image } =
  (await import(process.env.UYUM_CANVAS ?? '/tmp/odev-uyum/node_modules/@napi-rs/canvas/index.js')).default

globalThis.document = { createElement: (tag) => { assert.equal(tag, 'canvas'); return createCanvas(1, 1) } }
Object.assign(globalThis, { DOMMatrix, Path2D })
globalThis.Image = class extends Image {
  set src(src) {
    readFile(join(root, 'public', src)).then((bytes) => { super.src = bytes }, () => this.onerror())
  }
}

// Ölçüm sırasında dosyalar değiştiyse rapora yazılır (diğer akışlar hâlâ geliştiriyor).
async function fingerprint() {
  const rows = []
  for (const dir of ['src/avatar', 'public/av']) {
    for (const e of await readdir(join(root, dir), { recursive: true, withFileTypes: true })) {
      if (!e.isFile()) continue
      const path = join(e.parentPath, e.name)
      const s = await stat(path)
      rows.push([path.slice(root.length), s.size, s.mtimeMs])
    }
  }
  return new Map(rows.map(([p, ...rest]) => [p, rest.join(':')]))
}
const before = await fingerprint()

const [bundle] = await build({
  configFile: false, envFile: false, mode: 'test', logLevel: 'error', root,
  define: { __SUNUM_SURUM__: '"test"' },
  plugins: [{
    name: 'uyum-entry',
    resolveId(id) {
      if (id.endsWith('.css') || id === 'virtual:sunum-gorseller') return '\0uyum-assets'
      if (id.endsWith('uyum-entry')) return '\0uyum-entry'
    },
    load(id) {
      if (id === '\0uyum-assets') return 'export default null'
      if (id === '\0uyum-entry') return [
        "export { sceneParts, layers } from '/src/avatar/Avatar.tsx'",
        "export { ITEMS, MANIFEST } from '/src/avatar/catalog.ts'",
        "export { draw } from '/src/avatar/render.ts'",
        "export { POSE_JAWS } from '/src/avatar/poseV2Jaw.ts'",
      ].join('\n')
    },
  }],
  build: {
    write: false, minify: false, cssCodeSplit: true,
    lib: { entry: 'uyum-entry', formats: ['es'] },
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
const A = await import('data:text/javascript;base64,' + Buffer.from(bundle.output.find((e) => e.type === 'chunk').code).toString('base64'))
const poses = JSON.parse(await readFile(join(root, 'public/av/held/poses.json'), 'utf8'))
await mkdir(out, { recursive: true })

const items = (slot) => A.ITEMS.filter((i) => i.slot === slot)
const [skins, colors, hairs, hats, glasses, faces, ears, ccolors, heldItems] =
  ['skin', 'hcolor', 'hair', 'hat', 'glasses', 'fshape', 'ears', 'ccolor', 'held'].map(items)
const clothes = items('clothes')
const templateOf = (i) => i.raw.template ?? i.id
const posed = clothes.filter((i) => poses[templateOf(i)])
const prints = clothes.filter((i) => i.raw.print)
const hairById = (id) => { const h = hairs.find((x) => x.id === id); assert.ok(h, 'saç yok: ' + id); return h }
const lengths = [hairById('hair_short'), hairById('hair_curly_long')]
const pets = ['cat', 'dog', 'chick', 'fox', 'dragon']
const seed = 'uyum'
const base = {
  skin: 'skin_light', hair: 'hair_short', hcolor: 'hcolor_dark_brown', clothes: 'clothes_tshirt', ccolor: 'ccolor_blue',
  fshape: 'fshape_oval', ears: 'ears_small', cheek: 'cheek_none', eyes: 'eyes_brown', face: 'face_smile',
  mouth: 'mouth_expression', nose: 'nose_original', brow: 'brow_expression', eshape: 'eshape_expression', pose: 'pose_side',
}
const short = (id) => id.slice(id.indexOf('_') + 1)
const look = (i, j, face, hair) => ({
  ...base, skin: skins[(i + j) % skins.length].id, hcolor: colors[(7 * i + j) % colors.length].id,
  ccolor: ccolors[(i + 3 * j) % ccolors.length].id, fshape: face.id, hair: hair.id, ears: ears[(i + j) % ears.length].id,
})

const n = 256
const alphaOf = (canvas, size = canvas.width) => {
  const data = canvas.getContext('2d').getImageData(0, 0, size, size).data
  return Uint8Array.from({ length: size * size }, (_, i) => data[i * 4 + 3])
}
const cache = new Map()
async function mask(parts) {
  const sources = parts.map(({ color: _c, dyes: _d, mask: _m, shade: _s, ...p }) => p)
  const key = JSON.stringify(sources)
  if (!cache.has(key)) {
    if (cache.size >= 200) cache.delete(cache.keys().next().value)
    cache.set(key, alphaOf(await A.draw(sources, n)))
  }
  return cache.get(key)
}
const set = (plane) => { const r = []; for (let i = 0; i < plane.length; i++) if (plane[i] >= 128) r.push(i); return r }
const pct = (hit, total) => total ? Number((100 * hit / total).toFixed(1)) : 0
const overlapPct = (indices, plane) => pct(indices.reduce((s, i) => s + (plane[i] >= 128), 0), indices.length)
const coord = (p) => Math.floor(p * n / 512)

function jawGap(pixels, face) {
  const jaw = A.POSE_JAWS[short(face)]
  assert.ok(jaw, 'çene yok: ' + face)
  return jaw.filter(([x, y]) => x >= 216 && x <= 296 && [-4, -2, 0, 2, 4]
    .some((o) => pixels[coord(y + o) * n + coord(x)] < 96)).length
}

const csv = (name, head, rows) => writeFile(join(out, name), [head, ...rows.map((r) => r.join(','))].join('\n') + '\n')
function stats(values) {
  const s = [...values].sort((a, b) => a - b)
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))]
  return { min: s[0], p05: q(.05), medyan: q(.5), p95: q(.95), max: s.at(-1) }
}
const summary = {}

const hatPartOf = (parts, hat, eq) => {
  const p = parts.find((x) => x.src === hat.raw.layer && x.shade)
  assert.ok(p, 'şapka katmanı yok: ' + JSON.stringify(eq))
  return p
}

async function sapka() {
  const rows = []
  for (const face of faces) for (const [i, hair] of hairs.entries()) for (const [j, hat] of hats.entries()) {
    const eq = { ...look(i, j, face, hair), hat: hat.id }
    const part = hatPartOf(A.layers(eq, seed).all, hat, eq)
    const under = part.shade.on.map(({ src, at: [x, y, scale, scaleY], cut }) => ({
      src, scale, scaleY, dx: x - 256 * (1 - scale), dy: y - 256 * (1 - scaleY), cut,
    }))
    const h = await mask([part]), support = await mask(under)
    const hairA = await mask(under.filter((p) => p.src.startsWith('hair/')))
    const columns = []
    for (let x = 0; x < n; x++) {
      let top = n, bottom = -1
      for (let y = 0; y < coord(190); y++) if (h[y * n + x] >= 128) { top = Math.min(top, y); bottom = y }
      if (bottom >= 0) columns.push({ x, top, bottom })
    }
    assert.ok(columns.length, 'şapka çizilmedi: ' + hat.id)
    const centre = (columns[0].x + columns.at(-1).x) / 2, half = (columns.at(-1).x - columns[0].x) / 4
    const middle = columns.filter((c) => Math.abs(c.x - centre) <= half)
    let loose = 0, above = 0
    for (const { x, top, bottom } of middle) {
      const next = (bottom + 2) * n + x
      if (bottom < coord(188) && support[next] < 40 && h[next] < 40) loose++
      if (hat.raw.fit.kind !== 'top') for (let y = 0; y < top - 1; y++) if (hairA[y * n + x] > 128) { above++; break }
    }
    rows.push([hair.id, hat.id, face.id, eq.skin, eq.ears, hat.raw.fit.kind,
      overlapPct(set(h), support), pct(loose, middle.length), pct(above, middle.length)])
  }
  await csv('piksel-sapka.csv', 'hair,hat,face,skin,ears,kind,over_support_pct,center_lower_edge_clear_pct,hair_above_pct', rows)
  const wrapped = rows.filter((r) => r[5] !== 'top')
  const flag = (list, col, test) => {
    const bad = list.filter((r) => test(r[col]))
    const by = new Map()
    for (const r of bad) by.set(r[1], (by.get(r[1]) ?? 0) + 1)
    return { adet: bad.length, sapkalar: Object.fromEntries([...by].sort((a, b) => b[1] - a[1]).slice(0, 10)) }
  }
  summary.sapka = {
    hucre: rows.length, sac: hairs.length, sapka: hats.length, yuz: faces.length,
    destek_ustu_pct: stats(rows.map((r) => r[6])),
    alt_kenar_bosluk_pct: stats(wrapped.map((r) => r[7])),
    tepeden_sac_pct: stats(wrapped.map((r) => r[8])),
    supheli: {
      'destek<20 (taç hariç)': flag(wrapped, 6, (v) => v < 20),
      'alt_kenar_bosluk>25 (taç hariç)': flag(wrapped, 7, (v) => v > 25),
      'tepeden_sac>10 (taç hariç)': flag(wrapped, 8, (v) => v > 10),
    },
  }
}

async function uclu() {
  const eyes = set(await mask([{ src: A.MANIFEST.variants.eyes.open }]))
  const frames = []
  for (const g of glasses) {
    const part = A.layers({ ...base, glasses: g.id }, seed).all.find((p) => p.src === g.raw.layer)
    assert.ok(part, 'gözlük katmanı yok: ' + g.id)
    frames.push(set(await mask([part])))
  }
  const rows = []
  for (const hair of hairs) for (const hat of hats) {
    const eq = { ...base, hair: hair.id, hat: hat.id }
    const h = await mask([hatPartOf(A.layers(eq, seed).all, hat, eq)])
    const eyePct = overlapPct(eyes, h)
    frames.forEach((f, j) => rows.push([hair.id, hat.id, glasses[j].id, overlapPct(f, h), eyePct]))
  }
  await csv('piksel-uclu.csv', 'hair,hat,glasses,frame_under_hat_pct,eye_under_hat_pct', rows)
  const top = (col, min) => {
    const by = new Map()
    for (const r of rows) if (r[col] > min) {
      const v = by.get(r[1]) ?? { adet: 0, max: 0 }
      by.set(r[1], { adet: v.adet + 1, max: Math.max(v.max, r[col]) })
    }
    return { adet: rows.filter((r) => r[col] > min).length, sapkalar: Object.fromEntries([...by].sort((a, b) => b[1].max - a[1].max).slice(0, 10)) }
  }
  summary.uclu = {
    hucre: rows.length, sac: hairs.length, sapka: hats.length, gozluk: glasses.length,
    cerceve_sapka_altinda_pct: stats(rows.map((r) => r[3])), goz_sapka_altinda_pct: stats(rows.map((r) => r[4])),
    supheli: { 'çerçeve>15': top(3, 15), 'göz>5 (göz sütunu gözlükten bağımsız)': top(4, 5) },
  }
}

async function gozluk() {
  const eyes = set(await mask([{ src: A.MANIFEST.variants.eyes.open }]))
  const rows = []
  for (const [k, g] of glasses.entries()) for (const [j, face] of faces.entries()) for (const [i, hair] of hairs.entries()) {
    const eq = { ...look(i, j + k, face, hair), glasses: g.id }
    const parts = A.layers(eq, seed).all
    const frame = parts.find((p) => p.src === g.raw.layer)
    assert.ok(frame, 'gözlük katmanı yok: ' + g.id)
    const a = await mask([frame])
    rows.push([g.id, face.id, hair.id, eq.skin, eq.ears,
      overlapPct(set(a), await mask(parts.filter((p) => /^(base|hair|ears)\//.test(p.src)))), overlapPct(eyes, a)])
  }
  await csv('piksel-gozluk.csv', 'glasses,face,hair,skin,ears,frame_on_silhouette_pct,eye_opening_covered_pct', rows)
  const eyeBy = Object.fromEntries(glasses.map((g) => [g.id, rows.find((r) => r[0] === g.id)[6]]))
  const off = rows.filter((r) => r[5] < 90)
  summary.gozluk = {
    hucre: rows.length, cerceve_silueti_pct: stats(rows.map((r) => r[5])), goz_ortme_pct_model: eyeBy,
    supheli: { 'çerçeve silüet üstünde<90': { adet: off.length, modeller: [...new Set(off.map((r) => r[0]))] } },
  }
}

// 512'lik tuvalde en kısa mesafe (çok kaynaklı BFS, Chebyshev).
function distanceFrom(plane, size) {
  const d = new Int16Array(size * size).fill(-1)
  let q = []
  for (let i = 0; i < plane.length; i++) if (plane[i]) { d[i] = 0; q.push(i) }
  for (let step = 1; q.length && step < 80; step++) {
    const next = []
    for (const i of q) {
      const x = i % size, y = (i / size) | 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy, j = Y * size + X
        if (X < 0 || Y < 0 || X >= size || Y >= size || d[j] >= 0) continue
        d[j] = step; next.push(j)
      }
    }
    q = next
  }
  return d
}

const imageCache = new Map()
async function pixels(src) {
  if (!imageCache.has(src)) {
    const c = await A.draw([{ src }], 512)
    imageCache.set(src, c.getContext('2d').getImageData(0, 0, 512, 512).data)
  }
  return imageCache.get(src)
}

function placed(ctx, art) {
  const [dx, dy, scale, rotate] = art.place ?? [0, 0, 1, 0]
  const [px, py] = (art.pivot ?? [0.5, 0.5]).map((v) => v * 512)
  ctx.translate(dx + px, dy + py)
  ctx.rotate(rotate * Math.PI / 180)
  ctx.scale(scale, scale)
  ctx.translate(-px, -py)
}

async function elde() {
  const rows = [], errors = []
  for (const [i, item] of posed.entries()) for (const [k, held] of heldItems.entries()) for (const [l, hair] of lengths.entries()) {
    const eq = { ...look(i, k + l, faces[(i + k + l) % faces.length], hair), clothes: item.id, held: held.id }
    try {
      const scene = A.sceneParts(pets[k % pets.length], eq, seed)
      assert.equal(scene.mode, 'elimde')
      const { heldPose: pose, heldObject: art } = scene
      assert.ok(pose?.body && pose?.front && art?.item, 'poz/eşya katmanı eksik')
      const front = await A.draw([pose.front], 512)
      const object = createCanvas(512, 512)
      const o = object.getContext('2d')
      if (art.fixed) o.drawImage(await A.draw([{ src: art.fixed }], 512), 0, 0)
      const raw = await A.draw([{ src: art.item }], 512)
      o.save(); placed(o, art); o.drawImage(raw, 0, 0); o.restore()
      const f = alphaOf(front), it = alphaOf(object)
      const skinMask = poses[templateOf(item)].frontSkinMask
      const m = skinMask ? await pixels(skinMask) : null
      // Ten maskesi gri: R kanalı (render.ts ile aynı).
      const hand = Uint8Array.from(f, (a, p) => a >= 128 && (!m || m[p * 4] * m[p * 4 + 3] / 255 >= 128) ? 1 : 0)
      const toItem = distanceFrom(Uint8Array.from(it, (a) => a >= 128 ? 1 : 0), 512)
      const sides = [0, 1].map((side) => {
        let count = 0, hits = 0, gap = 999
        for (let p = 0; p < hand.length; p++) {
          if (!hand[p] || (p % 512 >= 256) !== !!side) continue
          count++
          if (it[p] >= 128) hits++
          if (toItem[p] >= 0 && toItem[p] < gap) gap = toItem[p]
        }
        return { count, hits, gap }
      })
      const touch = art.touch ?? []
      const touchHit = touch.filter(([cx, cy]) => f[Math.round(cy) * 512 + Math.round(cx)] >= 128).length
      const kid = await A.draw(scene.kid, n)
      rows.push([item.id, held.id, hair.id, eq.fshape, eq.skin, eq.ccolor,
        sides[0].count, sides[0].gap, sides[0].hits, sides[1].count, sides[1].gap, sides[1].hits,
        touch.length - touchHit, jawGap(alphaOf(kid), eq.fshape)])
    } catch (e) { errors.push({ clothes: item.id, held: held.id, hair: hair.id, hata: e.message }) }
  }
  await csv('piksel-elde.csv', 'clothes,held,hair,face,skin,ccolor,left_hand_px,left_gap,left_overlap_px,right_hand_px,right_gap,right_overlap_px,touch_spots_off_hand,jaw_gaps', rows)
  const names = (list) => ({ adet: list.length, ornek: [...new Set(list.map((r) => r[0] + '×' + r[1]))].slice(0, 12) })
  const perItem = Object.fromEntries(heldItems.map((h) => {
    const r = rows.filter((x) => x[1] === h.id)
    return [h.id, r.length ? { sol_bosluk_max: Math.max(...r.map((x) => x[7])), sag_bosluk_max: Math.max(...r.map((x) => x[10])),
      sol_ortusme_px: stats(r.map((x) => x[8])), sag_ortusme_px: stats(r.map((x) => x[11])), temas_noktasi_disarida_max: Math.max(...r.map((x) => x[12])) } : null]
  }))
  summary.elde = {
    hucre: rows.length, beklenen: posed.length * heldItems.length * lengths.length,
    pozlu_kiyafet: posed.length, baskili_pozlu: posed.filter((i) => i.raw.print).length,
    pozsuz_atlanan: clothes.filter((i) => !poses[templateOf(i)]).map((i) => i.id),
    esya: heldItems.map((h) => h.id), hata: errors, esyaya_gore: perItem,
    cene_nokta: stats(rows.map((r) => r[13])),
    supheli: {
      'iki el de eşyadan >4px uzak': names(rows.filter((r) => r[7] > 4 && r[10] > 4)),
      'tek el >8px uzak': names(rows.filter((r) => (r[7] > 8) !== (r[10] > 8))),
      'el pikseli yok (<200)': names(rows.filter((r) => r[6] < 200 || r[9] < 200)),
      'temas gölgesi merkezi el katmanı dışında': names(rows.filter((r) => r[12] > 0)),
      'çene boşluğu>0': names(rows.filter((r) => r[13] > 0)),
    },
  }
}

async function cene() {
  const rows = []
  for (const [i, item] of posed.entries()) for (const [j, face] of faces.entries()) for (const [l, hair] of lengths.entries()) {
    for (const mode of ['elde', 'durus']) {
      const eq = { ...look(i, j + l, face, hair), clothes: item.id }
      let parts
      if (mode === 'elde') parts = A.sceneParts('cat', { ...eq, held: 'held_football' }, seed).kid
      else parts = A.layers(eq, seed).all
      // Sahne küçültmesi çene koordinatlarını kaydırır; ölçüm ölçeksiz katmanda yapılır.
      parts = parts.map(({ stage: _s, ...p }) => p)
      rows.push([item.id, mode, face.id, hair.id, eq.skin, jawGap(alphaOf(await A.draw(parts, n)), face.id)])
    }
  }
  await csv('piksel-cene.csv', 'clothes,mode,face,hair,skin,jaw_gaps', rows)
  const bad = rows.filter((r) => r[5] > 0)
  summary.cene = {
    hucre: rows.length, nokta: stats(rows.map((r) => r[5])),
    supheli: { adet: bad.length, ornek: bad.sort((a, b) => b[5] - a[5]).slice(0, 12).map((r) => r.join(' ')) },
  }
}

// Baskı gerçekten görünüyor mu: aynı kalıp ve renkte düz hâliyle farklı piksel sayısı.
async function baski() {
  const rows = []
  for (const item of prints) for (const ccolor of ccolors) for (const mode of ['elde', 'durus']) {
    const draw = async (id) => {
      const eq = { ...base, clothes: id, ccolor: ccolor.id }
      const parts = mode === 'elde' ? A.sceneParts('cat', { ...eq, held: 'held_football' }, seed).kid : A.layers(eq, seed).all
      return (await A.draw(parts, n)).getContext('2d').getImageData(0, 0, n, n).data
    }
    const a = await draw(item.id), b = await draw(templateOf(item))
    let diff = 0
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) diff++
    rows.push([item.id, templateOf(item), ccolor.id, mode, diff])
  }
  await csv('piksel-baski.csv', 'clothes,template,ccolor,mode,changed_px', rows)
  summary.baski = rows.length
    ? { baskili: prints.map((i) => i.id), hucre: rows.length, degisen_px: stats(rows.map((r) => r[4])), 'supheli <200px': rows.filter((r) => r[4] < 200).map((r) => r.join(' ')) }
    : { baskili: [], not: 'katalogda baskılı kıyafet yok, ölçülmedi' }
}

const runs = { sapka, uclu, gozluk, elde, cene, baski }
const groups = process.argv.slice(2)
for (const group of groups.length ? groups : Object.keys(runs)) {
  assert.ok(Object.hasOwn(runs, group), 'bilinmeyen grup: ' + group)
  const t = Date.now()
  await runs[group]()
  console.log(group, 'bitti', ((Date.now() - t) / 1000).toFixed(0) + 's', JSON.stringify(summary[group]))
  await writeFile(join(out, `ozet-${group}.json`), JSON.stringify(summary[group], null, 2) + '\n')
}
const after = await fingerprint()
const changed = [...new Set([...before.keys(), ...after.keys()])].filter((p) => before.get(p) !== after.get(p))
const version = createHash('sha1').update(JSON.stringify([...after])).digest('hex').slice(0, 10)
console.log('sürüm', version, 'ölçüm sırasında değişen dosya:', changed.length, changed.slice(0, 20).join(' '))
await writeFile(join(out, 'surum.json'), JSON.stringify({ surum: version, gruplar: groups.length ? groups : Object.keys(runs), olcum_sirasinda_degisen: changed }, null, 2) + '\n')
