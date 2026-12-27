import { mateData } from './mateData.ts'
import { mateIndex } from './mateIndex.ts'
import { kingMoves, visitMoves } from './mateMoves.ts'

type Heavy = 'r' | 'q'

const stateCount = 64 ** 3 * 2
const draw = 127
const pending = 128
export const boardKey = (king: number, piece: number, lone: number, attack: boolean) =>
  (king << 13) | (piece << 7) | (lone << 1) | Number(attack)

// Bir konuma üçüncü kez girersek oyun biter. Böyle konumları beraberlik
// olarak işaretleyip yalnızca bunlardan etkilenen mat sürelerini uzat.
// İlk kez görülen konumlar ek geçmiş gerektirmez. Kazanan en kısa
// stratejide mat uzaklığı, rakibin her cevabı dahil, her turda azalır.
// Tahtayı çevirmek mat uzaklığını korur ama gerçek bir tekrar oluşturmaz.
export function mateDistances(type: Heavy, blocked: number[], horizon: number): (key: number) => number {
  const limit = Math.max(0, Math.min(100, Math.floor(horizon)))
  function base(key: number) {
    const index = mateIndex(type, key >> 13, (key >> 7) & 63, (key >> 1) & 63, Boolean(key & 1))
    const mark = mateData.charCodeAt(index)
    const distance = mark >= 65 && mark <= 90 ? mark - 55 : mark >= 48 && mark <= 57 ? mark - 48 : draw
    return distance <= limit ? distance : draw
  }

  const seeds = blocked.filter(key => {
    const distance = base(key)
    return distance !== 0 && distance !== draw
  })
  if (!seeds.length) return key => {
    const distance = base(key)
    return distance === draw ? Infinity : distance
  }

  // Sıfır, ana tablonun hâlâ geçerli olduğunu söyler. En üst bit
  // işlenmeyi bekleyenleri, alt yedi bit yeni uzaklık + 1 değerini taşır.
  const changed = new Uint8Array(stateCount)
  const buckets: number[][] = Array.from({ length: limit + 1 }, () => [])
  function value(key: number) {
    const stored = changed[key] & (pending - 1)
    if (stored === draw) return draw
    return stored ? stored - 1 : base(key)
  }

  // Hesap başlamadan önce bütün tekrarları birlikte uygula.
  for (const key of seeds) changed[key] = draw
  for (const key of seeds) touchPredecessors(key, base(key))

  // A change at d can invalidate a predecessor only at a larger current distance.
  // Requeue an increased distance only if a later child change invalidates it again.
  for (let distance = 1; distance <= limit; distance++) {
    for (const key of buckets[distance]) {
      changed[key] &= pending - 1
      const attack = Boolean(key & 1)
      let candidate = attack ? draw : 0
      visitMoves(type, key >> 13, (key >> 7) & 63, (key >> 1) & 63, attack,
        (_from, _to, king, piece, lone) => {
          const child = piece === null ? draw : value(boardKey(king, piece, lone, !attack))
          candidate = attack ? Math.min(candidate, child) : Math.max(candidate, child)
        })
      const next = candidate >= limit ? draw : candidate + 1
      if (next > distance) {
        changed[key] = next === draw ? draw : next + 1
        touchPredecessors(key, distance)
      }
    }
    buckets[distance].length = 0
  }
  return key => {
    const distance = value(key)
    return distance === draw ? Infinity : distance
  }

  function touchPredecessors(key: number, before: number) {
    const king = key >> 13
    const piece = (key >> 7) & 63
    const lone = (key >> 1) & 63
    if (key & 1) {
      // Son hamle tek şaha aitse geldiği komşu kare tehditte olabilir.
      for (const from of kingMoves[lone]) enqueue(boardKey(king, piece, from, false), before, false)
    } else {
      // Şah ve ağır taşın hareketleri tersinirdir. Geçersiz kaynaklar elenir.
      visitMoves(type, king, piece, lone, true, (_from, _to, prevKing, prevPiece, prevLone) => {
        if (prevPiece !== null) enqueue(boardKey(prevKing, prevPiece, prevLone, true), before, true)
      })
    }
  }

  function enqueue(key: number, before: number, attack: boolean) {
    // Saldıranda yalnız en kısa yollardan biri uzadıysa yeniden hesapla.
    // Savunanda her çıkış önemli. Öncekiler artan uzaklıkla işlenir.
    if (changed[key] & pending) return
    const distance = value(key)
    if (distance === draw || distance === 0 || (attack && distance !== before + 1)) return
    changed[key] |= pending
    buckets[distance].push(key)
  }
}
