// Cinsiyet yalnız iki şeyi belirler: takılmamış yuvaların başlangıç havuzu ve dükkânda öneri sırası.
// Dükkânda ayrıca Kız/Erkek/Unisex filtresi var. Hiçbir eşyayı kilitlemez (Tümü her zaman açık), gövde çizimi ortaktır. Cinsiyeti boş (eski) kayıt Avatar.tsx'teki DEF'i kullanır, görünümü değişmez.
import type { Gender, Slot } from '../data/types'

/** Takılmamış yuvaların başlangıç havuzları. Listede olmayan yuva ortak DEF'ten gelir. */
export const GENDER_DEFAULTS: Record<Gender, Partial<Record<Slot, string[]>>> = {
  kiz: {
    hair: ['hair_ponytail', 'hair_straight_long', 'hair_bob', 'hair_bun', 'hair_braids'],
    ccolor: ['ccolor_red', 'ccolor_white', 'ccolor_blue', 'ccolor_navy'],
    brow: ['brow_soft', 'brow_expression'],
    eshape: ['eshape_expression', 'eshape_sparkle', 'eshape_almond', 'eshape_gentle', 'eshape_plain_gentle'],
    cheek: ['cheek_none', 'cheek_blush', 'cheek_blush', 'cheek_both', 'cheek_freckles'],
  },
  erkek: {
    hair: ['hair_short', 'hair_side_part', 'hair_short', 'hair_side_part', 'hair_curly', 'hair_afro', 'hair_buzz', 'hair_fringe', 'hair_messy'],
    ccolor: ['ccolor_blue', 'ccolor_navy', 'ccolor_gray', 'ccolor_black', 'ccolor_red'],
    brow: ['brow_straight', 'brow_bold', 'brow_thick_flat', 'brow_angled'],
    eshape: ['eshape_plain', 'eshape_plain_almond', 'eshape_sharp', 'eshape_small', 'eshape_plain_gentle'],
    cheek: ['cheek_none'], // erkekte otomatik çil/allık yok (4 Ara 2026); isteyen dükkândan takar
  },
}

// "Sana önerilenler": id ya da id öneki. Yalnız sıralamayı öne alır.
const RECOMMENDED: Record<Gender, string[]> = {
  kiz: [
    'hair_ponytail', 'hair_straight_long', 'hair_bob', 'hair_bun', 'hair_braids', 'hair_space_buns', 'hair_wavy_long', 'hair_bangs_long', 'hair_headscarf',
    'hair_pigtails', 'hair_half_up', 'hair_curly_long', 'hair_wavy_medium',
    'hat_pom_', 'hat_cat_', 'hat_bear_pink', 'hat_bucket_pink', 'hat_crown',
    'hat_bow_band_', 'hat_flower_crown', 'hat_straw_', 'hat_bunny_', 'hat_party_', 'hat_beret_',
    'glasses_heart_', 'glasses_star_', 'glasses_round_',
    'clothes_overalls', 'clothes_striped_tee', 'clothes_collared_sweater', 'clothes_winter_coat', 'clothes_doctor',
    'clothes_daisy', 'clothes_dress', 'clothes_princess', 'clothes_knit_sweater', 'clothes_raincoat', 'clothes_pajama', 'clothes_chef',
    'ccolor_pink', 'ccolor_fuchsia', 'ccolor_purple', 'ccolor_mint', 'ccolor_lemon', 'ccolor_sky',
    'held_flower', 'held_book', 'held_kite',
    'eshape_sparkle', 'eshape_upturned', 'eshape_gentle', 'eshape_almond', 'brow_soft', 'cheek_blush', 'cheek_both',
  ],
  erkek: [
    'hair_short', 'hair_side_part', 'hair_spiky', 'hair_afro',
    'hair_buzz', 'hair_fringe', 'hair_quiff', 'hair_mohawk', 'hair_messy', 'hair_wavy_medium',
    'hat_cap_', 'hat_cowboy_', 'hat_pirate', 'hat_pilot', 'hat_wizard_', 'hat_earflap_',
    'hat_beret_', 'hat_fire', 'hat_viking', 'hat_bike_', 'hat_sailor', 'hat_grad_',
    'glasses_aviator_', 'glasses_sunglasses_', 'glasses_square_', 'glasses_eyepatch',
    'clothes_jersey_', 'pose_goal_', // takım formaları ve gol sevinçleri: yalnız öneri, kız da alabilir
    'clothes_rally', 'clothes_cosmos', 'clothes_football', 'clothes_tracksuit', 'clothes_astronaut', 'clothes_knight', 'clothes_superhero', 'clothes_dinosaur',
    'clothes_denim_jacket', 'clothes_plaid_shirt', 'clothes_vest', 'clothes_firefighter', 'clothes_pirate', 'clothes_chef',
    'ccolor_navy', 'ccolor_black', 'ccolor_green', 'ccolor_orange', 'ccolor_sky',
    'held_football', 'held_toycar', 'held_kite',
    'eshape_plain', 'eshape_plain_almond', 'eshape_sharp', 'eshape_bold', 'eshape_small',
    'eshape_plain_gentle', 'eshape_plain_sparkle', 'eshape_plain_upturned',
    'brow_straight', 'brow_bold', 'brow_angled', 'brow_thick_flat', 'brow_scar',
    'mouth_grin', 'mouth_confident', 'cheek_bandaid', 'cheek_dirt',
  ],
}

