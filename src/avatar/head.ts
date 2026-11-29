// Baş birleştirici: saç (arka, dolgu, ön), kulak, şapka ve gözlük katmanlarını kurar.
import type { CatalogItem, Raw } from './catalog'
import type { Part } from './render'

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

const floorHat = (p: Part | null): Part | null => {
  if (p?.src === 'hat/crown.webp') return { ...p, scale: 0.85, dy: -24 }
  if (p?.src === 'hat/pirate.webp' || p?.src === 'hat/cowboy.webp') return { ...p, dy: -13 }
  return p
}

const BRIMMED_HATS = new Set(['hat/cap.webp', 'hat/bucket.webp', 'hat/cowboy.webp', 'hat/pirate.webp', 'hat/wizard.webp'])
const VOLUME_HAIR: Partial<Record<string, number>> = {
  hair_afro: 0.76, hair_bun: 0.78, hair_spiky: 0.84, hair_space_buns: 0.92, hair_curly: 0.96,
}
const AFRO_CAP = { scale: 1.12, dy: -8 }
// These styles cover the original ears; their restored locks form one continuous silhouette.
const COVERED_EARS = new Set(['hair_straight_long', 'hair_bob', 'hair_wavy_long', 'hair_bangs_long', 'hair_braids', 'hair_headscarf'])
const HAT_HAIR_JOIN = 190
const WHOLE_UNDER_HAT = new Set(['hair_afro'])
// Şapka altı çizimi katılma satırında aniden genişleyen uzun saçlar: dış uçları [sol, sağ] (512 px kaynak).
const TAPER: Partial<Record<string, [number, number]>> = {
  hair_straight_long: [142, 369], hair_bob: [132, 378], hair_braids: [139, 371], hair_wavy_long: [124, 386], hair_bangs_long: [142, 368],
}
function taper([l, r]: [number, number]) {
  const j = HAT_HAIR_JOIN, inL = 158, inR = 353
  const rl = Math.round((inL - l) * 1.6 + 8), rr = Math.round((r - inR) * 1.6 + 8)
  return `M0 512V${j + rl}H${l - 2}Q${l - 2} ${j} ${inL} ${j - 2}H${inR}Q${r + 2} ${j} ${r + 2} ${j + rr}H512V512Z`
}
// Şapka çizimlerinin kaynak tuvalindeki en üst dolu satırı: sahne başı büyütülünce tepe tuvalden çıkmasın.
export const HAT_TOP: Partial<Record<string, number>> = {
  'hat/cap.webp': 48, 'hat/pom.webp': 37, 'hat/earflap.webp': 43, 'hat/cat.webp': 47, 'hat/bucket.webp': 56, 'hat/cowboy.webp': 49,
  'hat/wizard.webp': 7, 'hat/pirate.webp': 31, 'hat/crown.webp': 30, 'hat/pilot.webp': 80, 'hat/bear.webp': 72,
  'hair/afro_front.webp': 20, 'hair/bun_front.webp': 29, 'hair/spiky_front.webp': 56, 'hair/space_buns_front.webp': 73,
  'hair/side_part_front.webp': 77, 'hair/bob_front.webp': 80, 'hair/curly_front.webp': 86, 'hair/short_front.webp': 87,
  'hair/straight_long_front.webp': 89, 'hair/bangs_long_front.webp': 90, 'hair/braids_front.webp': 90, 'hair/headscarf_front.webp': 90,
  'hair/wavy_long_front.webp': 90, 'hair/ponytail_front.webp': 92,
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
}
export interface HeadParts { back: Part[]; front: Part[] }

const P = (x: Part | null | undefined) => (x && x.src ? [x] : [])

/** Saç × şapka × gözlük × kulak: yüzün arkasındaki ve önündeki baş katmanları. */
export function headParts({ hair: hairItem, hcol, hat, glasses: gl, skin, ear: earArt, backDx: dx = 0 }: HeadInput): HeadParts {
  const hair = hairItem?.raw
  const volume = hat && BRIMMED_HATS.has(hat.layer ?? '') ? VOLUME_HAIR[hairItem?.id ?? ''] : undefined
  const underHat = hat && !volume
  const back = part(hair, 'back', hcol)
  const backHair = [
    ...P(back && dx ? { ...back, dx } : back),
    ...P(part(hair, 'fill', hcol)), // yüzün arkasındaki saç (dar yüzde boşluk kalmasın)
  ]
  const ear = earArt && !COVERED_EARS.has(hairItem?.id ?? '') ? { src: earArt.layer, mask: earArt.mask, ref: earArt.ref, color: skin } : null
  const glasses = part(gl, null, gl?.color)
  const hairFront = part(hair, 'front', hcol)
  const fittedTop = part(hair, underHat ? 'frontUnderHat' : 'front', hcol)
  const headwear = floorHat(part(hat, null, hat?.color))
  const wholeUnderHat = !!(underHat && fittedTop && WHOLE_UNDER_HAT.has(hairItem?.id ?? ''))
  const front = [
    ...P(wholeUnderHat ? fittedTop : hat && fittedTop ? { ...fittedTop, ...(volume ? { scaleY: volume, dy: -12 * (1 - volume) } : {}), sourceRows: [0, HAT_HAIR_JOIN], clip: `M0 0H640V${HAT_HAIR_JOIN * 640 / 512}H0Z` } : hairFront),
    ...P(hat && hairFront && !wholeUnderHat ? { ...hairFront, sourceRows: [HAT_HAIR_JOIN, 512], ...(underHat && TAPER[hairItem?.id ?? ''] ? { sourceClip: taper(TAPER[hairItem!.id]!) } : {}) } : null),
    ...P(ear),
    ...P(headwear?.src === 'hat/cap.webp' && hairItem?.id === 'hair_afro' ? { ...headwear, ...AFRO_CAP } : headwear),
    ...P(glasses && { ...glasses, scale: 0.92, dy: -4 }),
  ]
  return { back: backHair, front }
}
