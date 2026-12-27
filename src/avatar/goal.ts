// Gol sevinci: takım formaları (Kıyafet yuvası) ve gol pozları (Poz yuvası) dükkânda ayrı satılır.
// Ad ve fiyatlar gelistirme/gol-sevinci/formalar/uret.py F listesi ve poz_pafta.py ile aynı (scripts/futbol-test.mjs denetler).
// Görseller (sözleşme):
//   goal/card/{oyuncu}.svg          ürün kartı
//   goal/side/{oyuncu}.webp         Yanımda: mevcut taban gövdenin üstüne forma (football.webp gibi), 512 şeffaf
//   goal/{poz}/{oyuncu}.webp        gol pozunda hazır takım forması
//   goal/clothes.json              her pozda yeniden çizilmiş kıyafet ve boya maskesi
//   goal/{poz}/neck.webp            yaka içi düz ten dolgusu (ref 190), başın arkasında (uret_boyun.py)
//   goal/{poz}/arms.webp            yalnız kollar (ten), maskesiz boyanır (ref 190), en üstte
// Gol pozunda taban gövde kırpılır: baş + boyun kalır, sıra: saç arkası, baş, yüz, forma, saç önü/şapka/gözlük, kollar.
// Bu dosya tarayıcıya bağlı değildir (node ile test edilir).
import clothes from '../../public/av/goal/clothes.json' with { type: 'json' }
import type { Equipped } from '../data/types'
import type { Part } from './render'

export interface GoalProduct { key: string; name: string; price: number }

/** uret.py F: baslik(f) = "{ad} {no} · {kulup} {sezon}", fiyat = f.fiyat */
export const JERSEYS: GoalProduct[] = [
  { key: 'icardi', name: 'ICARDI 9 · Galatasaray 23/24', price: 35 },
  { key: 'yildiz', name: 'YILDIZ 10 · Juventus 24/25', price: 35 },
  { key: 'yamal', name: 'LAMINE YAMAL 19 · Barcelona 24/25', price: 40 },
  { key: 'trossard', name: 'TROSSARD 19 · Arsenal 23/24', price: 30 },
  { key: 'messi', name: 'MESSI 10 · Barcelona 11/12', price: 45 },
  { key: 'ronaldo', name: 'RONALDO 7 · Real Madrid 16/17', price: 45 },
  { key: 'neymar', name: 'NEYMAR JR 11 · Barcelona 14/15', price: 40 },
  { key: 'mbappe', name: 'MBAPPÉ 7 · Paris Saint-Germain 20/21', price: 40 },
  { key: 'vlahovic', name: 'VLAHOVIĆ 9 · Juventus 24/25', price: 35 },
]

/** poz_pafta.py: Icardi 10 · Kenan Yıldız 15 · Lamine Yamal 15 · Trossard 10 */
export const GOAL_POSES: GoalProduct[] = [
  { key: 'icardi', name: 'Icardi gol sevinci', price: 10 },
  { key: 'yildiz', name: 'Kenan Yıldız gol sevinci', price: 15 },
  { key: 'yamal', name: 'Lamine Yamal gol sevinci', price: 15 },
  { key: 'trossard', name: 'Trossard gol sevinci', price: 10 },
]

export const JERSEY_PREFIX = 'clothes_jersey_'
export const GOAL_PREFIX = 'pose_goal_'
const JERSEY_KEYS = new Set(JERSEYS.map((j) => j.key))
const GOAL_KEYS = new Set(GOAL_POSES.map((g) => g.key))

/** clothes_jersey_X -> X (katalogda olmayan eski kimlik sayılmaz). */
export function jerseyKey(id?: string | null): string | undefined {
  const key = id?.startsWith(JERSEY_PREFIX) ? id.slice(JERSEY_PREFIX.length) : undefined
  return key && JERSEY_KEYS.has(key) ? key : undefined
}
/** pose_goal_X -> X */
export function goalKey(id?: string | null): string | undefined {
  const key = id?.startsWith(GOAL_PREFIX) ? id.slice(GOAL_PREFIX.length) : undefined
  return key && GOAL_KEYS.has(key) ? key : undefined
}

/** Forma ya da gol pozu takılıysa hayvan yalnız yanda durur: kucak, omuz, temas, v2 ve Elimde sahnesi çizilmez
 * (bu sahnelerin forma çizimi yok). Kayıtlı poz ve eşya silinmez; forma/sevinç çıkınca geri gelir. */
export function sportOf(eq: Equipped): { jersey?: string; goal?: string } | undefined {
  const jersey = jerseyKey(eq.clothes)
  const goal = goalKey(eq.pose)
  return jersey || goal ? { jersey, goal } : undefined
}