export function isRecommended(id: string, gender?: Gender | null): boolean {
  if (!gender) return false
  return (RECOMMENDED[gender] ?? []).some((r) => (r.endsWith('_') ? id.startsWith(r) : id === r || (r === 'eshape_plain' && id.startsWith(r))))
}

export const GENDER_LABEL: Record<Gender, string> = { kiz: 'Kız', erkek: 'Erkek' }

export type Audience = Gender | 'unisex'
export type ShopFilter = Audience | 'all'
export const SHOP_FILTERS: { value: ShopFilter; label: string }[] = [
  { value: 'kiz', label: 'Kız' }, { value: 'erkek', label: 'Erkek' }, { value: 'unisex', label: 'Ortak' }, { value: 'all', label: 'Tümü' },
]

// Dükkân filtresi. Öneri listesinden (RECOMMENDED) ayrıdır: orası yalnız sıralar, burada yazmayan her şey unisex.
// Renkler, hayvanlar, meslekler, yüz, ten ve arka planlar bilerek listede yok. "_" ile biten önek; renk çeşitleri birlikte kalır.
const AUDIENCE: Record<Gender, string[]> = {
  kiz: [
    'hair_ponytail', 'hair_straight_long', 'hair_bob', 'hair_bun', 'hair_braids', 'hair_space_buns', 'hair_wavy_long',
    'hair_bangs_long', 'hair_headscarf', 'hair_pigtails', 'hair_half_up', 'hair_curly_long',
    'hat_bow_band_', 'hat_flower_crown', 'glasses_heart_', 'clothes_dress', 'clothes_princess', 'held_flower',
  ],
  erkek: [
    'hair_short', 'hair_side_part', 'hair_spiky', 'hair_buzz', 'hair_fringe', 'hair_quiff', 'hair_mohawk', 'hair_messy',
    'clothes_football', 'clothes_jersey_', 'pose_goal_', 'held_football', 'held_toycar',
  ],
}

export function audienceOf(id: string): Audience {
  const matches = (g: Gender) => AUDIENCE[g].some((r) => (r.endsWith('_') ? id.startsWith(r) : id === r))
  return matches('kiz') ? 'kiz' : matches('erkek') ? 'erkek' : 'unisex'
}

/** Kız ve Erkek kendi grubunu ortaklarla birlikte gösterir; Unisex yalnız ortakları. */
export function inFilter(id: string, filter: ShopFilter): boolean {
  const audience = audienceOf(id)
  return filter === 'all' || audience === 'unisex' || audience === filter
}

export const defaultFilter = (gender?: Gender | null): ShopFilter => gender ?? 'all'
