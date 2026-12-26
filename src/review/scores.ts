// Tekrar oyunu skor katmanı. Puanı sunucu (demo modda yerel veritabanı) hesaplar ve yalnız en iyisini tutar.
// Öğretmen denemesi ve oturumsuz ekran hiçbir istek atmaz, hiçbir şey kaydetmez.
import { api } from '../data/api'
import { PREVIEW_TOKEN } from '../student/previewContext'
import type { ReviewRankRow } from '../data/types'

export type RankRow = ReviewRankRow

export const ROUNDS = 6

/** picks: 6 turun sırasıyla orijinal seçenek indeksi (0/1/2), ekrandaki karışık sıra değil. */
export async function saveRound(token: string, assignmentId: string, picks: number[]): Promise<RankRow[]> {
  if (!token || token === PREVIEW_TOKEN) return []
  if (!Array.isArray(picks) || picks.length !== ROUNDS || !Array.from(picks).every(p => p === 0 || p === 1 || p === 2)) throw new Error('CEVAP_GECERSIZ')
  return api.reviewRound(token, assignmentId, [...picks])
}

/** Buzda Gol oyununda bazı turlarda dört seçenek var. Tur sınırını ve anahtarı sunucu da denetler. */
export async function saveStarRound(token: string, assignmentId: string, picks: number[]): Promise<RankRow[]> {
  if (!token || token === PREVIEW_TOKEN || api.mode !== 'canli') return []
  if (!api.starRound) throw new Error('OYUN_YOK')
  if (!Array.isArray(picks) || picks.length !== ROUNDS ||
    !Array.from(picks).every(p => Number.isInteger(p) && p >= 0 && p <= 3)) throw new Error('CEVAP_GECERSIZ')
  const rows = await api.starRound(token, assignmentId, [...picks])
  if (!Array.isArray(rows) || rows.filter(r => r?.mine === true).length !== 1) throw new Error('SIRALAMA_YOK')
  return rows
}

/** Yalnız giriş yapan öğrencinin sınıfı. Sonuç veya yıldız istemciden gönderilmez. */
export async function readIcePrizes(token: string) {
  if (!token || token === PREVIEW_TOKEN || api.mode !== 'canli' || !api.icePrizes) return null
  return api.icePrizes(token)
}