export const jerseyCard = (key: string) => `goal/card/${key}.svg`
export const sideJersey = (key: string) => `goal/side/${key}.webp`

/** Taban gövde kırpımı (512 kaynak tuvali): y<325 tam (baş, çene, boyun), 325..365 yalnız boyun x=220..292, altı yok. */
export const GOAL_HEAD_CLIP = 'M0 0H512V325H292V365H220V325H0Z'
export const YILDIZ_HEAD_CLIP = 'M0 0H512V325H290V346H222V325H0Z'
export const GOAL_ARMS_REF = 190

// Kol ağzındaki renk dolgularının açıkta kalan uçları, 512 kaynak tuvali.
const YAMAL_INNER_CLIP = ' M167 326V345H174Q186 342 195 335L198 331V326Z M313 327V334Q321 341 333 346H344V327Z'
const GARMENT_CLIP: Record<string, string> = {
  icardi: 'M0 0H512V512H0Z M73 333V347Q85 346 93 349Q103 351 111 346V333Z' +
    ' M400 333V346Q408 351 418 349Q426 346 439 347V333Z',
  trossard: 'M0 0H512V512H0Z M86 333V351H99Q107 355 113 356Q117 356 121 352V333Z' +
    ' M390 333V352Q395 356 399 357Q405 357 411 352H426V333Z',
  yamal: 'M0 0H512V356H369Q365 360 356 366Q371 373 382 383H512V512H0V383H128Q137 373 150 363Q143 358 139 354H0Z' + YAMAL_INNER_CLIP,
  yildiz: 'M0 0H512V393H457C452 398 450 407 442 413C432 420 421 422 413 424Q411 426 417 427H512V512' +
    'H0V427H89Q95 426 94 424C87 422 74 419 66 412C60 406 58 399 54 393H0Z',
}

// Bu Trossard çizimlerinde omuz çizgisi yamanın alt kenarına kadar çıkar.
const TROSSARD_SHALLOW_CLIP = 'M0 0H512V512H0Z M86 340V350H99Q104 352 109 351Q113 350 117 347V340Z' +
  ' M395 341V347Q400 352 403 352Q407 354 413 352H426V341Z'
const TROSSARD_SHALLOW_SLEEVES = new Set([
  'clothes_chef', 'clothes_denim_jacket', 'clothes_dinosaur', 'clothes_doctor',
  'clothes_dress', 'clothes_firefighter', 'clothes_knight', 'clothes_knit_sweater',
  'clothes_pajama', 'clothes_pirate', 'clothes_plaid_shirt', 'clothes_princess',
  'clothes_raincoat', 'clothes_superhero', 'clothes_vest', 'clothes_winter_coat',
])

// Bu kol ağızlarının alt kenarında ortak çizimin dışa dönen uçları kalır.
const TROSSARD_LOWER_CLIP = ' M0 419V448H129Q123 445 116 443Q105 441 102 436Q100 427 94 419Z' +
  ' M413 419Q407 427 404 436Q401 441 390 443Q383 445 377 448H512V419Z'
const TROSSARD_HOOKED_SLEEVES = new Set([
  'clothes_astronaut', 'clothes_blazer', 'clothes_collared_sweater', 'clothes_hoodie', 'clothes_tracksuit',
])

// Kolun alt kenarı dirsekten koltuk altına döner, özgün manşet üst kenarı yerinde kalır.
const TROSSARD_LEFT_HEM = '142 442C133 430 116 432 110 407'
const TROSSARD_RIGHT_HEM = '399 408C395 431 380 433 370 442'
const TROSSARD_SHORT_SLEEVE_CLIP = ` M0 407V448H145L${TROSSARD_LEFT_HEM}Z M${TROSSARD_RIGHT_HEM}L367 448H512V408Z`
const TROSSARD_SHORT_SLEEVE_HEM = `M${TROSSARD_LEFT_HEM} M${TROSSARD_RIGHT_HEM}`
const TROSSARD_SHORT_SLEEVES = new Set([
  'clothes_football', 'clothes_overalls', 'clothes_striped_tee',
])

