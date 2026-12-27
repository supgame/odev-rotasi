// node --test scripts/arkadas-elde-test.mjs — elde eşya varken arkadaş: tam gövde, önde, aynı zeminde, tutarlı boyda.
// Tarayıcı ve ağ gerekmez. Piksel ölçümü için npm ci yeterlidir. Özel Canvas kurulumu için UYUM_CANVAS verilebilir.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import react from '@vitejs/plugin-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { build } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const { createCanvas, loadImage, DOMMatrix, Path2D, Image } =
  (await import(process.env.UYUM_CANVAS ?? '@napi-rs/canvas')).default
globalThis.document = { createElement: () => createCanvas(1, 1) }
Object.assign(globalThis, { DOMMatrix, Path2D })
globalThis.Image = class extends Image {
  set src(src) { readFile(join(root, 'public', src)).then((bytes) => { super.src = bytes }, () => this.onerror()) }
}
const [bundle] = await build({
  root, configFile: false, envFile: false, mode: 'test', logLevel: 'error',
  plugins: [react(), {
    name: 'arkadas-entry',
    resolveId(id) {
      if (id.endsWith('.css')) return '\0bos'
      if (id.endsWith('arkadas-entry')) return '\0arkadas-entry'
    },
    load(id) {
      if (id === '\0bos') return ''
      if (id === '\0arkadas-entry') return [
        "export { Avatar, sceneOf, sceneParts } from '/src/avatar/Avatar.tsx'",
        "export { bondFor, buddyFor } from '/src/avatar/bond.ts'",
        "export { heldPetPlacement, heldStringPoints } from '/src/avatar/held.ts'",
        "export { ITEMS, SPECIES } from '/src/avatar/catalog.ts'",
        "export { draw } from '/src/avatar/render.ts'",
      ].join('\n')
    },
  }],
  build: {
    write: false, minify: false, lib: { entry: 'arkadas-entry', formats: ['es'] },
    rolldownOptions: { external: /^react(?:\/|$)/, output: { codeSplitting: false, paths: (id) => import.meta.resolve(id) } },
  },
})
const A = await import('data:text/javascript;base64,' + Buffer.from(bundle.output.find((o) => o.type === 'chunk').code).toString('base64'))

const PETS = A.SPECIES.map((s) => s.id)
const HELD = A.ITEMS.filter((i) => i.slot === 'held').map((i) => i.id)
const BONDED = ['trex', 'tiger', 'dragon', 'eagle', 'wolf', 'horse', 'unicorn']
const JERSEY = 'clothes_jersey_icardi', GOAL = 'pose_goal_icardi'
// Bildirilen görünüm: kaplan, tahta araba, mor yıldız gözlük, kedi kulaklı siyah bere ya da aşçı şapkası.
const REPORTED = { clothes: 'clothes_hoodie', glasses: 'glasses_star_purple', hat: 'hat_cat_black', hair: 'hair_short' }
const HEADS = [
  REPORTED, { ...REPORTED, hat: 'hat_chef' }, { ...REPORTED, hair: 'hair_straight_long' },
  { ...REPORTED, hat: undefined, hair: 'hair_afro' }, { ...REPORTED, hat: undefined, hair: 'hair_curly_long' },
]
const wear = (pet, eq) => ({ pet: 'pet_' + pet, ...eq })
const scene = (pet, eq) => A.sceneParts(pet, wear(pet, eq), 'x')
const markup = (pet, eq) => renderToStaticMarkup(createElement(A.Avatar, {
  animal: pet, equipped: wear(pet, eq), seed: 'x', size: 1000, pet: true, interactive: true,
}))

test('Bildirilen görünümün eşyaları katalogda', () => {
  for (const eq of HEADS) for (const id of Object.values(eq)) if (id) assert.ok(A.ITEMS.some((i) => i.id === id), id)
})

test('Her arkadaş × her eşya: omuz arkası çizimi yok, tek ve tam gövdeli çizim eşyadan sonra gelir', () => {
  for (const pet of PETS) for (const held of HELD) {
    const name = pet + '/' + held
    const s = A.sceneOf(pet, wear(pet, { ...REPORTED, held }), 'x', null, true, true)
    assert.ok(s.held && !s.buddy && !s.bond && !s.encounter && !s.contact, name)
    const html = markup(pet, { ...REPORTED, held })
    assert.ok(!html.includes('/bond/') && !html.includes('av-encounter-behind'), name)
    assert.equal(html.match(/av-held-companion|av-held-pet-encounter/g)?.length, 1, name)
    assert.ok(html.search(/av-held-companion|av-held-pet-encounter/) > html.indexOf('class="av-held '), name)
    assert.equal(html.match(/class="av-companion-ground"/g)?.length, 1, name)
    assert.ok(html.includes(s.held.item), name)
  }
})

