// Bir alıştırma seçilince yeni bir tahta açılır. Bu konumlar kayıtlı
// maçın hamle dizisine veya 18 görevlik rozet listesine eklenmez.
export type MiniPiece = 'q' | 'r'
export type MiniTarget = 2 | 3
export interface Mini {
  piece: MiniPiece
  target: MiniTarget
}

export const miniPieces = ['q', 'r'] as const
export const miniNames = { q: 'Vezirle mat', r: 'Kaleyle mat' } as const
const starts = {
  q: {
    2: '8/7k/8/4K1Q1/8/8/8/8 w - - 0 1',
    3: '8/8/8/8/8/3K1Q2/1k6/8 w - - 0 1',
  },
  r: {
    2: '6k1/8/5K2/8/8/8/8/R7 w - - 0 1',
    3: '8/8/8/8/3K1R2/8/8/k7 w - - 0 1',
  },
}

export const miniStart = (mini: Mini) => starts[mini.piece][mini.target]
export const nextMini = (mini: Mini): Mini => ({ ...mini, target: mini.target === 2 ? 3 : 2 })

export function miniProgress({ target }: Mini, plies: number) {
  const moves = Math.ceil(plies / 2)
  if (!moves) return `Hedefin ${target} hamlede mat`
  if (moves >= target) return `${moves} hamle yaptın · Oyun sürüyor`
  return `Hedefin ${target} hamlede mat · ${moves} hamle yaptın`
}
