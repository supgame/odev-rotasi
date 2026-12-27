// #/denetim için birleşim listeleri ve otomatik piksel kontrolleri.
// Renkler maskeyle boyandığı için şekli değiştirmez: şekil grupları renk yerine biçim temsilcileriyle eksiksiz taranır,
// her maske de bütün renkleriyle bir kez (G7) denetlenir.
//
// Kontroller (akış A, 29 Kas 2026): her birleşim, <Avatar>'ın gerçek sahne yerleşimiyle (DOM'dan bir kez ölçülür,
// sahne yerleşimi başına önbellek) 256 px "sahne tuvaline" çizilir. Çocuk katmanı sceneParts().kid'den, kol/el
// sceneParts().heldPose veya temas katmanlarından, hayvan/eşya görselleri olduğu gibi gelir. Anlam ayrımı boyama farkıyla yapılır: aynı birleşim
// ten (ve saç) rengi değiştirilerek bir kez daha çizilir, değişen pikseller o malzemedir. Böylece çizim kodu
// değişse de kontroller "nerede ten, nerede saç, hangi katman üstte" sorusunu çıktının kendisinden yanıtlar.
// Kontrol ONAY VERMEZ, yalnız şüpheliyi sıralar.
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { Equipped } from '../data/types'
import { ITEMS, MANIFEST, SPECIES } from './catalog'
import { compose, type Part } from './render'
import { Avatar, availablePoses, sceneParts } from './Avatar'
import { sportOf } from './goal'
import { hatBox } from './motion/regions'
import { rotor, rotorBase } from './motion/surface'
import { SIDE_HEAD_CLIP } from './sideHeadClip'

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
const CLASS_SCENES: Scene[] = [
  { id: 'portre', name: 'Portre (hayvansız)', animal: 'fox', pose: 'pose_side', pet: false },
  { id: 'yan-normal', name: 'Yanımda · tilki', animal: 'fox', pose: 'pose_side', pet: true },
  { id: 'yan-uzun', name: 'Yanımda · zürafa (uzun)', animal: 'giraffe', pose: 'pose_side', pet: true },
  { id: 'yan-iri', name: 'Yanımda · ejderha (iri)', animal: 'dragon', pose: 'pose_side', pet: true },
  { id: 'avuc-civciv', name: 'Avuç · civciv', animal: 'chick', pose: 'pose_side', pet: true },
  { id: 'temas-kedi', name: 'Temas · kedi', animal: 'cat', pose: 'pose_side', pet: true },
  { id: 'temas-kopek', name: 'Temas · köpek', animal: 'dog', pose: 'pose_side', pet: true },
  { id: 'temas-tavsan', name: 'Temas · tavşan', animal: 'rabbit', pose: 'pose_side', pet: true },
  ...(['elephant', 'horse', 'unicorn', 'trex', 'kuromi'] as const).map((animal): Scene => ({
    id: `temas-${animal}`, name: `Temas · ${SPECIES.find((s) => s.id === animal)?.name}`, animal, pose: '', pet: true,
  })),
  { id: 'kucak-tavsan', name: 'Kucak · tavşan', animal: 'rabbit', pose: 'pose_hug', pet: true },
  { id: 'kucak-kedi', name: 'Kucak · kedi', animal: 'cat', pose: 'pose_hug', pet: true },
  { id: 'kucak-kopek', name: 'Kucak · köpek', animal: 'dog', pose: 'pose_hug', pet: true },
  { id: 'kucak-civciv', name: 'Kucak · civciv', animal: 'chick', pose: 'pose_hug', pet: true },
]
const HELD_SCENES = SPECIES.flatMap(({ id, name }) => availablePoses(id).map((pose): Scene =>
  CLASS_SCENES.find((s) => s.pet && s.animal === id && s.pose === pose) ?? {
    id: `${pose}-${id}`, name: `${pose === 'pose_hug' ? 'Kucak' : 'Yanımda'} · ${name}`, animal: id, pose, pet: true,
  },
))
export const SCENES = [...new Map([...CLASS_SCENES, ...HELD_SCENES].map((s) => [s.id, s])).values()]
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
export interface Group { id: string; name: string; axes: string; count?: number; combos: () => Combo[] }

const short = (id: string) => id.replace(/^[a-z]+_/, '') || 'yok'
export const makeCombo = (scene: string, eq: Equipped, label: string): Combo => {
  const s = SC.get(scene)!
  const e: Equipped = { ...BASE, ...eq, pose: s.pose, pet: s.pet ? 'pet_' + s.animal : undefined }
  for (const k of Object.keys(e) as (keyof Equipped)[]) if (e[k] === '') delete e[k]
  return { key: scene + '|' + JSON.stringify(e), label, scene, eq: e }
}

const REPORTED = (): Combo[] => [
  ...['hair_afro', 'hair_curly', 'hair_short'].map((hair) => makeCombo('kucak-tavsan', { hair, hat: 'hat_pom_navy', glasses: 'glasses_square_navy', clothes: 'clothes_knight', hcolor: 'hcolor_dark_brown' }, `zırh · bere · gözlük · ${short(hair)}`)),
  makeCombo('portre', { hair: 'hair_afro', hat: 'hat_pom_red' }, 'afro · bere'),
  makeCombo('portre', { hair: 'hair_bob', hat: 'hat_cap_red' }, 'bob · kep'),
  makeCombo('kucak-tavsan', { hair: 'hair_wavy_long', hat: 'hat_wizard_purple', clothes: 'clothes_hoodie' }, 'kucak v2 · büyücü'),
  makeCombo('avuc-civciv', { hair: 'hair_bun', hat: 'hat_crown', clothes: 'clothes_tshirt' }, 'avuç v2 · taç'),
  makeCombo('kucak-kedi', { hair: 'hair_side_part', clothes: 'clothes_blazer' }, 'kedi kucak · ceket'),
  makeCombo('kucak-kopek', { hair: 'hair_ponytail', clothes: 'clothes_tracksuit' }, 'köpek kucak · eşofman'),
  makeCombo('temas-kedi', { hair: 'hair_short', clothes: 'clothes_overalls' }, 'kedi temas · tulum'),
  makeCombo('yan-normal', { hair: 'hair_short', clothes: 'clothes_overalls', held: 'held_football' }, 'Elimde top · tulum'),
]

export const GROUPS: Group[] = [
  { id: 'G0', name: 'Bildirilen ve örnek kombinler (eski/yeni)', axes: 'elle seçilmiş', combos: REPORTED },
  { id: 'G1', name: 'Saç × şapka (portre, bütün renkli şapkalar)', axes: `${HAIRS.length} saç × ${HATS.length + 1} şapka`,
    combos: () => HAIRS.flatMap((hair) => ['', ...HATS].map((hat) => makeCombo('portre', { hair, hat }, `${short(hair)} · ${short(hat)}`))) },
  { id: 'G1s', name: 'Saç × şapka biçimi × sahne başı (kucak, v2)', axes: `${HAIRS.length} saç × ${HAT_SHAPES.length} şapka × ${HEAD_SCENES.length} sahne`,
    combos: () => HEAD_SCENES.flatMap((h) => HAIRS.flatMap((hair) => HAT_SHAPES.map((hat) => makeCombo(h.scene, { hair, hat, clothes: h.clothes }, `${h.name} · ${short(hair)} · ${short(hat)}`)))) },
  { id: 'G2', name: 'Saç × gözlük × şapka (biçimler)', axes: `${HAIRS.length} saç × ${GLASS_SHAPES.length} gözlük × ${HAT_SHAPES.length} şapka`,
    combos: () => HAIRS.flatMap((hair) => GLASS_SHAPES.flatMap((glasses) => HAT_SHAPES.map((hat) => makeCombo('portre', { hair, glasses, hat }, `${short(hair)} · ${short(glasses)} · ${short(hat)}`)))) },
  { id: 'G3', name: 'Saç × kıyafet × poz/sahne (hayvan sınıfı)', axes: `${HAIRS.length} saç × ${CLOTHES.length} kıyafet × ${CLASS_SCENES.length} sahne`,
    combos: () => CLASS_SCENES.flatMap((s) => CLOTHES.flatMap((clothes) => HAIRS.map((hair) => makeCombo(s.id, { hair, clothes }, `${s.name} · ${short(clothes)} · ${short(hair)}`)))) },
  { id: 'G4', name: 'Elimde × kıyafet × poz/sahne', axes: `${HELDS.length} eşya × ${CLOTHES.length} kıyafet × ${CLASS_SCENES.length} sahne`,
    combos: () => CLASS_SCENES.flatMap((s) => HELDS.flatMap((held) => CLOTHES.map((clothes) => makeCombo(s.id, { held, clothes }, `${s.name} · ${short(held)} · ${short(clothes)}`)))) },
  { id: 'G4s', name: 'Elimde × saç × poz/sahne (kol ile saç/hayvan katmanı)', axes: `${HELDS.length} eşya × ${HAIRS.length} saç × ${CLASS_SCENES.length} sahne`,
    combos: () => CLASS_SCENES.flatMap((s) => HELDS.flatMap((held) => HAIRS.map((hair) => makeCombo(s.id, { held, hair }, `${s.name} · ${short(held)} · ${short(hair)}`)))) },
  { id: 'G4a', name: 'Elimde × bütün hayvanlar × geçerli poz', axes: `${HELDS.length} eşya × ${SPECIES.length} türün ${HELD_SCENES.length} hayvan–poz çifti`,
    combos: () => HELD_SCENES.flatMap((s) => HELDS.map((held) => makeCombo(s.id, { held }, `${s.name} · ${short(held)}`))) },
  { id: 'G5', name: 'Yüz şekli × kulak × saç × şapka biçimi', axes: `${FSHAPES.length} yüz × ${EARS.length} kulak × ${HAIRS.length} saç × ${HAT_SHAPES.length} şapka`,
    combos: () => FSHAPES.flatMap((fshape) => EARS.flatMap((ears) => HAIRS.flatMap((hair) => HAT_SHAPES.map((hat) => makeCombo('portre', { fshape, ears, hair, hat }, `${short(fshape)} · ${short(ears)} · ${short(hair)} · ${short(hat)}`))))) },
  { id: 'G6', name: 'İfade × ağız × göz biçimi', axes: `${FACES.length} ifade × ${MOUTHS.length} ağız × ${ESHAPES.length} göz`,
    combos: () => FACES.flatMap((face) => MOUTHS.flatMap((mouth) => ESHAPES.map((eshape) => makeCombo('portre', { face, mouth, eshape }, `${short(face)} · ${short(mouth)} · ${short(eshape)}`)))) },
  { id: 'G8', count: HAIRS.length * HAT_SHAPES.length * CLOTHES.length * CLASS_SCENES.length, name: 'Saç × şapka biçimi × kıyafet × sahne/hayvan sınıfı', axes: `${HAIRS.length} saç × ${HAT_SHAPES.length} şapka × ${CLOTHES.length} kıyafet × ${CLASS_SCENES.length} sahne`,
    combos: () => CLASS_SCENES.flatMap((s) => CLOTHES.flatMap((clothes) => HAIRS.flatMap((hair) => HAT_SHAPES.map((hat) => makeCombo(s.id, { hair, hat, clothes }, `${s.name} · ${short(clothes)} · ${short(hair)} · ${short(hat)}`))))) },
]

