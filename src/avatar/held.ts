import art from '../../public/av/held/art.json' with { type: 'json' }
import poses from '../../public/av/held/poses.json' with { type: 'json' }
import petFrames from '../../public/av/held/pet-frames.json' with { type: 'json' }
import type { Part } from './render'
import { POSE_JAWS } from './poseV2Jaw'

export type HeldKind = keyof typeof art

export interface HeldArt {
  item: string
  target: [number, number, number, number]
  fixed?: string
  page?: string
  pivot?: [number, number]
  /** Ele oturtma: [dx, dy] 512'lik tuvalde, ölçek ve derece; dönüş/ölçek pivot çevresinde. */
  place?: [number, number, number, number]
  /** Eşyanın ele değdiği yerde ellerin üstüne düşen gölgeler: [cx, cy, rx, ry, opaklık], 512'lik tuvalde. */
  touch?: [number, number, number, number, number][]
  /** Düz çizime hacim veren ışık: top küre gibi aydınlanır. */
  shade?: 'sphere'
  /** Eşyanın üstünde ayrı oynayan parça (kapak, yaprak, yelken): hep görünür, kendi pivotunda döner. */
  top?: string
  topPivot?: [number, number]
  /** Yalnız dokununca beliren efekt (flaş, konfeti, kalp, su sıçraması). */
  burst?: string
  string?: HeldString
}

/** Uçurtma ipi: makaradan uçurtmanın ortasına giden kübik eğri zinciri, 512'lik tuvalde (0-1).
 *  `path` = [başlangıç, k1, k2, nokta, k1, k2, nokta, …]; son nokta uçurtmanın dönme noktasıdır. */
export interface HeldString {
  path: [number, number][]
  /** Makaradan çıkan ipin el hizasındaki bölgesi [x, y, w, h], 512 px. */
  front?: [number, number, number, number]
  /** Eli aştıktan sonra ipin giysi önünde ve saç arkasında kalan kısmı. */
  bridge?: [number, number, number, number]
}

export function heldStringPath(s: HeldString): string {
  const p = (pt: [number, number]) => `${pt[0] * 512} ${pt[1] * 512}`
  const [start, ...rest] = s.path
  const curves: string[] = []
  for (let i = 0; i + 2 < rest.length; i += 3) curves.push(`C ${p(rest[i])} ${p(rest[i + 1])} ${p(rest[i + 2])}`)
  return `M ${p(start)} ${curves.join(' ')}`
}

/** İp üzerindeki noktalar (512 px), testler ipin hangi katmanın arkasında kaldığını buradan ölçer. */
export function heldStringPoints(s: HeldString, steps = 120): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i + 3 < s.path.length; i += 3) {
    const pts = s.path.slice(i, i + 4)
    for (let n = 0; n <= steps; n++) {
      const t = n / steps, u = 1 - t
      const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
      out.push([0, 1].map((d) => pts.reduce((sum, pt, j) => sum + pt[d] * k[j], 0) * 512) as [number, number])
    }
  }
  return out
}

export interface HeldPose {
  body: Part
  front: Part
}

export interface HeldPetFrames {
  rest: string
  frames: [string, string]
  bounds: [number, number, number, number]
}

export interface HeldPetPlacement {
  src: string
  left: number
  bottom: number
  width: number
  flipX: boolean
}

export const HELD_ACTION: Record<HeldKind, string> = {
  football: 'Topu avucunda sektir',
  book: 'Kitabın sayfasını çevir',
  kite: 'Uçurtmaya ip ver',
  toycar: 'Arabayı avucunda sür',
  flower: 'Çiçeği uzat',
  camera: 'Fotoğraf çek',
  basketball: 'Basketbol topunu avucunda sektir',
  plant: 'Filizin yapraklarını salla',
  gift: 'Sürpriz kutuyu aç',
  boat: 'Yelkenliyi yüzdür',
}

export function heldKind(id?: string): HeldKind | undefined {
  const key = id?.slice('held_'.length)
  return id?.startsWith('held_') && key && Object.hasOwn(art, key) ? key as HeldKind : undefined
}

export function heldArt(kind: HeldKind, hair?: string): HeldArt {
  const base = art[kind] as HeldArt
  // Hacimli saçın yanında uçurtmanın sol köşesini aç. Makara elde kalır.
  if (kind !== 'kite' || (hair !== 'hair_afro' && hair !== 'hair_curly_long') || !base.string || !base.pivot) return base
  const dx = hair === 'hair_afro' ? 40 : 27
  const path = base.string.path.slice()
  const [controlX, controlY] = path[path.length - 2]
  path[path.length - 2] = [controlX + dx / 512, controlY]
  path[path.length - 1] = [base.pivot[0] + dx / 512, base.pivot[1]]
  return { ...base, place: [dx, 0, 0.84, 0], string: { ...base.string, path } }
}

export function heldPetFrames(id: string): HeldPetFrames | undefined {
  const entry = petFrames[id as keyof typeof petFrames]
  if (!entry || entry.frames.length !== 2 || entry.bounds.length !== 4) return undefined
  return {
    rest: entry.rest,
    frames: [entry.frames[0], entry.frames[1]],
    bounds: [entry.bounds[0], entry.bounds[1], entry.bounds[2], entry.bounds[3]],
  }
}

export function heldPetPlacement(id: string, defaultSrc: string, broad: boolean, item?: HeldKind): HeldPetPlacement {
  // Uçurtmanın kuyruğu ve ipi için hayvanın solunda boşluk bırak.
  const kite = item === 'kite'
  const center = kite ? 0.858 : 0.81
  const frames = heldPetFrames(id)
  if (!frames) {
    const width = kite ? 0.235 : broad ? 0.34 : 0.33
    return { src: defaultSrc, left: center - width / 2, bottom: 0.065, width, flipX: id === 'chick' }
  }
  const [x, y, width, height] = frames.bounds
  const visibleWidth = (kite ? 0.20 : 0.28) * Math.min(1, width / height)
  const scale = visibleWidth / width
  const top = 0.93 - (y + height) * scale
  return {
    src: frames.rest,
    left: center - (x + width / 2) * scale,
    bottom: 1 - (top + scale),
    width: scale,
    flipX: false,
  }
}

export function heldPose(clothes: string | undefined, skin: string | undefined,
  color: string | undefined, metallic = false, faceShape = 'oval'): HeldPose | undefined {
  const entry = (poses as Record<string, {
    body: string; front: string; skinMask: string; clothMask?: string
    frontSkinMask: string; frontClothMask?: string; skinRef: number; clothRef?: number
  }>)[clothes ?? '']
  if (!entry) return undefined
  const dyes = (mask: string, ref: number | undefined, tint: string | undefined, metal = false) =>
    mask && tint ? [{ mask, ref, color: tint, ...(metal ? { metallic: true } : {}) }] : []
  return {
    body: {
      src: entry.body,
      sourceClip: `M0 260L${(POSE_JAWS[faceShape] ?? POSE_JAWS.oval).map((point) => point.join(' ')).join('L')}L512 260V512H0Z`,
      dyes: [
      ...dyes(entry.skinMask, entry.skinRef, skin),
      ...dyes(entry.clothMask ?? '', entry.clothRef, color, metallic),
      ],
    },
    front: { src: entry.front, dyes: [
      ...dyes(entry.frontSkinMask, entry.skinRef, skin),
      ...dyes(entry.frontClothMask ?? '', entry.clothRef, color, metallic),
    ] },
  }
}
