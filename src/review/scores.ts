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