test('Arkadaş kol katmanının altında kalmaz', async () => {
  const css = await readFile(join(root, 'src/avatar/heldScene.css'), 'utf8')
  assert.match(css, /\.avatar\.scene-held :is\(\.av-held-companion, \.av-held-pet-encounter\) \{ z-index: 3; \}/)
})

test('Çocuk eşya elindeyken arkadaşına bakar, uçurtmada uçurtmaya', () => {
  for (const pet of BONDED) {
    const at = (held) => A.sceneOf(pet, wear(pet, { held }), 'x', null, true, true).glance
    assert.equal(at('held_toycar'), A.buddyFor(pet), pet)
    assert.equal(at('held_kite'), undefined, pet)
  }
})

test('Eşyasız dokunuş, forma ve gol sahnesi eskisi gibi', () => {
  for (const pet of BONDED) {
    const at = (eq) => A.sceneOf(pet, wear(pet, eq), 'x', null, true, true)
    assert.equal(at({ clothes: 'clothes_tshirt' }).bond, A.bondFor(pet), pet)
    for (const held of [undefined, 'held_toycar']) {
      assert.equal(at({ clothes: JERSEY, held }).buddy, A.buddyFor(pet), pet)
      assert.equal(at({ pose: GOAL, held }).buddy, undefined, pet)
    }
    assert.match(markup(pet, { clothes: JERSEY }), new RegExp(`/bond/${pet}\\.webp`), pet)
  }
  // Formalı filin yeri eşya yerleşiminden ayrı.
  const { left, bottom, width } = A.heldPetPlacement('elephant', '', true)
  const near = (value, expected) => assert.ok(Math.abs(value - expected) < 1e-6, `${value} / ${expected}`)
  near(width, 0.28 / 0.51953125)
  near(left, 0.81 - (0.462890625 + 0.51953125 / 2) * width)
  near(bottom, 1 - (0.93 - (0.435546875 + 0.47265625) * width + width))
})

// ---- Gerçek çizimler, sahne koordinatında (avatar kenarı = N piksel). ----
const N = 400
const alpha = (canvas) => {
  const data = canvas.getContext('2d').getImageData(0, 0, N, N).data
  const plane = new Uint8Array(N * N)
  for (let i = 0; i < plane.length; i++) plane[i] = data[i * 4 + 3]
  return plane
}
const files = new Map()
const image = (src) => {
  if (!files.has(src)) files.set(src, readFile(join(root, 'public', src)).then(loadImage))
  return files.get(src)
}
// Her tepki karesinden yalnız alfa kopyası kalır. Görsel hazır olduktan
// sonra çizim ve okuma tek adımda biter, aynı tuval tekrar kullanılabilir.
const petCanvas = createCanvas(N, N)
async function petPlane(pet, held, src) {
  const at = scene(pet, { ...REPORTED, held }).heldPet
  const frame = await image(src ?? (at.src.startsWith('/') ? at.src : '/av/' + at.src))
  const g = petCanvas.getContext('2d')
  const w = at.width * N, x = at.left * N, y = (1 - at.bottom) * N - w
  g.clearRect(0, 0, N, N)
  g.save()
  if (at.flipX) { g.translate(2 * x + w, 0); g.scale(-1, 1) }
  g.drawImage(frame, x, y, w, w)
  g.restore()
  return alpha(petCanvas)
}
const inKid = async (s, paint) => {
  const canvas = createCanvas(N, N), g = canvas.getContext('2d')
  g.translate(s.kidBox.x * N, s.kidBox.y * N)
  g.scale(s.kidBox.size * N / 512, s.kidBox.size * N / 512)
  await paint(g)
  return alpha(canvas)
}
async function itemPlane(s) {
  const a = s.heldObject, [dx, dy, scale, degree] = a.place ?? [0, 0, 1, 0]
  const [px, py] = (a.pivot ?? [.5, .5]).map((p) => p * 512)
  return inKid(s, async (g) => {
    if (a.fixed) g.drawImage(await image('/av/' + a.fixed), 0, 0, 512, 512)
    g.translate(dx + px, dy + py); g.rotate(degree * Math.PI / 180); g.scale(scale, scale); g.translate(-px, -py)
    for (const src of [a.item, a.top]) if (src) g.drawImage(await image('/av/' + src), 0, 0, 512, 512)
    if (a.string) { g.setTransform(N / 512 * s.kidBox.size, 0, 0, N / 512 * s.kidBox.size, s.kidBox.x * N, s.kidBox.y * N); strokeString(g, a.string, 2.4) }
  })
}
function strokeString(g, string, width) {
  g.beginPath()
  for (const [x, y] of A.heldStringPoints(string)) g.lineTo(x, y)
  g.lineWidth = width; g.lineCap = 'round'; g.strokeStyle = '#000'; g.stroke()
}
const bounds = (plane) => {
  let x0 = N, y0 = N, x1 = -1, y1 = -1, count = 0
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (plane[y * N + x] > 24) {
    count++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
  }
  return { x0: x0 / N, y0: y0 / N, x1: (x1 + 1) / N, y1: (y1 + 1) / N, count }
}
const shared = (a, b) => a.reduce((sum, v, i) => sum + (v > 100 && b[i] > 100), 0)
// Görünen alan: .av-frame ve .av-clip kırpması; sahne alt ortadan 0.9 küçülür (index.css, poseV2.css).
const FRAME = (() => {
  const canvas = createCanvas(N, N), g = canvas.getContext('2d')
  const out = (v, o) => ((v - o) / 0.9 + o) * N
  const corner = (rx, ry, x, y, w, h) => { // alt köşeleri elips, üstü düz
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y + h - ry)
    g.ellipse(x + w - rx, y + h - ry, rx, ry, 0, 0, Math.PI / 2); g.lineTo(x + rx, y + h)
    g.ellipse(x + rx, y + h - ry, rx, ry, 0, Math.PI / 2, Math.PI); g.closePath()
  }
  corner(.21 * N / .9, .16 * N / .9, out(.02, .5), out(.04, .99), .96 * N / .9, .95 * N / .9); g.clip()
  corner(.26 * N, .14 * N, 0, 0, N, N); g.clip()
  corner(.22 * N, .15 * N, .02 * N, 0, .96 * N, .99 * N); g.fill()
  return alpha(canvas)
})()