// ---- Bulgu sınıfları --------------------------------------------------------------------------
/** Otomatik kontrolün işaretleyebildiği sınıflar (Denetim dökümü bu sırayla gösterir). */
export const KINDS: Record<string, string> = {
  'sac-kesik': 'şapka altında/yanında saç düz yatay-dikey kesik, basamak, düz alt kenarlı blok',
  'ten-yama': 'saçın olması gereken yerde ten: alın yaması veya açık alın şeridi',
  'kel-kafa': 'başlığın üst sınırındaki açıklıklardan görünen ten',
  'ince-cizgi': 'figürden dışarı taşan ince (1-2 px) yarı saydam yatay çizgi',
  'sac-dikis': 'saçın içinde iki çizim arasında uzun yatay dikiş',
  'sac-blok': 'saçın iki yanında düz alt kenarlı blok',
  'tepe': 'saç şapkanın üstünden çıkıyor',
  'sac-kanat': 'siperliğin çevresinden ayrı sivri saç parçaları taşıyor',
  'cerceve-kesik': 'parça sahne kutusunun üst/yan kenarında kesiliyor',
  'govde-kesik': 'kıyafet/gövde panelin içinde düz çizgiyle bitiyor',
  'ciplak-kol': 'uzun kollu giyside çıplak önkol/kısa kol',
  'kopuk-manset': 'omza bağlı olmayan kol/manşet: görünen düz kesik kenarlı kol parçası',
  'cerceve-disi': 'kol/el/eşya panelin dışına taşıyor',
  'havada-esya': 'Elimde eşyası bir elde değil, havada/kenarda duruyor',
  'hayvan-katman': 'hayvan yüzü kapatıyor, temas kolu saçın içinden çıkıyor veya hayvan önkolu kapatıyor',
  'gizli': 'Elimde eşyası hiç görünmüyor',
  'maske-goz': 'göz rengi maskesi göz kapağına/beyaza taşıyor',
  'maske-tasma': 'maske katmanın dışına taşıyor',
  'hata': 'çizim hatası',
}

// ---- Sahne yerleşimi (gerçek <Avatar> DOM'undan) ---------------------------------------------------
const Z = 256
type Region = (x: number, y: number) => boolean
interface LayerGeometry {
  x: number; y: number; w: number; h: number
  affine?: { matrix: DOMMatrixReadOnly; w: number; h: number }
}
interface LayerBox extends LayerGeometry {
  kind: 'kid' | 'grip' | 'contact' | 'gesture' | 'rotor' | 'cord' | 'img'
  src: string
  subtractMask?: string
  clip: Uint8Array // Z×Z: bu katmanın görünebildiği pikseller (çerçeve kırpması)
  item: boolean; pet: boolean; pointHand?: boolean
}
interface Layout { layers: LayerBox[]; panel: Uint8Array; visible: Uint8Array; statics: Map<number, Uint8ClampedArray> }

const length = (value: string, basis: number) => value.endsWith('%') ? parseFloat(value) / 100 * basis : parseFloat(value) || 0
const corner = (v: string, w: number, h: number): [number, number] => {
  const [x = '0', y = x] = v.trim().split(/\s+/)
  return [length(x, w), length(y, h)]
}
function roundedBox(x0: number, y0: number, w: number, h: number, radii: string[]): Region {
  const [tl, tr, br, bl] = radii.map((value) => corner(value, w, h))
  const scale = Math.min(1, w / (tl[0] + tr[0]), w / (bl[0] + br[0]), h / (tl[1] + bl[1]), h / (tr[1] + br[1]))
  for (const radius of [tl, tr, br, bl]) { radius[0] *= scale; radius[1] *= scale }
  const ell = (u: number, v: number, cx: number, cy: number, rx: number, ry: number) => rx <= 0 || ry <= 0 || ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1
  return (x, y) => {
    const u = x + 0.5 - x0, v = y + 0.5 - y0
    if (u < 0 || v < 0 || u > w || v > h) return false
    if (u < tl[0] && v < tl[1]) return ell(u, v, tl[0], tl[1], tl[0], tl[1])
    if (u > w - tr[0] && v < tr[1]) return ell(u, v, w - tr[0], tr[1], tr[0], tr[1])
    if (u > w - br[0] && v > h - br[1]) return ell(u, v, w - br[0], h - br[1], br[0], br[1])
    if (u < bl[0] && v > h - bl[1]) return ell(u, v, bl[0], h - bl[1], bl[0], bl[1])
    return true
  }
}
function rounded(el: Element, ox: number, oy: number): Region {
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el)
  return roundedBox(r.left - ox, r.top - oy, r.width, r.height,
    [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius])
}

function insetClip(value: string, r: DOMRect, ox: number, oy: number): Region {
  const inset = /^inset\(([^)]+)\)$/.exec(value)?.[1]
  if (!inset) return () => true
  const sides = (value: string) => {
    const [a, b = a, c = a, d = b] = value.trim().split(/\s+/)
    return [a, b, c, d]
  }
  const [offsets, radii = '0px'] = inset.split(' round ')
  const [horizontal, vertical = horizontal] = radii.split('/')
  const [top, right, bottom, left] = sides(offsets).map((value, i) => length(value, i % 2 ? r.width : r.height))
  const ys = sides(vertical)
  // inset() yüzdeleri referans kutusuna göre çözülür. Köşeler çıkan
  // dikdörtgene sığmıyorsa roundedBox onları son boyuta göre küçültür.
  return roundedBox(r.left - ox + left, r.top - oy + top, r.width - left - right, r.height - top - bottom,
    sides(horizontal).map((value, i) => `${length(value, r.width)}px ${length(ys[i], r.height)}px`))
}

/** Tek atanın kesme alanı. Köşe yuvarlaması yalnız overflow kesiyorsa içeriği kırpar. */
function clipRegion(el: Element, ox: number, oy: number): Region {
  const cs = getComputedStyle(el)
  const r = el.getBoundingClientRect()
  if (el.hasAttribute('data-av-side-head-clip') && cs.clipPath.startsWith('url(')) {
    const path = new Path2D(SIDE_HEAD_CLIP)
    const g = document.createElement('canvas').getContext('2d')!
    return (x, y) => g.isPointInPath(path,
      (x + .5 + ox - r.left) / r.width, (y + .5 + oy - r.top) / r.height)
  }
  const inset = insetClip(cs.clipPath, r, ox, oy)
  const overflow = cs.overflowX === 'visible' && cs.overflowY === 'visible' ? undefined : rounded(el, ox, oy)
  const box: Region = overflow ? (x, y) => overflow(x, y) && inset(x, y) : inset
  const m = cs.maskImage || cs.webkitMaskImage || ''
  const e = /radial-gradient\((?:ellipse )?([\d.]+)% ([\d.]+)% at ([\d.]+)% ([\d.]+)%/.exec(m)
  const l = /linear-gradient\(rgb\(0, 0, 0\) ([\d.]+)%/.exec(m)
  if (!e && !l) return box
  const x0 = r.left - ox, y0 = r.top - oy
  return (x, y) => {
    if (!box(x, y)) return false
    const u = (x + 0.5 - x0) / r.width * 100, v = (y + 0.5 - y0) / r.height * 100
    if (l && v < +l[1]) return true
    return !!e && ((u - +e[3]) / +e[1]) ** 2 + ((v - +e[4]) / +e[2]) ** 2 <= 0.98
  }
}
const toMask = (f: Region) => { const m = new Uint8Array(Z * Z); for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) m[y * Z + x] = f(x, y) ? 1 : 0; return m }

const BASE_URL = `${import.meta.env?.BASE_URL ?? '/'}`
const imgCache = new Map<string, Promise<HTMLImageElement>>()
function image(url: string) {
  let p = imgCache.get(url)
  if (!p) {
    p = new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error(url)); im.src = url })
    imgCache.set(url, p)
  }
  return p
}

type PaintLevel = { element: Element; z: number }

function paintLevel(element: Element, cs: CSSStyleDeclaration): PaintLevel | undefined {
  const positioned = cs.position !== 'static' && cs.zIndex !== 'auto'
  if (positioned || cs.position === 'fixed' || cs.position === 'sticky'
    || cs.transform !== 'none' || cs.translate !== 'none' || cs.rotate !== 'none' || cs.scale !== 'none'
    || cs.filter !== 'none' || cs.clipPath !== 'none' || cs.maskImage !== 'none'
    || cs.isolation === 'isolate' || Number(cs.opacity) < 1) {
    return { element, z: positioned ? Number(cs.zIndex) : 0 }
  }
}

function comparePaintOrder(a: PaintLevel[], b: PaintLevel[]): number {
  // Bir bağlamın bütün içeriği, kardeş bağlamla kendi z-index'i ve DOM sırasıyla yarışır.
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i].element === b[i].element) continue
    return a[i].z - b[i].z
      || (a[i].element.compareDocumentPosition(b[i].element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)
  }
  return a.length - b.length
}

