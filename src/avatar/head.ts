// Baş birleştirici: saç (arka, dolgu, ön), kulak, şapka ve gözlük katmanlarını kurar.
//
// Kural verisi koddan ayrı, manifest.json'da her şapka ve saç öğesinin "fit" alanında durur
// (üretici: gelistirme/avatar_uretim/bas/uret.py, tablo orada). Yeni şapka/saç eklenince tabloya satır eklenir,
// betik çalışır; buradaki kural kendiliğinden işler.
//
// Şapka sınıfı (hat.fit.kind):
//   top   taç gibi saçın ÜSTÜNE oturur: saç tam kalır, hiçbir şey kesilmez.
//   brim  siperlikli/kenarlı (kep, kova, kovboy, korsan, büyücü)  ┐ düz saç şapkanın oturma çizgisinin üstünde silinir
//   wrap  başı saran (bere, kulaklı, kedi, ayı, pilot)            ┘ (hat.fit.cut), çizginin altı tam görünür.
// Saç hacmi (hair.fit.brim / hair.fit.wrap):
//   tuck  oturma çizgisinin üstü şapkanın içinde kalır (silinir).
//   puff  hacimli saç kesilmez; şapka tepesinden çıkmayacak kadar dikeyde sıkışır, yanlardan doğal taşar.
//   cover örtü (başörtüsü): olduğu gibi kalır, şapka örtünün üstüne oturur.
import { MANIFEST, type CatalogItem, type Raw } from './catalog'
import type { Cut, Part, Place, Shade } from './render'

// Manifest alanları eşyadan eşyaya biraz farklı olabilir: layer | layers[k], mask (yol ya da {k: yol}), ref (sayı ya da {k: sayı}).
const at = (v: unknown, k: string) => (v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : v)
export function part(r: Raw | undefined, k: string | null, color?: string): Part | null {
  if (!r) return null
  const src = (k ? at(r.layers, k) : r.layer) as string | undefined
  if (!src) return null
  const mask = (k ? at(r.mask, k) : r.mask) as string | undefined
  const ref = (k ? at(r.ref, k) : r.ref) as number | undefined
  return mask && color ? { src, mask, ref, color } : { src }
}

type HatKind = 'top' | 'brim' | 'wrap'
type HairMode = 'tuck' | 'puff' | 'cover'
interface HatFit {
  kind: HatKind
  top: number[]
  place?: { scale?: number; scaleY?: number; dy?: number; dx?: number }
  cut?: string
  tuckHair?: string[]
  tuckedTop?: Record<string, number>
  hairDy?: Record<string, number>
}
interface HairFit { brim: HairMode; wrap: HairMode; top: number[]; tuckedTop?: Record<string, number>; minSquash?: number; useUnderHat?: boolean }

const PROFILE_STEP = 512 / 64
const SQUASH_ANCHOR = 260 // hacimli saç yanak hizasında sabit kalır, tepesi aşağı iner
const SQUASH_MIN = 0.55
const SQUASH_MARGIN = 6
// Şapka altında afro iki yana kanat gibi durmasın: tuvalin ortasına göre yatayda daraltılır (bukleler korunur).
const PUFF_WIDTH: Partial<Record<string, number>> = { hair_afro: 0.85 }

// Wavy medium hair leaves part of the ear visible behind the front locks.
const PARTLY_COVERED_EARS = 'hair_wavy_medium'
const COVERED_EARS = new Set([
  'hair_straight_long', 'hair_bob', 'hair_wavy_long', 'hair_bangs_long', 'hair_braids', 'hair_headscarf',
  'hair_half_up', 'hair_curly_long',
])

// Çizimlerin kaynak tuvalindeki en üst dolu satırı: sahne başı büyütülünce tepe tuvalden çıkmasın (Avatar.stageFor).
const HEAD_TOP: Partial<Record<string, number>> = {}
for (const it of [...MANIFEST.slots.hat?.items ?? [], ...MANIFEST.slots.hair?.items ?? []]) {
  const fit = it.fit as HatFit | HairFit | undefined
  const src = (it.layer ?? it.layers?.front) as string | undefined
  if (fit && src) HEAD_TOP[src] = Math.min(...fit.top)
}