test('Bütün arkadaşlar aynı zeminde, tutarlı boyda ve kırpılmadan durur', async () => {
  for (const [held, reach] of [['held_toycar', 0.345], ['held_kite', 0.235]]) for (const pet of PETS) {
    const plane = await petPlane(pet, held), box = bounds(plane), name = `${pet}/${held} ${JSON.stringify(box)}`
    assert.ok(Math.abs(box.y1 - 0.93) < 0.012, 'zemin ' + name)
    const long = Math.max(box.x1 - box.x0, box.y1 - box.y0)
    assert.ok(Math.abs(long - reach) < 0.02, 'boy ' + name)
    const cut = plane.reduce((sum, v, i) => sum + (v > 100 && FRAME[i] < 100), 0)
    // Yuvarlak köşede kenar yumuşatması payı: çizimin en çok binde beşi.
    assert.ok(cut <= box.count * 0.005, `kırpılan ${cut} ` + name)
    const [x, y, w, h] = scene(pet, { held }).heldPet.visible
    assert.ok(box.x0 > x - .01 && box.x1 < x + w + .01 && box.y0 > y - .01 && box.y1 < y + h + .01, 'dokunma alanı ' + name)
  }
})

test('Arkadaş eldeki eşyayı, elleri ve çocuğun yüzünü kapatmaz; tepki kareleri de', async () => {
  const faces = await Promise.all(HEADS.map(async (eq) => {
    const s = scene('tiger', { ...eq, held: 'held_toycar' })
    return inKid(s, async (g) => {
      const base = s.heldKid.find((p) => p.src.startsWith('base/'))
      g.drawImage(await A.draw([base], 512), 0, 0)
    })
  }))
  const hands = JSON.parse(await readFile(join(root, 'public/av/held/poses.json'), 'utf8'))
  for (const held of HELD) {
    const s = scene('tiger', { ...REPORTED, held })
    const item = await itemPlane(s)
    const skin = await inKid(s, async (g) => {
      const mask = createCanvas(512, 512), m = mask.getContext('2d')
      m.drawImage(await image('/av/' + hands.clothes_hoodie.frontSkinMask), 0, 0, 512, 512)
      const px = m.getImageData(0, 0, 512, 512)
      for (let i = 0; i < px.data.length; i += 4) px.data[i + 3] = px.data[i] * px.data[i + 3] / 255
      m.putImageData(px, 0, 0); g.drawImage(mask, 0, 0)
    })
    for (const pet of PETS) {
      const at = scene(pet, { ...REPORTED, held })
      const frames = at.heldPetReaction?.frames.map((f) => '/av/' + f) ?? []
      for (const src of [undefined, ...frames]) {
        const plane = await petPlane(pet, held, src), name = `${pet}/${held}/${src ?? 'durağan'}`
        assert.equal(shared(plane, item), 0, 'eşya ' + name)
        assert.equal(shared(plane, skin), 0, 'el ' + name)
        for (const face of faces) assert.equal(shared(plane, face), 0, 'yüz ' + name)
      }
    }
  }
})

