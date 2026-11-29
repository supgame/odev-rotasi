// #/denetim için birleşim listeleri ve otomatik piksel kontrolleri.
// Renkler maskeyle boyandığı için şekli değiştirmez: şekil grupları renk yerine biçim temsilcileriyle eksiksiz taranır,
// her maske de bütün renkleriyle bir kez (G7) denetlenir.
import type { Equipped } from '../data/types'
import { ITEMS, MANIFEST } from './catalog'
import { draw, type Part } from './render'
import { sceneParts } from './Avatar'

const ids = (slot: string) => ITEMS.filter((i) => i.slot === slot).map((i) => i.id)
export const HAIRS = ids('hair')
export const HATS = ids('hat')
export const CLOTHES = ids('clothes')
export const HELDS = ids('held')
export const FSHAPES = ids('fshape')
export const EARS = ids('ears')
export const FACES = ids('face')
export const MOUTHS = ids('mouth')
export const ESHAPES = ids('eshape')
const firstOfLayer = (slot: string) => {
  const seen = new Set<string>()
  return ITEMS.filter((i) => i.slot === slot && !seen.has(i.raw.layer) && seen.add(i.raw.layer)).map((i) => i.id)
}
/** Biçim temsilcileri (aynı çizim, farklı renk olanlardan biri). */
export const HAT_SHAPES = ['', ...firstOfLayer('hat')]
export const GLASS_SHAPES = ['', ...firstOfLayer('glasses')]

export interface Scene { id: string; name: string; animal: string; pose: string; pet: boolean }
export const SCENES: Scene[] = [
  { id: 'portre', name: 'Portre (hayvansız)', animal: 'fox', pose: 'pose_side', pet: false },
  { id: 'yan-normal', name: 'Yanımda · tilki', animal: 'fox', pose: 'pose_side', pet: true },
  { id: 'yan-uzun', name: 'Yanımda · zürafa (uzun)', animal: 'giraffe', pose: 'pose_side', pet: true },
  { id: 'yan-iri', name: 'Yanımda · ejderha (iri)', animal: 'dragon', pose: 'pose_side', pet: true },
  { id: 'avuc-civciv', name: 'Avuç · civciv', animal: 'chick', pose: 'pose_side', pet: true },
  { id: 'temas-kedi', name: 'Temas · kedi', animal: 'cat', pose: 'pose_side', pet: true },
  { id: 'temas-kopek', name: 'Temas · köpek', animal: 'dog', pose: 'pose_side', pet: true },
  { id: 'temas-tavsan', name: 'Temas · tavşan', animal: 'rabbit', pose: 'pose_side', pet: true },
  { id: 'kucak-tavsan', name: 'Kucak · tavşan', animal: 'rabbit', pose: 'pose_hug', pet: true },
  { id: 'kucak-kedi', name: 'Kucak · kedi', animal: 'cat', pose: 'pose_hug', pet: true },
  { id: 'kucak-kopek', name: 'Kucak · köpek', animal: 'dog', pose: 'pose_hug', pet: true },
  { id: 'kucak-civciv', name: 'Kucak · civciv', animal: 'chick', pose: 'pose_hug', pet: true },
]
const SC = new Map(SCENES.map((s) => [s.id, s]))
/** Saç × şapka için baş dönüşümü farklı olan sahneler. */
const HEAD_SCENES = [
  { scene: 'kucak-tavsan', clothes: 'clothes_blazer', name: 'Kucak (eski çizim)' },
  { scene: 'kucak-tavsan', clothes: 'clothes_hoodie', name: 'Kucak v2' },
  { scene: 'avuc-civciv', clothes: 'clothes_tshirt', name: 'Avuç v2' },
]

export const BASE: Equipped = {
  skin: 'skin_wheat', hcolor: 'hcolor_dark_brown', hair: 'hair_short', clothes: 'clothes_tshirt', ccolor: 'ccolor_blue',
  fshape: 'fshape_oval', ears: 'ears_small', cheek: 'cheek_none', eyes: 'eyes_brown', face: 'face_smile',
  mouth: 'mouth_expression', nose: 'nose_original', brow: 'brow_expression', eshape: 'eshape_expression', pose: 'pose_side',
}