function layerGeometry(
  el: HTMLImageElement | SVGSVGElement, styles: CSSStyleDeclaration[], r: DOMRect, ox: number, oy: number,
): LayerGeometry {
  const [own] = styles
  const matrix = new DOMMatrix()
  for (const cs of styles) {
    if (cs.transform === 'none' && cs.rotate === 'none' && cs.scale === 'none') continue
    const local = new DOMMatrix()
    if (cs.rotate !== 'none') local.rotateSelf(parseFloat(cs.rotate))
    if (cs.scale !== 'none') {
      const [sx, sy = sx] = cs.scale.split(' ').map((value) => length(value, 1))
      local.scaleSelf(sx, sy)
    }
    if (cs.transform !== 'none') local.multiplySelf(new DOMMatrix(cs.transform))
    matrix.preMultiplySelf(local)
  }

  // DOMRect kutunun gerçek konumunu verir. Doğrusal bölümden her köşenin
  // ofsetini hesaplayınca pivotlar ve çeviriler için ayrıca CSS yerleşimi çözülmez.
  const { a, b, c, d } = matrix
  const fit = el instanceof HTMLImageElement && own.objectFit === 'contain'
    ? el.naturalWidth / el.naturalHeight : 0
  if (Math.abs(b) < 1e-8 && Math.abs(c) < 1e-8 && a > 0 && d > 0) {
    const w = fit ? Math.min(r.width, r.height * fit * a / d) : r.width
    const h = fit ? Math.min(r.height, r.width / fit * d / a) : r.height
    return { x: r.left - ox + (r.width - w) / 2, y: r.top - oy + (r.height - h) / 2, w, h }
  }

  const width = parseFloat(own.width), height = parseFloat(own.height)
  const w = fit ? Math.min(width, height * fit) : width
  const h = fit ? Math.min(height, width / fit) : height
  const left = (width - w) / 2, top = (height - h) / 2
  matrix.e = r.left - ox - Math.min(0, a * width) - Math.min(0, c * height) + a * left + c * top
  matrix.f = r.top - oy - Math.min(0, b * width) - Math.min(0, d * height) + b * left + d * top
  return {
    x: matrix.e + Math.min(0, a * w) + Math.min(0, c * h),
    y: matrix.f + Math.min(0, b * w) + Math.min(0, d * h),
    w: Math.abs(a * w) + Math.abs(c * h), h: Math.abs(b * w) + Math.abs(d * h),
    affine: { matrix, w, h },
  }
}

function svgSource(el: SVGSVGElement) {
  const svg = el.cloneNode(true) as SVGSVGElement
  // Yerleşim canvas'ta uygulanır. SVG kendi kimlikleri ve başvurularıyla
  // bağımsız bir görsel olarak çözüldüğünde gradyanlar ve kesmeler korunur.
  svg.removeAttribute('style')
  if (el.matches('.av-held-string')) {
    const path = el.querySelector('path')!
    const cs = getComputedStyle(path)
    const copy = svg.querySelector('path')!
    // İp CSS ile boyanır. Bağımsız SVG'ye yolu ve görünümünü birlikte aktar.
    for (const property of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'filter']) {
      copy.style.setProperty(property, cs.getPropertyValue(property))
    }
  }
  svg.setAttribute('width', String(svg.viewBox.baseVal.width))
  svg.setAttribute('height', String(svg.viewBox.baseVal.height))
  return 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
}

const layouts = new Map<string, Promise<Layout>>()
type SP = ReturnType<typeof sceneParts>
const spOf = (s: Scene, eq: Equipped) => sceneParts(s.animal, eq, 'denetim', null, s.pet)
function rotorBox(eq: Equipped, sp: SP) {
  if (eq.hat !== 'hat_propeller') return undefined
  const parts = sp.splitKid?.upper ?? sp.kid
  const hub = parts.find((p) => p.src === rotor)
  return hub ? hatBox(hub, parts[0]?.stage) : undefined
}
function layoutOf(s: Scene, eq: Equipped, sp: SP): Promise<Layout> {
  // Kip etiketi tek başına yeterli değil: normal yan görünüm ve forma aynı
  // etikette olsa da farklı kırpma, iç sahne kayması ve çocuk kutusu kullanır.
  const key = JSON.stringify([s.id, sp.p?.id, sp.pose, sp.mode, sp.kidBox, !!sportOf(eq),
    sp.sideHeadClip, sp.bond?.gesture, sp.bond?.gesture === 'point' ? sp.skin : undefined,
    !!sp.buddy, !!sp.cradle, !!sp.pilot, !!sp.contactSleeve,
    sp.encounter?.box, sp.contact && [sp.contact.x, sp.contact.y, sp.contact.size], sp.item, sp.held?.place,
    sp.held?.string, sp.heldCordOcclusion, rotorBox(eq, sp)])
  let p = layouts.get(key)
  if (!p) {
    p = measureLayout(s, eq, sp).catch((error) => { layouts.delete(key); throw error })
    layouts.set(key, p)
  }
  return p
}

/** Denetimin kullandığı katman geometrisini yerel tarayıcı testine de açar. */
export function comboLayout(combo: Combo) {
  const scene = SC.get(combo.scene)!
  return layoutOf(scene, combo.eq, spOf(scene, combo.eq))
}