export function headTop(p: Part): number | undefined {
  return p.cut?.[0]?.top ?? HEAD_TOP[p.src]
}

const placed = (p: Part, place?: HatFit['place']): Part => (place ? { ...p, ...place } : p)

/** render.draw ile aynı yerleşim: X = ax + sx * u (512 px birim). */
function placeOf(p: Part): Place {
  const sx = p.scale ?? 1, sy = p.scaleY ?? sx
  return [256 * (1 - sx) + (p.dx ?? 0), 256 * (1 - sy) + (p.dy ?? 0), sx, sy]
}
// Gölge göz çizgisinin (Avatar EYES_TOP = 188) üstünde biter; kaşa kadar inen bere/kask gölgesi bile göze değmez.
const SHADE_STOP = 182

/** Şapka gölgesinin düşebileceği katmanlar. Kendi içinde kırpılır: katmanlar ayrı çizilince
 *  (alt: arka saç + baş, üst: ön saç + şapka) de gölge yalnız saç/baş/kulak üstünde kalır. */
function shadeFor(hat: Part, under: (Part | null | undefined)[]): Shade {
  return {
    from: placeOf(hat),
    on: under.filter((p): p is Part => !!p?.src).map((p) => ({ src: p.src, at: placeOf(p), ...(p.cut ? { cut: p.cut } : {}) })),
    stop: SHADE_STOP,
  }
}

/** Hacimli saçın şapka tepesinden çıkmaması için dikey sıkıştırma (1 = gerek yok). */
function squashFor(hair: HairFit, hat: HatFit, width: number): number {
  // scaleY: başı saracak kadar genişletilen şapkanın tepesi tuvalden çıkmasın diye dikeyde daha az büyür.
  const S = hat.place?.scale ?? 1, SY = hat.place?.scaleY ?? S, dy = hat.place?.dy ?? 0, dx = hat.place?.dx ?? 0
  const cols = hat.top.map((t, i) => [i, t] as const).filter(([, t]) => t < 512)
  if (!cols.length) return 1
  const L = cols[0][0], R = cols[cols.length - 1][0], W = R - L
  let s = 1
  for (let i = 0; i < hair.top.length; i++) {
    const h = hair.top[i]
    if (h >= SQUASH_ANCHOR) continue
    const x = 256 + ((i + 0.5) * PROFILE_STEP - 256) * width
    const j = Math.floor((256 + (x - 256 - dx) / S) / PROFILE_STEP)
    // Yalnız şapkanın orta bölümü: kenarlarda saçın şapkanın yanından taşması doğal.
    if (j < L + W * 0.2 || j > R - W * 0.2) continue
    const t = 256 + (hat.top[j] - 256) * SY + dy
    s = Math.min(s, (SQUASH_ANCHOR - t - SQUASH_MARGIN) / (SQUASH_ANCHOR - h))
  }
  return Math.max(hair.minSquash ?? SQUASH_MIN, Math.min(1, s))
}

export interface HeadInput {
  hair?: CatalogItem
  hcol?: string
  hat?: Raw
  glasses?: Raw
  skin?: string
  /** Kulak katmanı (yüz şekli + kulak boyu çözülmüş). */
  ear?: { layer: string; mask: string; ref: number }
  /** Yüz şekline göre arka saç kaydırması. */
  backDx?: number
  /** Taban baş katmanı (gölge yalnız bunun ve saçın üstüne düşer). Verilmezse kulak katmanının yüz şeklinden bulunur. */
  face?: string
}

// Kulak yolu "ears/{ears}_{shape}.webp": taban baş "base/base_{shape}.webp".
function faceOf(ear?: { layer: string }): string {
  const shape = ear?.layer.match(/_([a-z]+)\.webp$/)?.[1]
  const v = MANIFEST.variants?.base
  return shape && v ? v.replace('{shape}', shape) : MANIFEST.base.layer
}
export interface HeadParts { back: Part[]; front: Part[] }

const P = (x: Part | null | undefined) => (x && x.src ? [x] : [])

