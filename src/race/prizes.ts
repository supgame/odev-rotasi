const podiumStars = [6, 4, 2] as const

export function starsForRank(rank: number): number {
  return podiumStars[rank - 1] ?? 0
}
