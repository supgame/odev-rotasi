export const ICE_PRIZES = [
  { rank: 1, metal: 'Altın', stars: 6 },
  { rank: 2, metal: 'Gümüş', stars: 4 },
  { rank: 3, metal: 'Bronz', stars: 2 },
] as const

export function prizeName(rank: number): string {
  const prize = ICE_PRIZES.find((item) => item.rank === rank)
  return prize ? `${prize.metal} kupa ve ${prize.stars} yıldız` : ''
}

export function prizeStars(rank: number): number {
  return ICE_PRIZES.find((item) => item.rank === rank)?.stars ?? 0
}
