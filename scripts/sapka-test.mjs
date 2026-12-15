// node --test scripts/sapka-test.mjs — şapka temas gölgesi. Ağ ve tarayıcı gerekmez (görseller python3 + PIL ile okunur).
// Denetlenen: 60 şapka × 23 saç × 3 yüz biçimi; gölge yalnız saç/baş/kulak üstünde, şapkanın altında/boşlukta/gözde yok,
// dar; katmanlar ayrı çizilince (alt/üst) de kendi içinde kırpılıyor; kucak/v2/temas sahnelerinde başla birlikte taşınıyor.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

async function avatarModule() {
  const [output] = await build({
    configFile: false, envFile: false, mode: 'test', logLevel: 'error', root: ROOT,
    define: { __SUNUM_SURUM__: '"test"' },
    plugins: [{
      name: 'sunum-stub',
      resolveId(id) { if (id === 'virtual:sunum-gorseller') return '\0sunum-stub' },
      load(id) { if (id === '\0sunum-stub') return 'export default null' },
    }, {
      name: 'test-entry',
      resolveId(id) { if (id.endsWith('test-entry')) return 'test-entry' },
      load(id) {
        if (id === 'test-entry') return [
          "export { sceneParts, layers } from '/src/avatar/Avatar.tsx'",
          "export { headParts } from '/src/avatar/head.ts'",
          "export { shadeAlpha } from '/src/avatar/render.ts'",
          "export { ITEMS, MANIFEST } from '/src/avatar/catalog.ts'",
        ].join('\n')
      },
    }],
    build: { write: false, minify: false, cssCodeSplit: true, lib: { entry: 'test-entry', formats: ['es'] }, rolldownOptions: { output: { codeSplitting: false } } },
  })
  const js = output.output.find((o) => o.type === 'chunk').code
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
}
const A = await avatarModule()

const N = 512
const ROWS = 200 // gölge göz çizgisinin (182) üstünde biter: aşağısı hesaplanmaz
const STOP = 182 // head.ts SHADE_STOP
const REACH = 6 + 1 + 1 // render.ts SHADE_REACH + SHADE_SOFT + kenar payı
const HATS = A.ITEMS.filter((i) => i.slot === 'hat')
const HAIRS = A.ITEMS.filter((i) => i.slot === 'hair')
const SHAPES = ['oval', 'wide', 'long']
const V = A.MANIFEST.variants
const earOf = (shape) => ({ layer: V.ears.layer.replace('{ears}', 'small').replace('{shape}', shape), mask: V.ears.mask, ref: V.ears.ref })
const input = (hat, hair, shape) => ({
  hat: hat.raw, hair, hcol: '5a3a22', skin: 'e0ac80', ear: earOf(shape), backDx: V.hairBackDx?.[shape] ?? 0,
})
const shadedHat = (parts) => parts.front.find((p) => p.shade)

// ---- Görselleri alfa düzlemine çevir (geçici klasör, test sonunda silinir) ----
const tmp = mkdtempSync(join(tmpdir(), 'sapka-test-'))
const planes = new Map()
function loadPlanes(srcs) {
  const want = [...new Set(srcs)].filter((s) => !planes.has(s))
  if (!want.length) return
  const py = `import sys,os
from PIL import Image
out=sys.argv[1]
for i,p in enumerate(sys.argv[2:]):
    im=Image.open(p).convert('RGBA')
    assert im.size==(512,512),(p,im.size)
    open(os.path.join(out,str(i)),'wb').write(im.getchannel('A').tobytes())`
  execFileSync('python3', ['-I', '-c', py, tmp, ...want.map((s) => join(ROOT, 'public/av', s))])
  want.forEach((s, i) => planes.set(s, readFileSync(join(tmp, String(i)))))
}
test.after(() => rmSync(tmp, { recursive: true, force: true }))

// render.draw ile aynı yerleşim (en yakın komşu örnekleme): X = ax + sx * u.
const placeOf = (p) => { const sx = p.scale ?? 1, sy = p.scaleY ?? sx; return [256 * (1 - sx) + (p.dx ?? 0), 256 * (1 - sy) + (p.dy ?? 0), sx, sy] }
function sourceAlpha(src, cuts) {
  if (!cuts?.length) return planes.get(src)
  const a = Float32Array.from(planes.get(src), (v) => v / 255)
  for (const c of cuts ?? []) {
    const cs = c.scale ?? 1, csy = c.scaleY ?? cs
    const P = [(1 - cs) * 256 + (c.dx ?? 0), (1 - csy) * 256 + (c.dy ?? 0), cs, csy]
    const m = placed(planes.get(c.src), P, N)
    for (let i = 0; i < a.length; i++) a[i] *= 1 - m[i] / 255
  }
  return Uint8Array.from(a, (v) => Math.round(v * 255))
}
const memo = new Map()
function placed(plane, [ax, ay, sx, sy], rows = ROWS) {
  const out = new Uint8Array(N * rows)
  for (let Y = 0; Y < rows; Y++) {
    const v = Math.floor((Y + 0.5 - ay) / sy)
    if (v < 0 || v >= N) continue
    for (let X = 0; X < N; X++) {
      const u = Math.floor((X + 0.5 - ax) / sx)
      if (u >= 0 && u < N) out[Y * N + X] = plane[v * N + u]
    }
  }
  return out
}
function underUnion(shade) {
  const U = new Uint8Array(N * ROWS)
  for (const o of shade.on) {
    const key = JSON.stringify(o)
    let p = memo.get(key)
    if (!p) memo.set(key, p = placed(sourceAlpha(o.src, o.cut), o.at))
    for (let i = 0; i < U.length; i++) U[i] = Math.min(255, U[i] + p[i] * (1 - U[i] / 255))
  }
  return U
}

