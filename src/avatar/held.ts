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
  /** Çizimin dolu alanı [x, y, w, h], avatar kenarına oran. */
  visible: [number, number, number, number]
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

/** İp makaranın tepesinden çıkar. Parmak ve manşet çizgisini izlerse küçük
 * portrede kaybolur. Kolun üstünde yay çizip arkadaşın solundan yükselir. */
const KITE_STRING_RISE: [number, number][] = [
  [270, 428], [283, 388], [307, 403], [332, 409],
  [356, 415], [381, 414], [387, 388], [397, 344], [376, 290],
]
/** Yükselen ip giysinin ve arka saçın önünde kalır; ön saç yine örter. */
const KITE_STRING_BRIDGE: [number, number, number, number] = [258, 250, 166, 230]

export function heldArt(kind: HeldKind, hair?: string): HeldArt {
  const base = art[kind] as HeldArt
  if (kind !== 'kite' || !base.string || !base.pivot) return base
  // Hacimli saçın yanında uçurtmanın sol köşesini aç. Makara elde kalır.
  const dx = hair === 'hair_afro' ? 40 : hair === 'hair_curly_long' ? 27 : 0
  const path: [number, number][] = [
    ...KITE_STRING_RISE.map(([x, y]): [number, number] => [x / 512, y / 512]),
    [base.pivot[0] + dx / 512, base.pivot[1]],
  ]
  const string = { ...base.string, path, bridge: KITE_STRING_BRIDGE }
  return dx ? { ...base, place: [dx, 0, 0.84, 0], string } : { ...base, string }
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

// Elde eşya varken arkadaş çocuğun yanında, önde oturur. Görünen çizimin uzun kenarı her türde `reach` kadardır,
// ayaklar `ground` çizgisine basar. Uçurtmanın kuyruğu ve ipi için hayvan sağa çekilip küçülür.
const HELD_SPOT = { center: 0.78, reach: 0.345, ground: 0.93 }
const KITE_SPOT = { center: 0.832, reach: 0.235, ground: 0.93 }
/** Formalı filin eski yeri (eşyasız çağrı). */
const PLAIN_SPOT = { center: 0.81, reach: 0.28, ground: 0.93 }
/** Kart çizimlerinin (256 px, av/pet) ortak dolu alanı. */
const CARD_BOUNDS: HeldPetFrames['bounds'] = [0.05, 0.055, 0.9, 0.89]
/** Kartta sağa bakanlar: çocuğa dönsün diye aynalanır. */
const FACES_RIGHT = new Set(['chick', 'dragon', 'eagle'])

export function heldPetPlacement(id: string, defaultSrc: string, broad: boolean, item?: HeldKind): HeldPetPlacement {
  const frames = heldPetFrames(id)
  const spot = item === 'kite' ? KITE_SPOT : item ? HELD_SPOT : PLAIN_SPOT
  const [x, y, width, height] = frames?.bounds ?? CARD_BOUNDS
  const scale = !frames && !item ? (broad ? 0.34 : 0.33) : spot.reach / Math.max(width, height)
  const left = spot.center - (x + width / 2) * scale
  const top = spot.ground - (y + height) * scale
  return {
    src: frames?.rest ?? defaultSrc,
    left,
    bottom: 1 - (top + scale),
    width: scale,
    flipX: !frames && FACES_RIGHT.has(id),
    visible: [left + x * scale, top + y * scale, width * scale, height * scale],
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
