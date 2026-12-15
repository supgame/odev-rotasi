// Gol sevinci: takım formaları (Kıyafet yuvası) ve gol pozları (Poz yuvası) dükkânda ayrı satılır.
// Ad ve fiyatlar gelistirme/gol-sevinci/formalar/uret.py F listesi ve poz_pafta.py ile aynı (scripts/futbol-test.mjs denetler).
// Görseller (sözleşme):
//   goal/card/{oyuncu}.svg          ürün kartı
//   goal/side/{oyuncu}.webp         Yanımda: mevcut taban gövdenin üstüne forma (football.webp gibi), 512 şeffaf
//   goal/{poz}/{oyuncu}.webp        gol pozunda hazır takım forması
//   goal/yildiz/jerseys/{oyuncu}.webp  önkol içliği ayrı çizilen Yıldız forması
//   goal/clothes.json              her pozda yeniden çizilmiş kıyafet ve boya maskesi
//   goal/{poz}/neck.webp            yaka içi düz ten dolgusu (ref 190), başın arkasında (uret_boyun.py)
//   goal/{poz}/arms.webp            yalnız kollar (ten), maskesiz boyanır (ref 190), en üstte
//   goal/yildiz/arms_star_v3.webp   üst üste eller ve beyaz içlik; ten ayrı maskeyle boyanır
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

// Kayıt ve sahiplik korunur. Görseli onaylanmamış pozu raf ve sahneye
// vermeyiz. goalKey, eski takılı ürünün çıkarılabilmesi için kimliği tanır.
export const isPausedPose = (id?: string | null) => id === 'pose_goal_yildiz'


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
  const goal = isPausedPose(eq.pose) ? undefined : goalKey(eq.pose)
  return jersey || goal ? { jersey, goal } : undefined
}

export const jerseyCard = (key: string) => `goal/card/${key}.svg`
export const sideJersey = (key: string) => `goal/side/${key}.webp`

/** Taban gövde kırpımı (512 kaynak tuvali): y<325 tam (baş, çene, boyun), 325..365 yalnız boyun x=220..292, altı yok. */
export const GOAL_HEAD_CLIP = 'M0 0H512V325H292V365H220V325H0Z'
export const YILDIZ_HEAD_CLIP = 'M0 0H512V325H290V346H222V325H0Z'
export const GOAL_ARMS_REF = 190

type GoalGarment = Pick<Part, 'src' | 'mask' | 'ref'>
type GarmentDye = Pick<Part, 'color' | 'metallic'>
const GARMENTS: Record<string, Record<string, GoalGarment>> = clothes

/** Pozun kendi kıyafet çizimi, boyun dolgusu ve tene boyanan kolları. */
export function goalBody(goal: string, clothesId: string | undefined, skin: string | undefined, dye?: GarmentDye): { garment: Part; arms: Part; neck: Part } {
  const jersey = jerseyKey(clothesId)
  const tinted = (file: string, mask?: string): Part => {
    const src = `goal/${goal}/${file}.webp`
    return skin ? { src, ...(mask && { mask }), color: skin, ref: GOAL_ARMS_REF } : { src }
  }
  const art = GARMENTS[goal][clothesId ?? 'clothes_tshirt'] ?? GARMENTS[goal].clothes_tshirt
  const jerseyDir = goal === 'yildiz' ? 'yildiz/jerseys' : goal
  const garment = art.mask && dye?.color ? { ...art, ...dye } : { src: art.src }
  return {
    garment: jersey ? { src: `goal/${jerseyDir}/${jersey}.webp` } : garment,
    arms: goal === 'yildiz'
      ? tinted('arms_star_v3', 'goal/yildiz/arms_star_v3_mask.webp')
      : tinted('arms'),
    neck: tinted(goal === 'yildiz' ? 'neck_star' : 'neck'),
  }
}