test('Her şapka gölgeli; gölge alt katmanları baş, saç ve görünen kulak; katmanlar ayrıkken de kendi içinde kırpılır', () => {
  assert.equal(HATS.length, 60)
  for (const hat of HATS) {
    for (const hair of HAIRS) {
      const h = A.headParts(input(hat, hair, 'oval'))
      const p = shadedHat(h)
      assert.ok(p && p.src === hat.raw.layer, `${hat.id} × ${hair.id}: gölge şapkaya bağlı değil`)
      assert.equal(h.front.filter((q) => q.shade).length, 1)
      const srcs = p.shade.on.map((o) => o.src)
      assert.ok(srcs.includes('base/base_oval.webp'), `${hat.id}: taban baş yok`)
      for (const q of [...h.back, ...h.front.filter((q) => q.src.startsWith('hair/') || q.src.startsWith('ears/'))]) {
        assert.ok(srcs.includes(q.src), `${hat.id} × ${hair.id}: ${q.src} gölge altında değil`)
        const o = p.shade.on.find((o) => o.src === q.src)
        assert.deepEqual(o.at, placeOf(q), `${q.src} yerleşimi`)
        assert.deepEqual(o.cut, q.cut, `${q.src} kesimi`)
      }
      assert.deepEqual(p.shade.from, placeOf(p))
    }
  }
  // Canlı avatar: alt (arka saç + baş) ve üst (ön saç + şapka) ayrı çizilir; gölge üstte, tabanı kendi taşır.
  const eq = { skin: 'skin_wheat', hair: 'hair_short', hat: 'hat_cap_red', fshape: 'fshape_wide', ears: 'ears_small', clothes: 'clothes_tshirt' }
  const L = A.layers(eq, 's')
  const up = L.upper.find((p) => p.shade)
  assert.ok(up && !L.lower.some((p) => p.shade))
  assert.ok(up.shade.on.some((o) => o.src === 'base/base_wide.webp') && L.lower.some((p) => p.src === 'base/base_wide.webp'))
})

test('Kucak, v2, avuç, temas, yanımda sahnelerinde gölge alt katmanları başla birlikte taşınır', () => {
  const scenes = [
    ['fox', 'pose_side', false, 'clothes_tshirt'], ['fox', 'pose_side', true, 'clothes_tshirt'],
    ['rabbit', 'pose_hug', true, 'clothes_blazer'], ['rabbit', 'pose_hug', true, 'clothes_hoodie'],
    ['chick', 'pose_side', true, 'clothes_tshirt'], ['cat', 'pose_side', true, 'clothes_tshirt'],
    ['dog', 'pose_hug', true, 'clothes_overalls'], ['fox', 'pose_goal_icardi', false, 'clothes_jersey_icardi'],
    ['fox', 'pose_side', false, 'clothes_tshirt', 'held_basketball'],
  ]
  const modes = new Set()
  const off = []
  for (const [animal, pose, pet, clothes, held] of scenes) {
    for (const hat of HATS) {
      for (const hair of ['hair_short', 'hair_afro', 'hair_straight_long']) {
        const eq = { skin: 'skin_wheat', hcolor: 'hcolor_dark_brown', hair, hat: hat.id, pet: pet ? 'pet_' + animal : undefined, clothes, ccolor: 'ccolor_blue', fshape: 'fshape_oval', ears: 'ears_small', pose, held }
        const sp = A.sceneParts(animal, eq, 'denetim', null, pet)
        const kid = sp.kid
        modes.add(sp.mode)
        const p = kid.find((q) => q.shade)
        assert.ok(p, `${animal}/${clothes} ${hat.id}: gölgeli şapka sahnede yok`)
        const [ax, ay, sx] = p.shade.from
        const [cx, cy, csx] = placeOf(p)
        const k = csx / sx, tx = cx - k * ax, ty = cy - k * ay
        for (const o of p.shade.on) {
          const q = kid.find((q) => q.src === o.src && !q.shade)
          if (!q) continue
          const want = [tx + k * o.at[0], ty + k * o.at[1], k * o.at[2], k * o.at[3]]
          const got = placeOf(q)
          const err = Math.max(...want.map((w, i) => Math.abs(w - got[i]) * (i < 2 ? 1 : 512)))
          if (err > 0.5) off.push(`${animal}/${clothes} ${hat.id} × ${hair} ${o.src}: ${err.toFixed(1)} px`)
        }
      }
    }
  }
  assert.deepEqual(off, [])
  for (const m of ['portre', 'yanimda', 'v2', 'temas', 'gol', 'elimde']) assert.ok(modes.has(m), 'sahne denenmedi: ' + m)
})