/** Saç × şapka × gözlük × kulak: yüzün arkasındaki ve önündeki baş katmanları. */
export function headParts({ hair: hairItem, hcol, hat, glasses: gl, skin, ear: earArt, backDx = 0, face }: HeadInput): HeadParts {
  const hair = hairItem?.raw
  const hatFit = hat?.fit as HatFit | undefined
  const hairFit = hair?.fit as HairFit | undefined
  const hairId = hairItem?.id ?? ''
  const kind = hatFit?.kind
  // The alternate two-bun drawing keeps the hairline without the raised buns.
  // Open decorations (bands, crowns and party hats) keep the original drawing.
  const tuckedBuns = hairId === 'hair_space_buns' && (kind === 'brim' || kind === 'wrap')
  const tailoredHair = tuckedBuns || hatFit?.tuckHair?.includes(hairId)
  const mode: HairMode | undefined = !hatFit || !hairFit || kind === 'top'
    ? undefined
    : tailoredHair ? 'tuck' : hairFit[kind === 'brim' ? 'brim' : 'wrap']
  // Şapkanın oturma çizgisinin üstünü sil: kesim maskesi şapkanın yerleşimiyle saç parçasının kaynak tuvaline konur.
  const cut = (p: Part | null, front = false): Part | null => {
    if (!p || mode !== 'tuck' || !hatFit?.cut) return p
    const top = hatFit.tuckedTop ? hatFit.tuckedTop[hairId] : hairFit?.tuckedTop?.[hatFit.cut]
    const c: Cut = { src: hatFit.cut, ...hatFit.place, top: front ? top : undefined }
    if (p.dx) c.dx = (c.dx ?? 0) - p.dx
    return { ...p, cut: [c] }
  }
  const width = mode === 'puff' ? PUFF_WIDTH[hairId] ?? 1 : 1
  const squash = mode === 'puff' && hairFit && hatFit ? squashFor(hairFit, hatFit, width) : 1
  const squashed = (p: Part | null): Part | null =>
    p && (squash < 1 || width < 1) ? { ...p, scale: width, scaleY: squash, dy: (SQUASH_ANCHOR - 256) * (1 - squash) } : p
  const useUnderHat = tailoredHair || (mode === 'tuck' && hairFit?.useUnderHat && !hatFit?.tuckedTop)
  const hairPart = (key: string) => (useUnderHat ? part(hair, key + 'UnderHat', hcol) : null) ?? part(hair, key, hcol)
  const back = hairPart('back')
  const backHair = [
    ...P(squashed(cut(back && backDx ? { ...back, dx: backDx } : back))),
    ...P(squashed(cut(hairPart('fill')))), // yüzün arkasındaki saç (dar yüzde boşluk kalmasın)
  ]
  const ear = earArt && !COVERED_EARS.has(hairId) ? { src: earArt.layer, mask: earArt.mask, ref: earArt.ref, color: skin } : null
  const earBehind = hairId === PARTLY_COVERED_EARS
  const glasses = part(gl, null, gl?.color)
  const headwear = part(hat, null, hat?.color)
  const hairDy = hatFit?.hairDy?.[hairId]
  const hatPlace = hairDy === undefined ? hatFit?.place : { ...hatFit?.place, dy: (hatFit?.place?.dy ?? 0) + hairDy }
  const frontHair = squashed(cut(hairPart('front'), true))
  const hatPart = headwear && placed(headwear, hatPlace)
  // Göz bandının kayışı ve gözlük sapları kulaklıklı şapkanın altında kalır.
  const underRim = gl?.id === 'glasses_eyepatch' || hat?.layer === 'hat/bear.webp' || hat?.layer === 'hat/earflap.webp'
  const pointed = gl?.layer === 'glasses/heart.webp'
  const frame = glasses && { ...glasses, scale: pointed ? .88 : .92, dy: pointed ? -3 : -4 }
  const front = [
    ...P(earBehind ? ear : null),
    ...P(frontHair),
    // Short styles expose the ears in front of the hair; covered styles omit
    // them so the original extraction cannot punch holes through the locks.
    ...P(earBehind ? null : ear),
    ...P(underRim ? frame : null),
    ...P(hatPart && { ...hatPart, shade: shadeFor(hatPart, [...backHair, { src: face ?? faceOf(earArt) }, frontHair, ear]) }),
    ...P(underRim ? null : frame),
  ]
  return { back: backHair, front }
}