// Yamal'da y=362 ve y=368 için sol ve sağ omuzun dış çizgileri.
const YAMAL_SLEEVE_EDGES: Record<string, [number, number, number, number]> = {
  clothes_chef: [142, 139, 147, 143],
  clothes_denim_jacket: [139, 136, 146, 141],
  clothes_dinosaur: [138, 135, 146, 141],
  clothes_doctor: [137, 132, 143, 139],
  clothes_knit_sweater: [137, 133, 145, 141],
  clothes_raincoat: [138, 137, 146, 143],
  clothes_superhero: [137, 135, 147, 143],
  clothes_vest: [137, 135, 145, 141],
}
function yamalClip([left, leftEnd, right, rightEnd]: [number, number, number, number]) {
  return `M0 0H512V356H376Q${512 - right} 359 ${512 - right} 362` +
    `Q${512 - right} 365 ${512 - rightEnd} 368L382 372H512V512H0V372H123` +
    `L${leftEnd} 368Q${left} 365 ${left} 362Q${left} 358 130 354H0Z` + YAMAL_INNER_CLIP
}

// Yıldız'ın dar kol çizimlerinde dolgu ile özgün kol ucu daha erken ayrılır.
const YILDIZ_NARROW_CLIP = 'M0 0H512V391H442C438 398 432 405 423 410Q405 418 391 426H512V512' +
  'H0V425H108Q111 423 110 421Q103 415 91 409C80 403 76 396 70 391H0Z'
const YILDIZ_NARROW_SLEEVES = new Set([
  'clothes_chef', 'clothes_dress', 'clothes_firefighter', 'clothes_pajama',
  'clothes_pirate', 'clothes_plaid_shirt', 'clothes_superhero', 'clothes_vest',
])

// Formanın içine işlenmiş kumaş önkolun üstte kalan iki ince şeridi.
const YILDIZ_JERSEY_CLIP = 'M0 0H512V512H0Z M100 327V343H138L159 333V327Z M354 327V335L374 343H414V327Z'

type GoalGarment = Pick<Part, 'src' | 'mask' | 'ref'>
type GarmentDye = Pick<Part, 'color' | 'metallic'>
const GARMENTS: Record<string, Record<string, GoalGarment>> = clothes

/** Pozun kendi kıyafet çizimi, boyun dolgusu ve tene boyanan kolları. */
export function goalBody(goal: string, clothesId: string | undefined, skin: string | undefined, dye?: GarmentDye): { garment: Part; arms: Part; neck: Part } {
  const jersey = jerseyKey(clothesId)
  const tinted = (file: string): Part => {
    const src = `goal/${goal}/${file}.webp`
    return skin ? { src, color: skin, ref: GOAL_ARMS_REF } : { src }
  }
  const art = GARMENTS[goal][clothesId ?? 'clothes_tshirt'] ?? GARMENTS[goal].clothes_tshirt
  // Yıldız'ın önkolları, saç ve şal katmanlarının önündeki ellerle aynı çizimdedir.
  const bareArms = goal === 'yildiz'
  const garment = art.mask && dye?.color ? { ...art, ...dye } : { src: art.src }
  // Temel tişört kendi yumuşak birleşim çizgisini içerir.
  let sourceClip = art === GARMENTS[goal].clothes_tshirt ? undefined : GARMENT_CLIP[goal]
  if (clothesId && goal === 'yamal' && YAMAL_SLEEVE_EDGES[clothesId]) {
    sourceClip = yamalClip(YAMAL_SLEEVE_EDGES[clothesId])
  }
  if (goal === 'yamal' && clothesId === 'clothes_knight') {
    sourceClip = 'M0 0H512V512H0Z' + YAMAL_INNER_CLIP
  }
  if (clothesId && goal === 'trossard' && TROSSARD_SHALLOW_SLEEVES.has(clothesId)) {
    sourceClip = TROSSARD_SHALLOW_CLIP
  }
  if (goal === 'trossard' && sourceClip && clothesId && TROSSARD_HOOKED_SLEEVES.has(clothesId)) {
    sourceClip += TROSSARD_LOWER_CLIP
  }
  const shortSleeves = goal === 'trossard' && clothesId && TROSSARD_SHORT_SLEEVES.has(clothesId)
  if (sourceClip && shortSleeves) {
    sourceClip += TROSSARD_SHORT_SLEEVE_CLIP
  }
  if (clothesId && bareArms && YILDIZ_NARROW_SLEEVES.has(clothesId)) {
    sourceClip = YILDIZ_NARROW_CLIP
  }
  const jerseyPart = jersey ? { src: `goal/${goal}/${jersey}.webp`, ...(bareArms && { sourceClip: YILDIZ_JERSEY_CLIP }) } : undefined
  return {
    garment: jerseyPart ?? (sourceClip ? {
      ...garment, sourceClip, ...(shortSleeves && { sourceHem: TROSSARD_SHORT_SLEEVE_HEM }),
    } : garment),
    arms: tinted(bareArms ? 'arms_ten' : 'arms'),
    neck: tinted(bareArms && !jersey ? 'neck_star' : 'neck'),
  }
}