export interface Combo { key: string; label: string; scene: string; eq: Equipped }
export interface Group { id: string; name: string; axes: string; combos: () => Combo[] }

const short = (id: string) => id.replace(/^[a-z]+_/, '') || 'yok'
const combo = (scene: string, eq: Equipped, label: string): Combo => {
  const s = SC.get(scene)!
  const e: Equipped = { ...BASE, ...eq, pose: s.pose }
  for (const k of Object.keys(e) as (keyof Equipped)[]) if (e[k] === '') delete e[k]
  return { key: scene + '|' + JSON.stringify(e), label, scene, eq: e }
}

const REPORTED = (): Combo[] => [
  ...['hair_afro', 'hair_curly', 'hair_short'].map((hair) => combo('kucak-tavsan', { hair, hat: 'hat_pom_navy', glasses: 'glasses_square_navy', clothes: 'clothes_knight', hcolor: 'hcolor_dark_brown' }, `zırh · bere · gözlük · ${short(hair)}`)),
  combo('portre', { hair: 'hair_afro', hat: 'hat_pom_red' }, 'afro · bere'),
  combo('portre', { hair: 'hair_bob', hat: 'hat_cap_red' }, 'bob · kep'),
  combo('kucak-tavsan', { hair: 'hair_wavy_long', hat: 'hat_wizard_purple', clothes: 'clothes_hoodie' }, 'kucak v2 · büyücü'),
  combo('avuc-civciv', { hair: 'hair_bun', hat: 'hat_crown', clothes: 'clothes_tshirt' }, 'avuç v2 · taç'),
  combo('kucak-kedi', { hair: 'hair_side_part', clothes: 'clothes_blazer' }, 'kedi kucak · ceket'),
  combo('kucak-kopek', { hair: 'hair_ponytail', clothes: 'clothes_tracksuit' }, 'köpek kucak · eşofman'),
  combo('temas-kedi', { hair: 'hair_short', clothes: 'clothes_overalls' }, 'kedi temas · tulum'),
  combo('yan-normal', { hair: 'hair_short', clothes: 'clothes_overalls', held: 'held_football' }, 'Elimde top · tulum'),
]

export const GROUPS: Group[] = [
  { id: 'G0', name: 'Bildirilen ve örnek kombinler (eski/yeni)', axes: 'elle seçilmiş', combos: REPORTED },
  { id: 'G1', name: 'Saç × şapka (portre, bütün renkli şapkalar)', axes: `${HAIRS.length} saç × ${HATS.length + 1} şapka`,
    combos: () => HAIRS.flatMap((hair) => ['', ...HATS].map((hat) => combo('portre', { hair, hat }, `${short(hair)} · ${short(hat)}`))) },
  { id: 'G1s', name: 'Saç × şapka biçimi × sahne başı (kucak, v2)', axes: `${HAIRS.length} saç × ${HAT_SHAPES.length} şapka × ${HEAD_SCENES.length} sahne`,
    combos: () => HEAD_SCENES.flatMap((h) => HAIRS.flatMap((hair) => HAT_SHAPES.map((hat) => combo(h.scene, { hair, hat, clothes: h.clothes }, `${h.name} · ${short(hair)} · ${short(hat)}`)))) },
  { id: 'G2', name: 'Saç × gözlük × şapka (biçimler)', axes: `${HAIRS.length} saç × ${GLASS_SHAPES.length} gözlük × ${HAT_SHAPES.length} şapka`,
    combos: () => HAIRS.flatMap((hair) => GLASS_SHAPES.flatMap((glasses) => HAT_SHAPES.map((hat) => combo('portre', { hair, glasses, hat }, `${short(hair)} · ${short(glasses)} · ${short(hat)}`)))) },
  { id: 'G3', name: 'Saç × kıyafet × poz/sahne (hayvan sınıfı)', axes: `${HAIRS.length} saç × ${CLOTHES.length} kıyafet × ${SCENES.length} sahne`,
    combos: () => SCENES.flatMap((s) => CLOTHES.flatMap((clothes) => HAIRS.map((hair) => combo(s.id, { hair, clothes }, `${s.name} · ${short(clothes)} · ${short(hair)}`)))) },
  { id: 'G4', name: 'Elimde × kıyafet × poz/sahne', axes: `${HELDS.length} eşya × ${CLOTHES.length} kıyafet × ${SCENES.length} sahne`,
    combos: () => SCENES.flatMap((s) => HELDS.flatMap((held) => CLOTHES.map((clothes) => combo(s.id, { held, clothes }, `${s.name} · ${short(held)} · ${short(clothes)}`)))) },
  { id: 'G5', name: 'Yüz şekli × kulak × saç × şapka biçimi', axes: `${FSHAPES.length} yüz × ${EARS.length} kulak × ${HAIRS.length} saç × ${HAT_SHAPES.length} şapka`,
    combos: () => FSHAPES.flatMap((fshape) => EARS.flatMap((ears) => HAIRS.flatMap((hair) => HAT_SHAPES.map((hat) => combo('portre', { fshape, ears, hair, hat }, `${short(fshape)} · ${short(ears)} · ${short(hair)} · ${short(hat)}`))))) },
  { id: 'G6', name: 'İfade × ağız × göz biçimi', axes: `${FACES.length} ifade × ${MOUTHS.length} ağız × ${ESHAPES.length} göz`,
    combos: () => FACES.flatMap((face) => MOUTHS.flatMap((mouth) => ESHAPES.map((eshape) => combo('portre', { face, mouth, eshape }, `${short(face)} · ${short(mouth)} · ${short(eshape)}`)))) },
]