test('Uçurtma her saçta arkadaştan ayrı durur', async () => {
  for (const eq of HEADS) {
    const s = scene('tiger', { ...eq, held: 'held_kite' }), item = await itemPlane(s)
    for (const pet of PETS) assert.equal(shared(await petPlane(pet, 'held_kite'), item), 0, `${pet}/${eq.hair}`)
  }
})

test('Uçurtma ipi her saçta arkadaşın solundan boşlukla geçer; tepki kareleri de', async () => {
  for (const eq of HEADS) {
    const s = scene('wolf', { ...eq, held: 'held_kite' }), { string, pivot, place } = s.heldObject
    const points = A.heldStringPoints(string)
    // Makara elde, ip ucu uçurtmanın bağlanma noktasında.
    assert.deepEqual(points[0], [270, 428], eq.hair)
    assert.deepEqual(points.at(-1), [pivot[0] * 512 + (place?.[0] ?? 0), pivot[1] * 512], eq.hair)
    // Arkadaş hizasında ip hep en geniş arkadaşın solunda (kid tuvali px).
    assert.ok(points.every(([x, y]) => y < 340 || x < 400), eq.hair)
    // Her yanda en az 8 kid px boşluk.
    const wide = await inKid(s, (g) => strokeString(g, string, 2.4 + 16))
    for (const pet of PETS) {
      const at = scene(pet, { ...eq, held: 'held_kite' })
      for (const src of [undefined, ...(at.heldPetReaction?.frames.map((f) => '/av/' + f) ?? [])]) {
        assert.equal(shared(await petPlane(pet, 'held_kite', src), wide), 0, `${pet}/${eq.hair}/${src ?? 'durağan'}`)
      }
    }
  }
})

test('Krem kontur yalnız koyu uzun bukle + at + elde eşyada', () => {
  const rim = (pet, eq) => markup(pet, eq).includes('av-held-pet-rim')
  assert.ok(rim('horse', { hair: 'hair_curly_long', held: 'held_toycar' }))
  assert.ok(!rim('horse', { hair: 'hair_short', held: 'held_toycar' }))
  assert.ok(!rim('horse', { hair: 'hair_curly_long' }))
  assert.ok(!rim('cat', { hair: 'hair_curly_long', held: 'held_toycar' }))
})

test('Tünek yalnız elde eşyalı papağanda; dal ayak çizgisinde, eşyaya değmez', async () => {
  for (const pet of PETS) {
    assert.equal(markup(pet, { held: 'held_toycar' }).includes('av-held-perch'), pet === 'parrot', pet)
    assert.ok(!markup(pet, {}).includes('av-held-perch'), pet)
  }
  assert.ok(!markup('parrot', { clothes: JERSEY }).includes('av-held-perch'))
  for (const held of HELD) {
    const s = scene('parrot', { ...REPORTED, held }), [x, y, w, h] = s.heldPet.visible
    const d = markup('parrot', { ...REPORTED, held }).match(/class="av-held-perch".*? d="([^"]+)"/)[1]
    const feet = Number(d.match(/^M[\d.]+ ([\d.]+)V/)[1]) / 100
    // Kaynak çizimde ayaklar 420–441. satır (512 px).
    const [, top, , height] = [0, 305, 0, 184]
    assert.ok(feet > y + h * (420 - top) / height && feet < y + h * (441 - top) / height, held)
    const perch = createCanvas(N, N), g = perch.getContext('2d')
    g.scale(N / 100, N / 100); g.lineWidth = 2.2; g.strokeStyle = '#000'; g.stroke(new Path2D(d))
    assert.equal(shared(alpha(perch), await itemPlane(s)), 0, held)
    assert.ok(x + w + 0.012 < 0.98, held)
  }
})