async function measureLayout(s: Scene, eq: Equipped, sp: SP): Promise<Layout> {
  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:-${Z * 4}px;top:0;width:${Z}px;height:${Z}px;pointer-events:none;contain:layout`
  document.body.appendChild(host)
  const root = createRoot(host)
  root.render(createElement(Avatar, { animal: s.animal, equipped: eq, seed: 'denetim', size: Z, pet: s.pet, alive: false }))
  try {
    const need = [sp.pilot ? '.av-v2 img' : sp.cradle ? '.av-illustration img' : '.av-kid']
    if (!sp.pilot && !sp.cradle && sp.p) {
      need.push(sp.bond || sp.buddy ? '.av-bond' : sp.encounter ? '.av-encounter img'
        : sp.contact ? '.av-contact' : '.av-pet, .av-encounter img')
    }
    if (sp.bond && sp.bond.gesture !== 'lean' && sp.bond.gesture !== 'perch') need.push('svg.av-bond-gesture')
    if (rotorBox(eq, sp)) need.push('svg.av-rotor')
    if (sp.held) need.push('.av-held-front')
    const t0 = performance.now()
    for (;;) {
      const scene = host.querySelector('.av-scene')
      if (scene && getComputedStyle(scene).visibility === 'visible'
        && need.every((q) => scene.querySelector(q))
        && [...scene.querySelectorAll('img')].every((i) => i.complete && i.naturalWidth > 0)) break
      if (performance.now() - t0 > 8000) throw new Error('yerleşim ölçülemedi: ' + need.join(' '))
      await new Promise((ok) => setTimeout(ok, 25))
    }
    for (const animation of host.getAnimations({ subtree: true })) {
      animation.pause()
      animation.currentTime = 0
    }
    const av = host.querySelector('.avatar')!
    const ar = av.getBoundingClientRect(), ox = ar.left, oy = ar.top
    const bg = av.querySelector('.av-bg')
    const panel = toMask(bg ? rounded(bg, ox, oy) : () => true)
    const visible = new Uint8Array(Z * Z)
    const frame = av.querySelector('.av-frame')!
    const frameClip = clipRegion(frame, ox, oy)
    const masks = new Map<Element, Uint8Array>()
    const maskOf = (el: Element) => {
      const container = el.closest('.av-clip, .av-v2') ?? frame
      let mask = masks.get(container)
      if (!mask) {
        const inner = container === frame ? frameClip : clipRegion(container, ox, oy)
        mask = toMask((x, y) => frameClip(x, y) && inner(x, y))
        masks.set(container, mask)
        for (let i = 0; i < mask.length; i++) if (mask[i]) visible[i] = 1
      }
      return mask
    }
    const styles = new Map<Element, CSSStyleDeclaration>()
    const styleOf = (el: Element) => {
      let css = styles.get(el)
      if (!css) { css = getComputedStyle(el); styles.set(el, css) }
      return css
    }
    const boxes: { box: LayerBox; order: PaintLevel[] }[] = []
    let child = false
    for (const el of av.querySelectorAll<HTMLImageElement | SVGSVGElement>('img, svg.av-bond-gesture, svg.av-rotor, svg.av-held-string')) {
      const ancestors: Element[] = []
      for (let e: Element | null = el; e && e !== av; e = e.parentElement) ancestors.push(e)
      const computed = ancestors.map(styleOf)
      const [cs] = computed
      if (cs.visibility === 'hidden' || computed.some((css) => css.display === 'none' || css.opacity === '0')) continue
      const r = el.getBoundingClientRect()
      if (r.width < 1 || r.height < 1) continue
      const geometry = layerGeometry(el, computed, r, ox, oy)
      const order = ancestors.flatMap((node, i) => {
        const level = paintLevel(node, computed[i])
        return level ? [level] : i === 0 ? [{ element: node, z: 0 }] : []
      }).reverse()
      if (el instanceof SVGSVGElement) {
        const gesture = el.matches('.av-bond-gesture')
        const cord = el.matches('.av-held-string')
        const pointHand = gesture && sp.bond?.gesture === 'point'
        const subtractMask = cord && el.matches('.av-held-string-front')
          ? /url\("([^"]+)"\)/.exec(cs.maskImage)?.[1] : undefined
        boxes.push({ order, box: {
          kind: cord ? 'cord' : gesture ? 'gesture' : 'rotor', src: svgSource(el), ...geometry, clip: maskOf(el),
          item: gesture && !pointHand, pet: false, pointHand, subtractMask,
        } })
        continue
      }
      const kind: LayerBox['kind'] = el.classList.contains('av-kid') || el.closest('.av-v2, .av-illustration') ? 'kid'
        : el.classList.contains('av-held-front') ? 'grip' : el.classList.contains('av-contact') ? 'contact' : 'img'
      if (el.matches('.av-blink, .av-iris') || (kind === 'kid' && child)) continue
      if (kind === 'kid') child = true // Ayrılmış çocuk görsellerini sceneParts() zaten birleştirir.
      const item = sp.held?.fixed ? el.classList.contains('av-held-fixed') : el.classList.contains('av-held-object')
      boxes.push({ order, box: { kind, src: el.currentSrc || el.src, ...geometry, clip: maskOf(el), item,
        pet: el.matches('.av-pet, .av-bond') || !!el.closest('.av-encounter') } })
    }
    boxes.sort((a, b) => comparePaintOrder(a.order, b.order))
    const layers = boxes.map(({ box }) => box)
    const layout: Layout = { layers, panel, visible, statics: new Map() }
    await Promise.all(layers.map(async (b, i) => {
      if (b.kind === 'kid' || b.kind === 'grip' || b.kind === 'contact') return
      const [source, mask] = await Promise.all([image(b.src), b.subtractMask ? image(b.subtractMask) : undefined])
      layout.statics.set(i, place(b, source, mask))
    }))
    return layout
  } finally {
    root.unmount()
    host.remove()
  }
}

function drawLayer(g: CanvasRenderingContext2D, b: LayerBox, src: CanvasImageSource, dx = 0, dy = 0) {
  if (b.affine) {
    const { matrix, w, h } = b.affine
    g.save()
    g.setTransform(matrix)
    g.drawImage(src, w * dx, h * dy, w, h)
    g.restore()
  } else {
    g.drawImage(src, b.x + b.w * dx, b.y + b.h * dy, b.w, b.h)
  }
}

/** Bir görseli katman kutusuna yerleştirip çerçeveyle kırpılmış Z×Z RGBA döndürür. */
function place(b: LayerBox, src: CanvasImageSource, mask?: CanvasImageSource): Uint8ClampedArray {
  const c = document.createElement('canvas'); c.width = c.height = Z
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingQuality = 'high'
  drawLayer(g, b, src)
  if (mask) {
    g.globalCompositeOperation = 'destination-out'
    drawLayer(g, b, mask)
  }
  return clippedPixels(g, b.clip)
}

function clippedPixels(x: CanvasRenderingContext2D, clip: Uint8Array) {
  const d = x.getImageData(0, 0, Z, Z).data
  for (let k = 0; k < Z * Z; k++) if (!clip[k]) d[k * 4 + 3] = 0
  return d
}
const tileCache = new Map<string, Promise<HTMLImageElement>>()

function tile(parts: Part[], n: number, stage = parts[0]?.stage) {
  const staged = parts[0]?.stage === stage ? parts : [{ ...parts[0], stage }, ...parts.slice(1)]
  const key = n + '|' + JSON.stringify(staged)
  let pending = tileCache.get(key)
  if (!pending) {
    pending = compose(staged, n).then((src) => {
      const im = new Image()
      im.src = src
      return im.decode().then(() => im)
    }).catch((error) => { tileCache.delete(key); throw error })
    tileCache.set(key, pending)
    if (tileCache.size > 240) tileCache.delete(tileCache.keys().next().value!)
  }
  return pending
}

const placedTiles = new WeakMap<LayerBox, Map<string, Promise<Uint8ClampedArray>>>()
async function placeParts(b: LayerBox, parts: Part[]) {
  if (!parts.length) return new Uint8ClampedArray(Z * Z * 4)
  const n = Math.max(128, Math.ceil(b.w / 64) * 64)
  if (parts.length <= 3) {
    let cache = placedTiles.get(b)
    if (!cache) { cache = new Map(); placedTiles.set(b, cache) }
    const key = JSON.stringify(parts)
    let pending = cache.get(key)
    if (!pending) {
      pending = tile(parts, n).then((im) => place(b, im))
      cache.set(key, pending)
      if (cache.size > 24) cache.delete(cache.keys().next().value!)
    }
    return pending
  }
  // Aynı yüzde sabit kalan bitişik katmanları bir kez birleştir.
  const batches: Part[][] = []
  for (let i = 0; i < parts.length; i += 4) batches.push(parts.slice(i, i + 4))
  const tiles = await Promise.all(batches.map((batch) => tile(batch, n, parts[0].stage)))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')!
  for (const source of tiles) ctx.drawImage(source, 0, 0)
  return place(b, canvas)
}

// ---- Sahne çözümlemesi ----------------------------------------------------------------------------
const SKIN_ALT = 'skin_dark'
const HAIR_ALT = 'hcolor_turquoise'
const isHat = (p: Part) => p.src.startsWith('hat/')
const isHair = (p: Part) => p.src.startsWith('hair/')
const stageOf = (ps: Part[]) => ps[0]?.stage
const withStage = (ps: Part[], k?: number) => (k && ps.length && ps[0].stage !== k ? [{ ...ps[0], stage: k }, ...ps.slice(1)] : ps)
async function placeKid(b: LayerBox, sp: SP, spinning: boolean, stage?: number) {
  if (!sp.splitKid) return placeParts(b, withStage(rotorBase(sp.kid, spinning), stage))
  const { lower, iris, upper, opening, gaze } = sp.splitKid
  // Ürün bu katmanları ayrı görseller olarak aynı çocuk kutusuna koyar.
  // Göz açıklığı yerinde kalır, yalnız iris yüzdelik ofsetle kaydırılır.
  const dpr = typeof devicePixelRatio === 'number' ? Math.min(devicePixelRatio, 3) : 2
  const n = Math.min(512, Math.max(96, Math.ceil(1.6 * Z * dpr / 64) * 64))
  const drawTile = (parts: Part[]) => parts.length ? tile(withStage(parts, stage), n) : undefined
  const [base, eyes, front, mask] = await Promise.all([
    drawTile(lower), drawTile(iris), drawTile(rotorBase(upper, spinning)),
    iris.length && opening ? image(`${BASE_URL}av/${opening}`) : undefined,
  ])
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = Z
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  if (base) drawLayer(g, b, base)
  if (eyes) {
    const eyeCanvas = document.createElement('canvas')
    eyeCanvas.width = eyeCanvas.height = Z
    const eye = eyeCanvas.getContext('2d')!
    drawLayer(eye, b, eyes, gaze[0] / 100, gaze[1] / 100)
    if (mask) {
      eye.globalCompositeOperation = 'destination-in'
      drawLayer(eye, b, mask)
    }
    g.drawImage(eyeCanvas, 0, 0)
  }
  if (front) drawLayer(g, b, front)
  return clippedPixels(g, b.clip)
}

function gripOf(sp: SP): Part[] {
  if (sp.heldPose) return [sp.heldPose.front]
  if (!sp.grip) return []
  if (sp.contactSleeve && sp.contact) return [{ src: sp.contact.pet }]
  const back = sp.contact?.pet
  const { sleeve, hand } = sp.grip
  return [...(back ? [{ src: back }] : []), ...(sleeve ? [sleeve] : []), hand]
}

/** İki çizim arasında rengi değişen (o malzemeye ait) pikseller. */
function changed(a: Uint8ClampedArray, b: Uint8ClampedArray, thr = 28) {
  const m = new Uint8Array(Z * Z)
  for (let k = 0; k < Z * Z; k++) {
    const i = k * 4
    if (a[i + 3] < 90) continue
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > thr) m[k] = 1
  }
  return m
}
const alphaMask = (a: Uint8ClampedArray, t = 128) => { const m = new Uint8Array(Z * Z); for (let k = 0; k < Z * Z; k++) m[k] = a[k * 4 + 3] >= t ? 1 : 0; return m }
function dilate(m: Uint8Array, r: number) {
  let cur = m
  for (let s = 0; s < r; s++) {
    const nx = new Uint8Array(Z * Z)
    for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) {
      const k = y * Z + x
      nx[k] = cur[k] || (x > 0 && cur[k - 1]) || (x < Z - 1 && cur[k + 1]) || (y > 0 && cur[k - Z]) || (y < Z - 1 && cur[k + Z]) ? 1 : 0
    }
    cur = nx
  }
  return cur
}

interface Scan {
  sp: SP; layout: Layout; kidIdx: number
  rgba: Uint8ClampedArray; owner: Int8Array
  kid: Uint8ClampedArray; hair: Uint8Array; skin: Uint8Array; kidSkin: Uint8Array; hat: Uint8Array
  sleeve: Uint8Array; hand: Uint8Array; armHand: Uint8Array; animal: Uint8Array | null; gripPixels: Uint8ClampedArray | null
  altSkinParts: Part[]
}
const scans = new Map<string, Promise<Scan | null>>()
function scan(s: Scene, eq: Equipped, stage?: number, need = { hair: true, skin: true }): Promise<Scan | null> {
  const key = s.id + JSON.stringify(eq) + (stage ?? '') + (need.hair ? 'h' : '') + (need.skin ? 's' : '')
  let p = scans.get(key)
  if (!p) {
    p = doScan(s, eq, stage, need)
    scans.set(key, p)
    if (scans.size > 38) scans.delete(scans.keys().next().value!)
  }
  return p
}

/** Yerel tarayıcı testine denetimin gerçek birleşim ve anlam maskelerini verir. */
export function comboPixels(combo: Combo) {
  return scan(SC.get(combo.scene)!, combo.eq)
}

async function doScan(s: Scene, eq: Equipped, forceStage: number | undefined, need: { hair: boolean; skin: boolean }): Promise<Scan | null> {
  const sp = spOf(s, eq)
  if (!sp.kid.length) return null
  const layout = await layoutOf(s, eq, sp)
  const kidIdx = layout.layers.findIndex((l) => l.kind === 'kid')
  if (kidIdx < 0) return null
  const kb = layout.layers[kidIdx]
  const rotorPixels = layout.statics.get(layout.layers.findIndex((layer) => layer.kind === 'rotor'))
  const spinning = !!rotorPixels
  const k = forceStage ?? stageOf(sp.kid)
  const skinEq = { ...eq, skin: eq.skin === SKIN_ALT ? BASE.skin : SKIN_ALT }
  const hairEq = { ...eq, hcolor: eq.hcolor === HAIR_ALT ? BASE.hcolor : HAIR_ALT }
  const skinScene = need.skin ? spOf(s, skinEq) : undefined
  const altSkinParts = skinScene ? withStage(skinScene.kid, k) : []
  const grip = gripOf(sp)
  const gi = layout.layers.findIndex((l) => l.kind === 'grip' || l.kind === 'contact')
  const pointIdx = layout.layers.findIndex((l) => l.pointHand)
  const pointPixels = layout.statics.get(pointIdx)
  const pointAlt = pointPixels && skinScene ? layoutOf(s, skinEq, skinScene).then(
    (alt) => alt.statics.get(alt.layers.findIndex((layer) => layer.pointHand)),
  ) : undefined
  const encounterIdx = sp.contactBody ? layout.layers.findIndex((l) => l.pet) : -1
  const gripBox = sp.contactSleeve ? kb : layout.layers[gi]
  const sleevePart = sp.contactSleeve ?? sp.grip?.sleeve
  const handPart = sp.heldPose?.front ?? sp.grip?.hand
  const [kid, kidH, kidS, hatPx, gripPx, gripS, sleevePx, handPx, animalPx, pointS] = await Promise.all([
    placeKid(kb, sp, spinning, k),
    need.hair ? placeKid(kb, spOf(s, hairEq), spinning, k) : null,
    skinScene ? placeKid(kb, skinScene, spinning, k) : null,
    sp.kid.some(isHat) ? placeParts(kb, withStage(rotorBase(sp.kid.filter(isHat), spinning), k)) : null,
    grip.length && gi >= 0 ? placeParts(layout.layers[gi], grip) : null,
    grip.length && gi >= 0 && skinScene && !sp.contactSleeve ? placeParts(layout.layers[gi], gripOf(skinScene)) : null,
    sleevePart && gripBox ? placeParts(gripBox, [sleevePart]) : null,
    handPart && gripBox ? placeParts(gripBox, [handPart]) : null,
    sp.contact && gi >= 0 ? placeParts(layout.layers[gi], [{ src: sp.contact.pet }]) : layout.statics.get(encounterIdx),
    pointAlt,
  ])
  // Katmanları sırayla birleştir; her pikselin en üstteki (görünen) sahibi.
  const L = layout.layers.length
  const pxOf = (i: number) => i === kidIdx ? kid : i === gi ? gripPx : layout.statics.get(i) ?? null
  const rgba = new Uint8ClampedArray(Z * Z * 4)
  const owner = new Int8Array(Z * Z).fill(-1)
  for (let i = 0; i < L; i++) {
    const d = pxOf(i)
    if (!d) continue
    for (let q = 0; q < Z * Z; q++) {
      const o = q * 4, a = d[o + 3] / 255
      if (a <= 0) continue
      const ia = 1 - a
      rgba[o] = d[o] * a + rgba[o] * ia; rgba[o + 1] = d[o + 1] * a + rgba[o + 1] * ia; rgba[o + 2] = d[o + 2] * a + rgba[o + 2] * ia
      rgba[o + 3] = Math.min(255, d[o + 3] + rgba[o + 3] * ia)
      if (d[o + 3] >= 128) owner[q] = i
    }
  }
  const skin = new Uint8Array(Z * Z)
  const kidSkin = kidS ? changed(kid, kidS, 40) : new Uint8Array(Z * Z)
  const hand = handPx ? alphaMask(handPx) : new Uint8Array(Z * Z)
  const armHand = pointPixels ? hand.slice() : hand
  const hat = hatPx ? alphaMask(hatPx, 100) : new Uint8Array(Z * Z)
  if (rotorPixels) {
    for (let q = 0; q < Z * Z; q++) if (rotorPixels[q * 4 + 3] >= 100) hat[q] = 1
  }
  for (let q = 0; q < Z * Z; q++) if (kidSkin[q] && owner[q] === kidIdx) skin[q] = 1
  if (gripPx && gripS) { const m = changed(gripPx, gripS, 40); for (let q = 0; q < Z * Z; q++) if (m[q] && owner[q] === gi) skin[q] = 1 }
  if (pointPixels) {
    const pointSkin = pointS ? changed(pointPixels, pointS, 40) : undefined
    for (let q = 0; q < Z * Z; q++) {
      if (owner[q] !== kidIdx) hand[q] = 0
      if (owner[q] !== pointIdx) continue
      hand[q] = 1
      if (pointSkin?.[q]) skin[q] = 1
    }
  }
  return {
    sp, layout, kidIdx, rgba, owner, kid,
    hair: kidH ? changed(kid, kidH, 36) : new Uint8Array(Z * Z),
    skin, kidSkin,
    hat,
    sleeve: sleevePx ? alphaMask(sleevePx) : new Uint8Array(Z * Z),
    hand, armHand,
    animal: animalPx ? alphaMask(animalPx) : null,
    gripPixels: gripPx,
    altSkinParts,
  }
}

/** Düz kenar koşuları: içeride dolu (2 px derin), dışarıda boş (2 px) ve satır/sütun boyunca kesintisiz. */
function straightRuns(inside: (q: number) => boolean, outside: (q: number) => boolean, minRun: number, rows?: [number, number]) {
  let score = 0, best = 0, at = ''
  const [y0, y1] = rows ?? [0, Z]
  for (const d of [-Z, Z]) for (let y = Math.max(3, y0); y < Math.min(Z - 3, y1); y++) {
    let run = 0
    for (let x = 0; x <= Z; x++) {
      const q = y * Z + x
      const ok = x < Z && inside(q) && inside(q - d) && outside(q + d) && outside(q + 2 * d)
      if (ok) run++
      else { if (run >= minRun) { score += run; if (run > best) { best = run; at = `y${y}` } } run = 0 }
    }
  }
  for (const d of [-1, 1]) for (let x = 3; x < Z - 3; x++) {
    let run = 0
    for (let y = Math.max(0, y0); y <= Math.min(Z, y1); y++) {
      const q = y * Z + x
      const ok = y < Math.min(Z, y1) && inside(q) && inside(q - d) && outside(q + d) && outside(q + 2 * d)
      if (ok) run++
      else { if (run >= minRun) { score += run; if (run > best) { best = run; at = `x${x}` } } run = 0 }
    }
  }
  return { score, best, at }
}

/** Saçın dış siluetinde iki yana yayılan yatay alt kenar. Yüz-saç sınırı bu ölçüme girmez. */
function flatHairBottom(a: Scan) {
  let best = 0
  const alpha = (q: number) => a.kid[q * 4 + 3]
  for (let y = 3; y < Z * 0.72; y++) {
    let run = 0, left = 0, right = 0
    for (let x = 0; x <= Z; x++) {
      const q = y * Z + x
      const edge = x < Z && a.hair[q] && a.hair[q - Z] && a.owner[q] === a.kidIdx
        && alpha(q + 3 * Z) < 35 && a.layout.visible[q + 3 * Z]
      if (edge) run++
      else {
        if (run >= 5) { if (x - run / 2 < Z / 2) left += run; else right += run }
        run = 0
      }
    }
    if (left >= 5 && right >= 5) best = Math.max(best, left + right)
  }
  return best
}

/** Şapka eklenince saçın içinde beliren düz renk geçişi. Doğal tutam kenarlarını
 * ve siperliğin kendisini dışarıda bırakmak için aynı satırı tabanla karşılaştır. */
function hairSeam(a: Scan, baseline: Pick<Scan, 'kid' | 'hair'>, hat: Uint8Array) {
  const distance = (scan: Pick<Scan, 'kid'>, p: number, q: number) =>
    Math.abs(scan.kid[p * 4] - scan.kid[q * 4]) +
    Math.abs(scan.kid[p * 4 + 1] - scan.kid[q * 4 + 1]) +
    Math.abs(scan.kid[p * 4 + 2] - scan.kid[q * 4 + 2])
  let best = 0
  for (let y = 3; y < Z * 0.63; y++) {
    let run = 0
    for (let x = 0; x < Z; x++) {
      const p = y * Z + x, above = p - Z, below = p + Z
      const edge = a.owner[p] === a.kidIdx && a.hair[above] && a.hair[below]
        && !hat[above] && !hat[below] && baseline.hair[above] && baseline.hair[below]
        && distance(a, above, below) >= 28
        && distance(a, above, below) - distance(baseline, above, below) >= 22
      run = edge ? run + 1 : 0
      best = Math.max(best, run)
    }
  }
  return best
}

/** Saç dikişinde şapkanın hacme uyguladığı dikey dönüşümü tabana da uygula. */
async function seamBaseline(a: Scan, baseline: Scan, scene: Scene, eq: Equipped): Promise<Pick<Scan, 'kid' | 'hair'>> {
  const posedHair = new Map(a.sp.kid.filter(isHair).map((part) => [part.src, part]))
  const needsAlignment = baseline.sp.kid.some((part) => {
    const posed = posedHair.get(part.src)
    return posed && posed.scaleY !== part.scaleY
  })
  if (!needsAlignment) return baseline

  const align = (parts: Part[]) => parts.map((part) => {
    const posed = posedHair.get(part.src)
    return posed ? { ...part, dy: posed.dy, scaleY: posed.scaleY } : part
  })
  const stage = stageOf(a.sp.kid)
  const box = a.layout.layers[a.kidIdx]
  const hcolor = eq.hcolor === HAIR_ALT ? BASE.hcolor : HAIR_ALT
  const [kid, recolored] = await Promise.all([
    placeParts(box, withStage(align(baseline.sp.kid), stage)),
    placeParts(box, withStage(align(spOf(scene, { ...eq, hcolor }).kid), stage)),
  ])
  return { kid, hair: changed(kid, recolored, 36) }
}

/** Birbiriyle birleşmeyen büyük saç uçları. Yuvarlak iki topuz tek başına alarm üretmez. */
function hairTipCount(mask: Uint8Array) {
  const seen = new Uint8Array(mask.length)
  let count = 0
  for (let q = 0; q < mask.length; q++) if (mask[q] && !seen[q]) {
    const stack = [q]; seen[q] = 1
    let area = 0
    while (stack.length) {
      const p = stack.pop()!, x = p % Z
      area++
      for (const j of [x > 0 ? p - 1 : -1, x < Z - 1 ? p + 1 : -1, p >= Z ? p - Z : -1, p < mask.length - Z ? p + Z : -1]) {
        if (j >= 0 && mask[j] && !seen[j]) { seen[j] = 1; stack.push(j) }
      }
    }
    if (area >= 8) count++
  }
  return count
}

/** Ten bileşenleri: en büyük üst bileşen yüz(+boyun); onun altında kalan ten "gövde teni" (kol, el). */
function bodySkin(skin: Uint8Array) {
  const lab = new Int32Array(Z * Z).fill(-1)
  const comps: { n: number; top: number; bot: number; cy: number }[] = []
  for (let q = 0; q < Z * Z; q++) if (skin[q] && lab[q] < 0) {
    const id = comps.length, st = [q]; lab[q] = id
    let n = 0, top = Z, bot = 0, sy = 0
    while (st.length) {
      const m = st.pop()!, x = m % Z, y = (m / Z) | 0
      n++; sy += y; if (y < top) top = y; if (y > bot) bot = y
      for (const j of [x > 0 ? m - 1 : -1, x < Z - 1 ? m + 1 : -1, y > 0 ? m - Z : -1, y < Z - 1 ? m + Z : -1]) if (j >= 0 && skin[j] && lab[j] < 0) { lab[j] = id; st.push(j) }
    }
    comps.push({ n, top, bot, cy: sy / n })
  }
  if (!comps.length) return { face: 0, body: 0, jaw: 0, faceTop: 0 }
  // Yüz: üst yarıda başlayan en büyük bileşen.
  const face = comps.filter((c) => c.top < Z * 0.6).sort((a, b) => b.n - a.n)[0] ?? comps.sort((a, b) => b.n - a.n)[0]
  const cut = face.bot - (face.bot - face.top) * 0.1
  let body = 0
  for (const c of comps) if (c !== face && c.cy > cut && c.n >= 6) body += c.n
  return { face: face.n, body, jaw: face.bot, faceTop: face.top }
}

// Kucak/v2'de hayvan ayrı DOM katmanı değildir. Aynı kompoziti hayvan
// parçası olmadan çizerek hayvanın örttüğü teni ölç.
async function embeddedAnimalOverlap(a: Scan) {
  const { sp } = a
  const petPart = (p: Part) => sp.pilot
    ? p.src === sp.pilot.garment.pet || p.src === sp.pilot.garment.detail
    : p.src === sp.cradle?.src && p.clip === sp.cradle.contact
  if (!sp.kid.some(petPart)) return { face: 0, arm: 0 }
  const bare = withStage(sp.kid.filter((p) => !petPart(p)), stageOf(sp.kid))
  const alt = withStage(a.altSkinParts.filter((p) => !petPart(p)), stageOf(sp.kid))
  const box = a.layout.layers[a.kidIdx]
  const [basePixels, altPixels] = await Promise.all([placeParts(box, bare), placeParts(box, alt)])
  const skin = changed(basePixels, altPixels, 40)
  const anatomy = bodySkin(skin)
  const lowerFace = anatomy.jaw - (anatomy.jaw - anatomy.faceTop) * 0.25
  let face = 0, arm = 0
  for (let q = 0; q < skin.length; q++) {
    if (!skin[q] || a.kidSkin[q]) continue
    const y = Math.floor(q / Z)
    if (y < lowerFace) face++
    if (y > anatomy.jaw) arm++
  }
  return { face, arm }
}

const standingSleeves = new Map<string, Promise<{ coverage: number; color: number[] }>>()

/** Ayaktaki çizimde gövdenin iki yanındaki son 8 sıradan kol uzunluğu ve kumaş rengi. */
function standingSleeve(garment: Part) {
  const key = JSON.stringify(garment)
  let sample = standingSleeves.get(key)
  if (!sample) {
    sample = tile([garment], Z).then((source) => {
      const canvas = document.createElement('canvas')
      canvas.width = 156; canvas.height = 8
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(source, -50, -245)
      const { data } = ctx.getImageData(0, 0, 156, 8)
      const color = [0, 0, 0]
      let n = 0
      for (let y = 0; y < 8; y++) for (let x = 0; x < 156; x++) {
        if (x >= 32 && x < 124) continue
        const q = (y * 156 + x) * 4
        if (data[q + 3] < 200) continue
        n++
        for (let channel = 0; channel < 3; channel++) color[channel] += data[q + channel]
      }
      return { coverage: n / (64 * 8), color: color.map((v) => n ? v / n : 0) }
    })
    standingSleeves.set(key, sample)
  }
  return sample
}
// Avatar.tsx ile aynı: siperlikli şapkada hacimli saç bilerek şapkanın etrafından görünür.
const VOLUME = new Set(['hair_afro', 'hair_bun', 'hair_spiky', 'hair_space_buns', 'hair_curly'])
const HAT_FITS = new Map(ITEMS.filter(({ slot }) => slot === 'hat').map(({ id, raw }) => [id, raw.fit?.kind]))
const HAIR_FITS = new Map(ITEMS.filter(({ slot }) => slot === 'hair').map(({ id, raw }) => [id, raw.fit]))

export interface Finding { kind: string; value: number; note: string }
export interface Result { key: string; group: string; label: string; scene: string; mode: string; eq: Equipped; findings: Finding[]; m?: Record<string, number> }

const hex = (h: string) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]

/** Eşikler (256 px sahne tuvalinde). Göz denetimi etiketleriyle ayarlandı: gelistirme/v3_denetim/kanit_A.mjs. */
export const T = {
  hairCut: 12, hairCutNew: 8, tenYama: 28, line: 4, top: 1500, frameCut: 6,
}

/** Görünen katmanı ve onun altında kalan anatomiyi ayrı sayar. */
export function contactOverlap(
  { owner, kidIdx, kidSkin, hair, sleeve, armHand }: Pick<Scan, 'owner' | 'kidIdx' | 'kidSkin' | 'hair' | 'sleeve' | 'armHand'>,
  { armIdx, animalIdx, pointIdx, pointPixels, animalInContact, faceBottom }: {
    armIdx: number; animalIdx: number; pointIdx: number; pointPixels?: Uint8ClampedArray
    animalInContact: Uint8Array | null; faceBottom: number
  },
) {
  let overHair = 0, overFace = 0, overArm = 0
  if (animalIdx < 0) return { overHair, overFace, overArm }
  for (let q = 0; q < owner.length; q++) {
    const top = owner[q]
    const arm = armIdx >= 0 && (sleeve[q] || armHand[q]) && (armIdx !== kidIdx || !hair[q])
    const point = pointIdx > kidIdx && (pointPixels?.[q * 4 + 3] ?? 0) >= 128
    // Çocuk kompozitinin içindeki saç ve kolun sırası, tek sahipten çıkarılamaz.
    if (hair[q] && ((arm && armIdx > kidIdx && top === armIdx) || (point && top === pointIdx))) overHair++
    if (animalIdx <= kidIdx || top !== animalIdx) continue
    // Eski temas görselinde hayvanla kol aynı katmanda, fakat kol önde.
    if (animalInContact && (!animalInContact[q] || (arm && armIdx === animalIdx))) continue
    const y = Math.floor(q / Z)
    if (kidSkin[q] && y < faceBottom && !(arm && armIdx === kidIdx)) overFace++
    if ((arm && armIdx < animalIdx) || (point && pointIdx < animalIdx)) overArm++
  }
  return { overHair, overFace, overArm }
}

async function checkBody(a: Scan, scene: Scene, eq: Equipped, f: Finding[], m: Record<string, number>) {
  const { sp, owner, kidIdx, kid, kidSkin, skin, hair, hat, sleeve, hand, animal, layout } = a
  const { panel, layers } = layout
  const gi = layers.findIndex((l) => l.kind === 'grip' || l.kind === 'contact')
  const point = layers.findIndex((l) => l.pointHand)
  const armIdx = sp.contactSleeve ? kidIdx : gi
  const pet = layers.findIndex((l) => l.pet)
  const animalIdx = (sp.bond || sp.contactBody) && pet >= 0 ? pet : sp.contact ? gi : -1

  // Görünen giysi siluetinde, panelin içindeki düz uç. Panelin kırptığı kenarları dışarıda tut.
  if (sp.cradle && !sp.pilot) {
    const inside = (q: number) => owner[q] === kidIdx && kid[q * 4 + 3] > 180 && !skin[q] && !hair[q] && !hat[q]
    const outside = (q: number) => panel[q] === 1 && a.rgba[q * 4 + 3] < 42
    const cut = straightRuns(inside, outside, 7, [Math.round(Z * 0.73), Z - 4])
    m.bodyCut = cut.best
    if (cut.best >= 9) f.push({ kind: 'govde-kesik', value: cut.best, note: `gövde panel içinde ${cut.at} boyunca düz bitiyor` })
  }

  const separateArm = gi >= 0 || !!sp.contactBody
  const bodyPose = separateArm || sp.cradle || sp.pilot
  const anatomy = (bodyPose || animalIdx >= 0) ? bodySkin(kidSkin) : null
  if (bodyPose && sp.garment && sp.p && !sp.held && anatomy?.face) {
    const standing = await standingSleeve(sp.garment)
    m.standingSleeve = standing.coverage
    let visibleHand = 0, visibleSleeve = 0, difference = 0
    if (armIdx >= 0) for (let q = 0; q < Z * Z; q++) {
      const onPoint = point >= 0 && owner[q] === point
      if (!onPoint && (owner[q] !== armIdx || (sp.contactSleeve && hair[q]))) continue
      const visibleSkin = (onPoint || !sp.contactBody ? hand[q] : sleeve[q]) && skin[q]
      if (!onPoint && sleeve[q] && !visibleSkin) visibleSleeve++
      if (!visibleSkin) continue
      visibleHand++
      const channel = q * 4
      difference += Math.hypot(a.rgba[channel] - standing.color[0], a.rgba[channel + 1] - standing.color[1], a.rgba[channel + 2] - standing.color[2])
    }
    let faceArea = anatomy.face
    if (!separateArm && eq.glasses) {
      // Gözlük yüzün ten maskesini bölebilir. Bu, normal büyüklükteki elleri
      // çıplak önkol gibi gösteren küçük bir payda üretir.
      const uncovered = await scan(scene, { ...eq, glasses: undefined })
      if (uncovered) faceArea = Math.max(faceArea, bodySkin(uncovered.kidSkin).face)
    }
    const posedRatio = !separateArm ? anatomy.body / faceArea : visibleHand / Math.max(1, visibleHand + visibleSleeve)
    const colorGap = visibleHand ? difference / visibleHand : 0
    m.bareArm = Math.round(posedRatio * 1000) / 1000
    m.armColorGap = Math.round(colorGap)
    const armExposed = !separateArm ? posedRatio > 0.43 : visibleHand >= 45 && posedRatio > 0.45 && colorGap > 18
    if (standing.coverage > 0.62 && armExposed) {
      f.push({ kind: 'ciplak-kol', value: Math.round(posedRatio * 100), note: `ayaktaki kol ucunun %${Math.round(standing.coverage * 100)}'ü kumaş; pozda geniş ten bölgesi (renk farkı ${Math.round(colorGap)})` })
    }
  }

  let outsideArm = 0, outsideDepth = 0
  if (gi >= 0 || sp.contactBody || animalIdx >= 0) {
    if (gi >= 0 && !sp.contactBody) {
      const solid = (q: number) => owner[q] === gi && sleeve[q] === 1 && !hand[q] && !animal?.[q]
      const gap = (q: number) => !sleeve[q] && !hand[q] && !animal?.[q] && layers[gi].clip[q] === 1
      const cuff = straightRuns(solid, gap, 4, [Math.round(Z * 0.54), Math.round(Z * (sp.contact ? 0.91 : 0.84))])
      m.cuff = cuff.score
      if ((animal && cuff.score >= 16) || (cuff.best >= 7 && cuff.score >= 14)) f.push({ kind: 'kopuk-manset', value: cuff.best, note: `kol parçası ${cuff.at} boyunca düz uçla bitiyor` })
    }

    for (let q = Math.round(Z * 0.54) * Z; q < Z * Z; q++) {
      const y = (q / Z) | 0
      if (armIdx >= 0 && owner[q] === armIdx && sleeve[q] && !hand[q] && !(sp.contactSleeve && hair[q]) && y > Z * 0.89 && !panel[q]) {
        outsideArm++
        let boundary = q
        while (boundary >= 0 && !panel[boundary]) boundary -= Z
        if (boundary >= 0) outsideDepth = Math.max(outsideDepth, (q - boundary) / Z)
      }
    }
    if (outsideArm >= 22) f.push({ kind: 'cerceve-disi', value: outsideArm, note: `${outsideArm} px manşet panelin alt kenarının dışında` })
    const overlap = contactOverlap(a, {
      armIdx, animalIdx, pointIdx: point, pointPixels: layout.statics.get(point),
      animalInContact: sp.contact && animalIdx === gi ? animal : null, faceBottom: (anatomy?.jaw ?? 0) - 7,
    })
    const { overHair, overFace, overArm } = overlap
    if (overHair >= 45 || overFace >= 55 || overArm >= 180) {
      f.push({ kind: 'hayvan-katman', value: Math.max(overHair, overFace, overArm),
        note: `temas kolu/el saçın ${overHair}, hayvan yüzün ${overFace} ve kol/el bölgesinin ${overArm} pikselini kapatıyor` })
    }
    Object.assign(m, { outsideArm, outsideDepth }, overlap)
  }

  if (sp.cradle || sp.pilot) {
    const overlap = await embeddedAnimalOverlap(a)
    Object.assign(m, { embeddedOverFace: overlap.face, embeddedOverArm: overlap.arm })
    if (!f.some(({ kind }) => kind === 'hayvan-katman') && (overlap.face >= 55 || overlap.arm >= 180)) {
      f.push({ kind: 'hayvan-katman', value: Math.max(overlap.face, overlap.arm),
        note: `hayvan kapatıyor: yüz ${overlap.face} px, kol/el ${overlap.arm} px` })
    }
  }

  const item = layers.findIndex((l) => l.item)
  if (item < 0) return
  const itemPixels = layout.statics.get(item)
  if (!itemPixels) return
  const itemMask = alphaMask(itemPixels, 90)
  const handArea = dilate(hand, 4)
  const gestureItem = layers[item].kind === 'gesture'
  let visible = 0, touching = 0
  for (let q = 0; q < Z * Z; q++) {
    if (owner[q] === item) visible++
    if (itemMask[q] && handArea[q] && (!gestureItem || owner[q] === item)) touching++
  }
  m.handNear = touching
  if (visible >= 12 && touching < 9) {
    f.push({ kind: 'havada-esya', value: visible, note: `eşya el maskesine değmiyor (${touching} komşu piksel)` })
  }
}