// ---- Piksel kontrolleri ------------------------------------------------------------------------
const N = 256
// Avatar.tsx ile aynı: siperlikli şapkada hacimli saç bilerek şapkanın etrafından görünür.
const VOLUME = new Set(['hair_afro', 'hair_bun', 'hair_spiky', 'hair_space_buns', 'hair_curly'])
const BRIMMED = new Set(['hat/cap.webp', 'hat/bucket.webp', 'hat/cowboy.webp', 'hat/pirate.webp', 'hat/wizard.webp'])
async function px(parts: Part[], n = N) {
  if (!parts.length) return null
  const c = await draw(parts, n)
  return c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, n, n).data
}
const isHair = (p: Part) => p.src.startsWith('hair/') && p.src.includes('_front')
const isHat = (p: Part) => p.src.startsWith('hat/')

export interface Finding { kind: string; value: number; note: string }
export interface Result { key: string; group: string; label: string; scene: string; mode: string; eq: Equipped; findings: Finding[] }

/** Kapalı (dışarıdan ulaşılamayan) saydam alanlar: kesik/boşluk. Küçük kırıntılar sayılmaz. */
function holes(a: Uint8ClampedArray, n: number) {
  const seen = new Uint8Array(n * n)
  const tr = (i: number) => a[i * 4 + 3] < 64
  const q: number[] = []
  for (let i = 0; i < n; i++) for (const k of [i, (n - 1) * n + i, i * n, i * n + n - 1]) if (tr(k) && !seen[k]) { seen[k] = 1; q.push(k) }
  while (q.length) {
    const k = q.pop()!, x = k % n, y = (k / n) | 0
    for (const j of [x > 0 ? k - 1 : -1, x < n - 1 ? k + 1 : -1, y > 0 ? k - n : -1, y < n - 1 ? k + n : -1]) if (j >= 0 && !seen[j] && tr(j)) { seen[j] = 1; q.push(j) }
  }
  let total = 0
  for (let k = 0; k < n * n; k++) if (tr(k) && !seen[k]) {
    let size = 0
    const st = [k]; seen[k] = 1
    while (st.length) {
      const m = st.pop()!, x = m % n, y = (m / n) | 0
      size++
      for (const j of [x > 0 ? m - 1 : -1, x < n - 1 ? m + 1 : -1, y > 0 ? m - n : -1, y < n - 1 ? m + n : -1]) if (j >= 0 && !seen[j] && tr(j)) { seen[j] = 1; st.push(j) }
    }
    if (size >= 4) total += size
  }
  return total
}

