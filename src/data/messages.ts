// Hazır kısa notlar. Sunucuya yalnız kod gider; kod listesi 0031_sinif_mesajlari.sql ile aynı olmalı (scripts/mesaj-test.mjs denetler).
export const QUICK_NOTES = {
  merhaba: 'Merhaba! Nasılsın?',
  tebrik: 'Tebrikler, harikasın!',
  tesekkur: 'Teşekkür ederim!',
  oyun: 'Teneffüste oynayalım mı?',
  olur: 'Olur, çok sevinirim!',
  gorunum: 'Görünümün çok güzel!',
  gecmis_olsun: 'Geçmiş olsun!',
  iyi_ki: 'İyi ki arkadaşımsın!',
} as const
export type QuickNote = keyof typeof QUICK_NOTES

export const MESSAGE_MAX_BYTES = 65536

export function cleanMessage(text: string) {
  const normalized = text.replace(/\r\n?/g, '\n')
  const blank = (char: string) => char === ' ' || char === '\t' || char === '\n'
  let start = 0
  let end = normalized.length
  while (start < end && blank(normalized[start])) start++
  while (end > start && blank(normalized[end - 1])) end--
  return normalized.slice(start, end)
}
export const invalidMessageText = (text: string) => !text || /\p{Cc}/u.test(text.replace(/[\t\n]/g, ''))
export const isQuickNote = (note: unknown): note is QuickNote => typeof note === 'string' && Object.hasOwn(QUICK_NOTES, note)