export async function check(c: Combo, group: string): Promise<Result> {
  const s = SC.get(c.scene)!
  const f: Finding[] = []
  const m: Record<string, number> = {}
  const a = await scan(s, c.eq)
  if (!a) throw new Error(`çocuk katmanı ölçülemedi: ${c.scene}`)
  const sp = a.sp
  if (a) {
    const { owner, kidIdx, rgba, hair, skin, hat, layout } = a
    const vis = layout.visible
    const kidA = (q: number) => a.kid[q * 4 + 3]
    const hasHat = sp.kid.some(isHat)
    const hatD = hasHat ? dilate(hat, 2) : hat
    // Taban: aynı birleşim şapkasız (aynı sahne ölçeği).
    const bEq: Equipped = { ...c.eq }
    delete bEq.hat
    const b = hasHat ? await scan(s, bEq, stageOf(sp.kid) ?? 1) : null

    // 1) Saç düz kesik / basamak / düz alt kenarlı blok.
    const hairVis = (q: number) => hair[q] === 1 && owner[q] === kidIdx
    const outHair = (q: number) => q >= 0 && q < Z * Z && !hair[q] && !hatD[q] && vis[q] === 1 && (skin[q] === 1 || rgba[q * 4 + 3] < 40)
    const hairRows: [number, number] = [0, Math.round(Z * 0.875)]
    const hc = b ? straightRuns(hairVis, outHair, 5, hairRows) : null
    const hcBase = b ? straightRuns((q) => b.hair[q] === 1 && b.owner[q] === b.kidIdx,
      (q) => q >= 0 && q < Z * Z && !b.hair[q] && !hatD[q] && vis[q] === 1 && (b.skin[q] === 1 || b.rgba[q * 4 + 3] < 40), 5, hairRows).score : 0
    const newEdge = b ? straightRuns(hairVis, (q) => outHair(q) && b.hair[q] === 1, 5, hairRows) : null
    const flat = flatHairBottom(a)
    m.hairCut = hc?.score ?? 0; m.hairCutBase = hcBase; m.hairFlat = flat; m.hairCutBest = hc?.best ?? 0; m.hairNewEdge = newEdge?.best ?? 0
    if (flat >= 12) f.push({ kind: 'sac-blok', value: flat, note: `saçın iki yanında aynı sırada ${flat} px düz alt kenar` })
    if (hc && ((hc.score >= T.hairCut && hc.score - hcBase >= T.hairCutNew) || (newEdge?.best ?? 0) >= 9)) {
      f.push({ kind: 'sac-kesik', value: Math.max(hc.score - hcBase, newEdge?.best ?? 0), note: `saç ${hc.at} boyunca düz kesik (en uzun ${hc.best} px; şapkasız ${hcBase})` })
    }
    if (b) {
      const seam = hairSeam(a, await seamBaseline(a, b, s, bEq), hat)
      m.hairSeam = seam
      if (seam >= 7) f.push({ kind: 'sac-dikis', value: seam, note: `saçın içinde şapkasızken bulunmayan ${seam} px yatay renk geçişi` })
    }

    // 2) Şapkasızken saç ile kaplı olan ten. Başlığın üst konturu boyunca kalan
    // açıklıkları, siperliğin altındaki alın yamasından ayrı say.
    if (b) {
      const top = new Int32Array(Z).fill(Z)
      let left = Z, right = 0, topY = Z
      for (let q = 0; q < hat.length; q++) if (hat[q]) {
        const x = q % Z, y = (q / Z) | 0
        if (y < top[x]) top[x] = y
        left = Math.min(left, x); right = Math.max(right, x); topY = Math.min(topY, y)
      }
      const prominence = Math.max(4, Math.round((right - left) * 0.055))
      let points = 0
      let low = top[left], high = low
      let falling = false
      for (let x = left + 1; x <= right; x++) {
        const y = top[x]
        if (y === Z) continue
        if (falling) {
          high = Math.max(high, y)
          if (high - y >= prominence) { falling = false; low = y }
        } else {
          low = Math.min(low, y)
          if (y - low >= prominence) { points++; falling = true; high = y }
        }
      }
      let patch = 0, scalp = 0
      for (let q = 0; q < skin.length; q++) {
        if (!skin[q] || b.skin[q] || !b.hair[q] || hat[q]) continue
        const x = q % Z, y = (q / Z) | 0
        if (x > left + 3 && x < right - 3 && y >= topY && y < top[x]) scalp++
        else if (!hatD[q]) patch++
      }
      m.tenYama = patch
      m.scalp = scalp
      m.hatPoints = points
      if (scalp >= 11 || (points >= 4 && patch >= T.tenYama)) {
        f.push({ kind: 'kel-kafa', value: scalp || patch, note: `başlık çevresinde şapkasızken saçın kapladığı ${scalp || patch} pikselde kafa görünüyor` })
      } else if (patch >= T.tenYama) {
        f.push({ kind: 'ten-yama', value: patch, note: `şapkasızken saç olan ${patch} alın/şakak pikselinde ten görünüyor` })
      }
    }

    // 3) İnce yarı saydam yatay çizgi (figürün dışına taşan).
    // Sahiplik eşiği 128 olduğu için düşük alfayı owner üzerinden süzmek çizgiyi gizler.
    const thin = (q: number) => q >= 2 * Z && q < Z * Z - 2 * Z && (owner[q] < 0 || owner[q] === kidIdx) && kidA(q) > 2 && kidA(q) < 215 && kidA(q - 2 * Z) < 8 && kidA(q + 2 * Z) < 8 && vis[q] === 1
    const lineScore = (thinF: (q: number) => boolean) => {
      let sc = 0
      for (let y = 2; y < Z - 2; y++) { let run = 0; for (let x = 0; x <= Z; x++) { if (x < Z && thinF(y * Z + x)) run++; else { if (run >= 4) sc += run; run = 0 } } }
      return sc
    }
    const ln = b ? lineScore(thin) : 0
    const lnBase = b ? lineScore((q) => q >= 2 * Z && q < Z * Z - 2 * Z && (b.owner[q] < 0 || b.owner[q] === b.kidIdx) && b.kid[q * 4 + 3] > 2 && b.kid[q * 4 + 3] < 215 && b.kid[(q - 2 * Z) * 4 + 3] < 8 && b.kid[(q + 2 * Z) * 4 + 3] < 8 && vis[q] === 1) : 0
    m.line = ln - lnBase
    if (hasHat && ln - lnBase >= T.line) f.push({ kind: 'ince-cizgi', value: ln - lnBase, note: `${ln - lnBase} px ince yarı saydam çizgi` })
    const contactPixels = sp.contact && a.gripPixels
    if (contactPixels) {
      const alpha = (q: number) => contactPixels[q * 4 + 3]
      const line = lineScore((q) => alpha(q) > 2 && alpha(q) < 215 && alpha(q - 2 * Z) < 8 && alpha(q + 2 * Z) < 8 && a.rgba[q * 4 + 3] < 215)
      m.contactLine = line
      if (line >= 8 && !f.some(({ kind }) => kind === 'ince-cizgi')) {
        f.push({ kind: 'ince-cizgi', value: line, note: `temas katmanında ${line} px ince yarı saydam çizgi` })
      }
    }

    // 4) Saç şapkanın üstünden çıkıyor.
    if (hasHat) {
      const colTop = new Int32Array(Z).fill(Z)
      for (let q = 0; q < Z * Z; q++) if (hat[q] && colTop[q % Z] > ((q / Z) | 0)) colTop[q % Z] = (q / Z) | 0
      const fit = HAT_FITS.get(c.eq.hat ?? '')
      const wrapPuff = fit === 'wrap' && HAIR_FITS.get(c.eq.hair ?? '')?.wrap === 'puff'
      const left = colTop.findIndex((y) => y < Z)
      const right = colTop.findLastIndex((y) => y < Z)
      const margin = wrapPuff ? (right - left) * 0.2 : 0
      let n = 0, center = 0
      const tips = new Uint8Array(Z * Z)
      for (let q = 0; q < Z * Z; q++) {
        const x = q % Z
        if (!hairVis(q) || colTop[x] === Z || ((q / Z) | 0) >= colTop[x] - 1) continue
        n++
        tips[q] = 1
        if (x >= left + margin && x <= right - margin) center++
      }
      m.top = fit === 'top' ? 0 : center * 4
      if (m.top > T.top && !(VOLUME.has(c.eq.hair ?? '') && fit === 'brim')) f.push({ kind: 'tepe', value: m.top, note: 'saç şapkanın üstünden çıkıyor' })
      const tipCount = fit === 'brim' ? hairTipCount(tips) : 0
      m.hairTips = tipCount
      if (tipCount >= 3 && n * 4 < T.top) f.push({ kind: 'sac-kanat', value: tipCount, note: `${tipCount} ayrı saç ucu siperliğin üstünden taşıyor` })
    }

    // 5) Sahne kutusunun üst/yan kenarında kesilen çocuk katmanı (baş hizası).
    let fc = 0
    for (let q = 0; q < Z * Z; q++) {
      if (owner[q] !== kidIdx || !vis[q] || kidA(q) < 128) continue
      const x = q % Z, y = (q / Z) | 0
      if (y > Z * 0.62) continue
      if (y === 0 || x === 0 || x === Z - 1 || !vis[q - Z] || !vis[q - 1] || !vis[q + 1]) fc++
    }
    m.frameCut = fc
    if (fc >= T.frameCut) f.push({ kind: 'cerceve-kesik', value: fc, note: `${fc} px boyunca sahne kenarında kesik` })

    await checkBody(a, s, c.eq, f, m)
  }
  const handsOccupied = sp.pose === 'hug' || sp.pose === 'shoulder'
  if (c.eq.held && !sp.held && !handsOccupied) f.push({ kind: 'gizli', value: 1, note: 'Elimde eşyası çizilmedi' })
  return { key: c.key, group, label: c.label, scene: c.scene, mode: sp.mode, eq: c.eq, findings: f, m }
}