const hex = (h: string) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]

/** En uzun düz kesim: yatay ya da dikey bir çizgi boyunca dolu pikselin hemen yanının boş olduğu en uzun koşu (256 px ölçeğinde). */
function straightCut(a: Uint8ClampedArray, n: number, solid: (k: number) => boolean = (k) => a[k * 4 + 3] > 128, empty: (k: number) => boolean = (k) => a[k * 4 + 3] < 20, topOnly = false) {
  let best = 0, at = ''
  for (let y = 1; y < n - 2; y++) for (const dir of topOnly ? [-1] : [-1, 1]) {
    let run = 0
    for (let x = 1; x < n - 1; x++) {
      const k = y * n + x
      run = solid(k) && empty(k + dir * n) ? run + 1 : 0
      if (run > best) { best = run; at = `y${y * 2}` }
    }
  }
  if (!topOnly) for (let x = 1; x < n - 1; x++) for (const dir of [-1, 1]) {
    let run = 0
    for (let y = 1; y < n - 2; y++) {
      const k = y * n + x
      run = solid(k) && empty(k + dir) ? run + 1 : 0
      if (run > best) { best = run; at = `x${x * 2}` }
    }
  }
  return { run: best, at }
}

interface Shape { edge: number; holes: number; cut: number; cutAt: string; hairCut: number; hairCutAt: string; top: number }
const shapes = new Map<string, Promise<Shape | null>>()
/** Bir birleşimin şekil ölçüleri (taban karşılaştırması için önbellekli). */
function measure(scene: Scene, eq: Equipped): Promise<Shape | null> {
  const key = scene.id + JSON.stringify(eq)
  let p = shapes.get(key)
  if (!p) {
    p = (async () => {
      const sp = sceneParts(scene.animal, eq, 'denetim', null, scene.pet)
      const all = await px(sp.kid)
      if (!all) return null
      let edge = 0
      for (let i = 0; i < N; i++) for (const k of [i, i * N, i * N + N - 1]) if (all[k * 4 + 3] > 128) edge++
      const cut = straightCut(all, N)
      let hairCut = { run: 0, at: '' }, top = 0
      const hatParts = sp.kid.filter(isHat)
      if (hatParts.length) {
        const [hair, hat] = await Promise.all([px(sp.kid.filter(isHair)), px(hatParts)])
        if (hair && hat) {
          // Açıkta kalan saçın düz kesik kenarı (şapka satırında kesilip yana taşan "kanat").
          const vis = (k: number) => hair[k * 4 + 3] > 128 && hat[k * 4 + 3] < 76
          hairCut = straightCut(hair, N, vis, (k) => hair[k * 4 + 3] < 20 && hat[k * 4 + 3] < 20 && all[k * 4 + 3] < 20, true)
          const colTop = new Array(N).fill(N)
          for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (hat[(y * N + x) * 4 + 3] > 128) colTop[x] = Math.min(colTop[x], y)
          for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (vis(y * N + x) && colTop[x] < N && y < colTop[x] - 1) top++
          top *= 4
        }
      }
      return { edge, holes: holes(all, N) * 4, cut: cut.run * 2, cutAt: cut.at, hairCut: hairCut.run * 2, hairCutAt: hairCut.at, top }
    })()
    shapes.set(key, p)
    if (shapes.size > 4000) shapes.delete(shapes.keys().next().value!)
  }
  return p
}

/** Taban: aynı birleşimin incelenen ekseni çıkarılmış hâli. Taban hatası birleşime yüklenmez. */
function baseline(group: string, eq: Equipped): Equipped {
  const b: Equipped = { ...eq }
  if (group === 'G3') b.clothes = 'clothes_tshirt'
  else if (group === 'G4') delete b.held
  else if (group === 'G6') { b.face = 'face_smile'; b.mouth = 'mouth_expression'; b.eshape = 'eshape_expression' }
  else { delete b.hat; delete b.glasses }
  return b
}