test('Sihirbaz silindirinin tepesi ile kıvrık kenarı arasında saydam yarık yok', () => {
  const src = HATS.find((hat) => hat.id === 'hat_tophat').raw.layer
  loadPlanes([src])
  const a = planes.get(src)
  for (let y = 107; y < 151; y++) {
    for (let x = 190; x < 323; x++) {
      assert.ok(a[y * N + x] > 127, `silindirin birleşiminde boşluk (${x},${y})`)
    }
  }
})

test('Piksel: gölge şapka konturundan dar düşer, yalnız saç/baş üstünde; şapkanın altına, boşluğa ve göze taşmaz', () => {
  const thin = [], loose = [], gaps = []
  let checked = 0
  for (const shape of SHAPES) {
    for (const hat of HATS) {
      for (const hair of HAIRS) {
        const h = A.headParts(input(hat, hair, shape))
        const p = shadedHat(h)
        loadPlanes([p.src, ...p.shade.on.flatMap((o) => [o.src, ...(o.cut ?? []).map((c) => c.src)])])
        const H = placed(planes.get(p.src), placeOf(p))
        const U = underUnion(p.shade)
        const S = A.shadeAlpha(H, U, N, ROWS, 1, 1, STOP)
        let sum = 0
        for (let i = 0; i < S.length; i++) {
          if (!S[i]) continue
          const y = Math.floor(i / N)
          sum += S[i]
          // Gölge ancak alt katman kadar koyu olabilir (boşluğa sızmaz), şapkanın opak yerinde yok, göz çizgisinde biter.
          assert.ok(S[i] <= Math.ceil(0.34 * U[i]) + 1, `${hat.id} × ${hair.id} × ${shape}: boşluğa taşma (${i % N},${y})`)
          assert.ok(S[i] <= Math.ceil(0.34 * (255 - H[i])) + 1, `${hat.id}: şapkanın altında gölge`)
          assert.ok(y < STOP, `${hat.id} × ${hair.id}: göze taşma, satır ${y}`)
          // Dar: üstünde REACH piksel içinde şapka var.
          let near = false
          for (let d = 0; d <= REACH && !near; d++) for (let dx = -2; dx <= 2 && !near; dx++) {
            const j = (y - d) * N + (i % N) + dx
            if (j >= 0 && H[j] > 0) near = true
          }
          if (!near) loose.push(`${hat.id} × ${hair.id} × ${shape} (${i % N},${y})`)
        }
        if (sum < 255 * 20) thin.push(`${hat.id} × ${hair.id} × ${shape}: ${Math.round(sum / 255)}`)
        // Hizalama: şapkanın orta bölümünde alt kenarın hemen altı boşsa şapka baştan kopuk duruyor.
        if (shape === 'oval') {
          const cols = []
          for (let x = 0; x < N; x++) { let b = -1; for (let y = 0; y < ROWS; y++) if (H[y * N + x] > 128) b = y; if (b >= 0 && b < ROWS - 3) cols.push([x, b]) }
          if (cols.length) {
            const L = cols[0][0], R = cols[cols.length - 1][0], W = R - L
            const mid = cols.filter(([x]) => x > L + W * 0.25 && x < R - W * 0.25)
            const open = mid.filter(([x, b]) => U[(b + 2) * N + x] < 40 && H[(b + 2) * N + x] < 40)
            if (open.length > mid.length * 0.15) gaps.push(`${hat.id} × ${hair.id}: orta kenarın %${Math.round(100 * open.length / mid.length)} altı boş`)
          }
        }
        checked++
      }
    }
  }
  assert.equal(checked, 60 * HAIRS.length * SHAPES.length)
  console.log(`Kontrol: ${checked} kombin, hizalama uyarısı ${gaps.length}, zayıf gölge ${thin.length}`)
  if (gaps.length) console.log(`Hizalama (şapka alt kenarı altı boş) ${gaps.length}:\n  ` + gaps.slice(0, 40).join('\n  '))
  if (thin.length) console.log(`Gölgesi çok az ${thin.length}:\n  ` + thin.slice(0, 40).join('\n  '))
  assert.deepEqual(loose.slice(0, 5), [], 'gölge şapka kenarından uzak')
})