// ---- G7: maskeler (her maske, o yuvanın bütün renkleriyle bir kez) --------------------------------
const AV_URL = `${BASE_URL}av/`
const rawCache = new Map<string, Promise<ImageData>>()
function raw(path: string, n = 256) {
  let p = rawCache.get(path + n)
  if (!p) {
    p = image(AV_URL + path).then((im) => {
      const c = document.createElement('canvas'); c.width = c.height = n
      const x = c.getContext('2d', { willReadFrequently: true })!
      x.drawImage(im, 0, 0, n, n); return x.getImageData(0, 0, n, n)
    })
    rawCache.set(path + n, p)
  }
  return p
}

export interface MaskJob { key: string; label: string; src: string; mask: string; ref: number; colors: [string, string][]; eye?: boolean }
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
    jobs.push({ key: e.id, label: e.raw.layer, src: e.raw.layer, mask: e.raw.mask, ref: e.raw.ref, colors: ey, eye: true })
  }
  return jobs
}

/** İris maskesinden kopuk küçük parçalar kapak ve beyazın kenarındaki renkli benekleri yakalar. */
function eyeMaskFragments(im: ImageData, mk: ImageData) {
  const n = im.width, count = n * n, seen = new Uint8Array(count)
  const components: { area: number; weight: number }[] = []
  const active = (q: number) => mk.data[q * 4] > 30 && im.data[q * 4 + 3] > 60
  for (let q = 0; q < count; q++) if (!seen[q] && active(q)) {
    const stack = [q]; seen[q] = 1
    let area = 0, weight = 0
    while (stack.length) {
      const p = stack.pop()!, x = p % n
      area++; weight += mk.data[p * 4] / 255
      for (const j of [x > 0 ? p - 1 : -1, x < n - 1 ? p + 1 : -1, p >= n ? p - n : -1, p < count - n ? p + n : -1]) {
        if (j >= 0 && !seen[j] && active(j)) { seen[j] = 1; stack.push(j) }
      }
    }
    components.push({ area, weight })
  }
  const largest = Math.max(0, ...components.map((c) => c.area))
  const total = components.reduce((sum, c) => sum + c.weight, 0)
  const fragments = components.filter((c) => c.area < largest * 0.35).reduce((sum, c) => sum + c.weight, 0)
  return total ? fragments / total : 0
}