export async function check(c: Combo, group: string): Promise<Result> {
  const s = SC.get(c.scene)!
  const sp = sceneParts(s.animal, c.eq, 'denetim', null, s.pet)
  const f: Finding[] = []
  const bEq = baseline(group, c.eq)
  const [m, b] = await Promise.all([measure(s, c.eq), JSON.stringify(bEq) === JSON.stringify(c.eq) ? Promise.resolve(null) : measure(s, bEq)])
  if (m) {
    if (m.edge - (b?.edge ?? 0) > 4) f.push({ kind: 'tuval', value: m.edge, note: 'parça tuvalin üst/yan kenarında kesiliyor' })
    if (b && m.holes - b.holes > 200) f.push({ kind: 'bosluk', value: m.holes, note: 'figürün içinde yeni saydam boşluk' })
    if (b && m.cut >= 40 && m.cut - b.cut >= 12) f.push({ kind: 'duz-kesik', value: m.cut, note: `${m.cutAt} boyunca ${m.cut} px düz kesik kenar` })
    if (m.hairCut >= 32) f.push({ kind: 'sac-kesik', value: m.hairCut, note: `şapka altından taşan saç ${m.hairCutAt} çizgisinde düz kesiliyor (kanat)` })
    if (m.top > 1500 && !(VOLUME.has(c.eq.hair ?? '') && BRIMMED.has(sp.kid.find(isHat)?.src ?? ''))) f.push({ kind: 'tepe', value: m.top, note: 'saç şapkanın üstünden çıkıyor' })
  }
  if (sp.grip && sp.garment) {
    // Elimde/temas kolu, kıyafetin kendi kol rengiyle uyuşuyor mu.
    const g = await px([sp.garment], 128)
    if (g) {
      let r = 0, gg = 0, b = 0, m = 0
      for (let y = 105; y < 125; y++) for (let x = 28; x < 41; x++) {
        const k = (y * 128 + x) * 4
        if (g[k + 3] > 200) { r += g[k]; gg += g[k + 1]; b += g[k + 2]; m++ }
      }
      const sleeve = sp.grip[0].color
      if (m > 10 && sleeve) {
        const [sr, sg, sb] = hex(sleeve)
        const d = Math.hypot(r / m - sr, gg / m - sg, b / m - sb)
        if (d > 110) f.push({ kind: 'kol-rengi', value: Math.round(d), note: `kol #${sleeve}, kıyafet rgb(${Math.round(r / m)},${Math.round(gg / m)},${Math.round(b / m)})` })
      }
    }
  }
  if (c.eq.held && s.pose === 'pose_hug' && s.pet && !sp.aside) f.push({ kind: 'gizli', value: 1, note: 'Kucağımda seçiliyken Elimde eşyası görünmüyor' })
  if (c.eq.held && !sp.held && !(s.pose === 'pose_hug' && s.pet)) f.push({ kind: 'gizli', value: 1, note: 'Elimde eşyası çizilmedi' })
  return { key: c.key, group, label: c.label, scene: c.scene, mode: sp.mode, eq: c.eq, findings: f }
}

// ---- G7: maskeler (her maske, o yuvanın bütün renkleriyle bir kez) --------------------------------
const BASE_URL = `${import.meta.env?.BASE_URL ?? '/'}av/`
const imgCache = new Map<string, Promise<ImageData>>()
function raw(path: string, n = 256) {
  let p = imgCache.get(path + n)
  if (!p) {
    p = new Promise((ok, no) => {
      const im = new Image()
      im.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = n
        const x = c.getContext('2d', { willReadFrequently: true })!
        x.drawImage(im, 0, 0, n, n); ok(x.getImageData(0, 0, n, n))
      }
      im.onerror = () => no(new Error(path))
      im.src = BASE_URL + path
    })
    imgCache.set(path + n, p)
  }
  return p
}

