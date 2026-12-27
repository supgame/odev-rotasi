// Sekiz arkadaşın yeni çizimleri (av/bond/ID.webp). İki yerleşim:
// dokunuş (parmak, avuçta nesne ya da sokulma) ve omuz arkası (elde eşya ya da forma varken).
type Box = { x: number; y: number; size: number }
export type Gesture = 'ball' | 'point' | 'apple' | 'flower' | 'lean' | 'perch'

/** Çocuk kutuları: uzanma kollu çizim ve normal gövde. */
const ARM_BOX: Box = { x: -0.2, y: 0.015, size: 0.985 }
const BODY_BOX: Box = { x: -0.16, y: 0.012, size: 1 }

/** Çizimlerin doğal yükseklik / genişlik oranı (dokunma alanı için). */
const RATIO: Readonly<Record<string, number>> = {
  trex: 542 / 482, tiger: 801 / 680, dragon: 440 / 523, eagle: 524 / 333,
  lion: 592 / 588, wolf: 567 / 557, horse: 553 / 567, unicorn: 561 / 579,
}
export const bondRatio = (petId: string) => RATIO[petId] ?? 1

export interface Bond {
  gesture: Gesture
  /** Uzanma kolu çizimi; yoksa çocuk normal gövdesiyle durur. */
  arm?: 'mid' | 'low'
  kidBox: Box
  /** Hayvan görselinin sol üstü ve genişliği (avatar kenarına oran); yükseklik çizimden gelir. */
  x: number
  y: number
  w: number
  /** Temas noktası (avatar kenarına oran): tepki bunun etrafında döner. */
  touch: [number, number]
  /** Avuçtaki nesnenin merkezi (çocuk çiziminin 512 koordinatı). */
  prop?: [number, number]
  /** Çocuğun irisinin aşağı kayması (%); en fazla .19. */
  lookY: number
  label: string
  reply: string
}

const REACH = { arm: 'mid', kidBox: { ...ARM_BOX, x: -0.238 }, lookY: 0.19 } as const
const PALM = { arm: 'low', kidBox: ARM_BOX, lookY: 0.19 } as const
const SIDE = { kidBox: BODY_BOX } as const

// Yerleşim tablosu: kalibrasyon buradan.
// Aslan kartta, kucakta ve Elimde aynı tam gövde çizimini kullanır. Eski omuz portresi devre dışı.
const BONDS: Readonly<Partial<Record<string, Bond>>> = {
  trex: { ...PALM, gesture: 'ball', x: 0.62, y: 0.48, w: 0.495, touch: [0.648, 0.77], prop: [424, 405], label: 'T-Rex ile top oyna', reply: 'Grr! Pat!' },
  tiger: { ...SIDE, gesture: 'lean', x: 0.418, y: 0.292, w: 0.621, touch: [0.495, 0.734], lookY: 0.19, label: 'Kaplana sarıl', reply: 'Mırr, sarılmak güzel!' },
  dragon: { ...REACH, gesture: 'point', x: 0.649, y: 0.426, w: 0.36, touch: [0.678, 0.702], label: 'Ejderhanın burnuna dokun', reply: 'Puf! Burnum ısındı.' },
  horse: { ...PALM, gesture: 'apple', x: 0.645, y: 0.45, w: 0.57, touch: [0.65, 0.81], prop: [424, 410], label: 'Ata elma ver', reply: 'İhihi! Elma!' },
  unicorn: { ...PALM, gesture: 'flower', x: 0.6, y: 0.43, w: 0.6, touch: [0.668, 0.805], prop: [428, 408], label: 'Tek boynuzluya çiçek koklat', reply: 'Mis gibi!' },
  wolf: { ...SIDE, gesture: 'lean', x: 0.475, y: 0.338, w: 0.69, touch: [0.504, 0.58], lookY: 0.19, label: 'Kurda sokul', reply: 'Auu, iyi ki varsın!' },
  eagle: { ...SIDE, gesture: 'perch', x: 0.485, y: 0.487, w: 0.16, touch: [0.565, 0.716], lookY: 0.1, label: 'Kartalı omzunda sev', reply: 'Ne güzel manzara!' },
}

export const bondFor = (petId: string) => BONDS[petId]

const POINT_WRIST_EDGE = 'V389L429 410L434 424'

/** Parmakta çizimin açık eli bilekten (409,390 - 426,411) kesilir; gövde kırpma yoluna eklenir. */
export const cutHand = (clip: string) => clip.replace('L512 260V512', `L512 260V340H412${POINT_WRIST_EDGE}H512V512`)

/** Orta uzanma çiziminde kol ile bilek kesiminin ortak alanı. */
export const POINT_FOREARM_CLIP = `M344.41 339.91L368.98 353.31L380.46 371.06L389.53 383.80L412 373.44${POINT_WRIST_EDGE}H473.11V462.86H344.41L330.33 421.99L331.44 394.51L336.13 364.70Z`

export interface Buddy {
  /** ÇOCUK KUTUSUNUN sol üstüne göre kayma ve genişlik (avatar kenarına oran):
   * aynı sayı hem eşyalı hem formalı çocukta omza göre aynı yere düşer. */
  x: number
  y: number
  w: number
  lookY: number
}

// Omuz arkası boyutları: kalibrasyon buradan.
const BUDDIES: Readonly<Partial<Record<string, Buddy>>> = {
  trex: { x: 0.637, y: 0.421, w: 0.523, lookY: 0.19 },
  tiger: { x: 0.601, y: 0.347, w: 0.568, lookY: 0.19 },
  dragon: { x: 0.674, y: 0.351, w: 0.408, lookY: 0.19 },
  eagle: { x: 0.648, y: 0.468, w: 0.166, lookY: 0.1 },
  wolf: { x: 0.64, y: 0.42, w: 0.57, lookY: 0.19 },
  horse: { x: 0.64, y: 0.45, w: 0.56, lookY: 0.19 },
  unicorn: { x: 0.65, y: 0.45, w: 0.56, lookY: 0.19 },
}

export const buddyFor = (petId: string) => BUDDIES[petId]

/** Arkadaşa bakarken irisin sağa kayması (%). */
export const BOND_LOOK_X = 0.36