/** Maske katmanla hizalı mı; göz maskesi irisin dışına (beyaz, kapak çizgisi, cilt) taşıyor mu. */
export async function checkMask(j: MaskJob): Promise<Result> {
  const n = j.eye ? 512 : 256
  const [im, mk] = await Promise.all([raw(j.src, n), raw(j.mask, n)])
  let mArea = 0, outside = 0, mw = 0, spill = 0
  const lums: number[] = []
  for (let k = 0; k < im.data.length; k += 4) {
    const w = mk.data[k] / 255
    if (j.eye && w > 0.12 && im.data[k + 3] > 60) {
      // İris pikseli doygun ve orta koyulukta; beyaz (açık, renksiz), kapak çizgisi (çok koyu) ve açık ten değildir.
      const r = im.data[k], g = im.data[k + 1], b = im.data[k + 2]
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
      mw += w
      if ((mn > 170 && mx - mn < 60) || lum < 38 || (mn > 140 && r > g && g > b && mx - mn < 90)) spill += w
    }
    const m = mk.data[k] / 255
    if (m < 0.5) continue
    mArea++
    if (im.data[k + 3] < 26) { outside++; continue }
    lums.push(0.2126 * im.data[k] + 0.7152 * im.data[k + 1] + 0.0722 * im.data[k + 2])
  }
  const f: Finding[] = []
  if (mArea && outside / mArea > 0.08) f.push({ kind: 'maske-tasma', value: Math.round(outside / mArea * 100), note: '% maske katmanın dışında' })
  const fragmentRatio = j.eye ? eyeMaskFragments(im, mk) : 0
  const eyeSpill = Math.max(mw ? spill / mw : 0, fragmentRatio)
  if (j.eye && eyeSpill > 0.1) f.push({ kind: 'maske-goz', value: Math.round(eyeSpill * 100), note: `maske ağırlığının %${Math.round(eyeSpill * 100)}'i iris dışı renk/çizgi veya ana irislerden kopuk benek (${j.colors.length} renk)` })
  let maxBlown = 0
  for (const [, col] of j.colors) {
    const c = hex(col)
    let blown = 0
    for (const l of lums) if (c.some((v) => v * l / j.ref > 255 * 1.15)) blown++
    // G7 göz denetiminde bu doygunluk dokuyu koruyor ve kabul edilmiş. Ölçüm olarak sakla.
    if (lums.length) maxBlown = Math.max(maxBlown, blown / lums.length)
  }
  return { key: j.key, group: 'G7', label: j.label, scene: 'portre', mode: 'maske', eq: {}, findings: f, m: { spill: Math.round(eyeSpill * 1000) / 1000, fragments: Math.round(fragmentRatio * 1000) / 1000, saturation: Math.round(maxBlown * 1000) / 1000 } }
}

/** Grup sonuçlarının sınıf × sayı dökümü. */
export function summarize(rs: Result[]) {
  const by: Record<string, number> = {}
  for (const r of rs) for (const k of new Set(r.findings.map((f) => f.kind))) by[k] = (by[k] ?? 0) + 1
  return { total: rs.length, flagged: rs.filter((r) => r.findings.length).length, by }
}