export interface MaskJob { key: string; label: string; src: string; mask: string; ref: number; colors: [string, string][] }
export function maskJobs(): MaskJob[] {
  const jobs: MaskJob[] = []
  const colorsOf = (slot: string) => ITEMS.filter((i) => i.slot === slot && i.raw.color).map((i) => [i.id, i.raw.color as string] as [string, string])
  const hc = colorsOf('hcolor'), cc = colorsOf('ccolor'), sk = colorsOf('skin'), ey = colorsOf('eyes')
  for (const h of ITEMS.filter((i) => i.slot === 'hair')) for (const k of Object.keys(h.raw.layers ?? {})) {
    const src = h.raw.layers[k], mask = h.raw.mask?.[k]
    if (src && mask) jobs.push({ key: `${h.id}:${k}`, label: `${h.id} ${k}`, src, mask, ref: h.raw.ref[k], colors: hc })
  }
  const seen = new Set<string>()
  for (const slot of ['hat', 'glasses']) {
    const byLayer = new Map<string, [string, string][]>()
    for (const i of ITEMS.filter((x) => x.slot === slot && x.raw.mask)) byLayer.set(i.raw.layer, [...(byLayer.get(i.raw.layer) ?? []), [i.id, i.raw.color]])
    for (const i of ITEMS.filter((x) => x.slot === slot && x.raw.mask)) if (!seen.has(i.raw.layer)) {
      seen.add(i.raw.layer)
      jobs.push({ key: i.raw.layer, label: i.raw.layer, src: i.raw.layer, mask: i.raw.mask, ref: i.raw.ref, colors: byLayer.get(i.raw.layer)! })
    }
  }
  for (const i of ITEMS.filter((x) => x.slot === 'clothes' && x.raw.mask && x.raw.tintable !== false)) jobs.push({ key: i.id, label: i.id, src: i.raw.layer, mask: i.raw.mask, ref: i.raw.ref, colors: cc })
  const V = MANIFEST.variants
  for (const shape of FSHAPES.map((s) => s.replace('fshape_', ''))) {
    jobs.push({ key: 'base_' + shape, label: 'ten ' + shape, src: V.base.replace('{shape}', shape), mask: V.mask.replace('{shape}', shape), ref: MANIFEST.base.skinRef, colors: sk })
    for (const ear of EARS.map((e) => e.replace('ears_', ''))) {
      const sub = (t: string) => t.replace('{shape}', shape).replace('{ears}', ear)
      jobs.push({ key: `ear_${ear}_${shape}`, label: `kulak ${ear} ${shape}`, src: sub(V.ears.layer), mask: sub(V.ears.mask), ref: V.ears.ref, colors: sk })
    }
  }
  for (const e of ITEMS.filter((x) => x.slot === 'eshape' && x.raw.mask)) if (!seen.has(e.raw.layer)) {
    seen.add(e.raw.layer)
    jobs.push({ key: e.id, label: e.raw.layer, src: e.raw.layer, mask: e.raw.mask, ref: e.raw.ref, colors: ey })
  }
  return jobs
}

/** Maske katmanla hizalı mı (saydam alana taşan maske) ve renk patlıyor mu (lum/ref çok yüksek → beyaza doyma). */
export async function checkMask(j: MaskJob): Promise<Result> {
  const [im, mk] = await Promise.all([raw(j.src), raw(j.mask)])
  let mArea = 0, outside = 0
  const lums: number[] = []
  for (let k = 0; k < im.data.length; k += 4) {
    const m = mk.data[k] / 255
    if (m < 0.5) continue
    mArea++
    if (im.data[k + 3] < 26) { outside++; continue }
    lums.push(0.2126 * im.data[k] + 0.7152 * im.data[k + 1] + 0.0722 * im.data[k + 2])
  }
  const f: Finding[] = []
  if (mArea && outside / mArea > 0.08) f.push({ kind: 'maske-tasma', value: Math.round(outside / mArea * 100), note: '% maske katmanın dışında' })
  for (const [id, col] of j.colors) {
    const c = hex(col)
    let blown = 0
    for (const l of lums) if (c.some((v) => v * l / j.ref > 255 * 1.15)) blown++
    if (lums.length && blown / lums.length > 0.25) f.push({ kind: 'renk-patlak', value: Math.round(blown / lums.length * 100), note: `${id}: boyalı alanın %${Math.round(blown / lums.length * 100)}'i doyuyor` })
  }
  return { key: j.key, group: 'G7', label: j.label, scene: 'portre', mode: 'maske', eq: {}, findings: f }
}
