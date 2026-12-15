import { SHOP_ITEMS } from './shopItems'
import type { Equipped } from './types'

const items = new Map(SHOP_ITEMS.map(item => [item.id, item]))

/** Gelen eski kartlar dahil, yalnız katalogdaki doğru yuva ve ürün çiftlerini çiz. */
export function isOutfit(value: unknown): value is Equipped {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const parts = Object.entries(value)
  return parts.length > 0 && parts.every(([slot, id]) => typeof id === 'string' && items.get(id)?.slot === slot)
}

/** Sunucudaki gibi, öğretmenin okuyabileceği özet ve sıralamadan bağımsız bir kopya. */
export function outfitMessage(value: unknown) {
  if (!isOutfit(value)) throw new Error('KOMBIN_GECERSIZ')
  const outfit = Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b, 'en')))
  return { outfit, text: 'Kombin: ' + Object.values(outfit).map(id => items.get(id)!.name).join(', ') }
}
