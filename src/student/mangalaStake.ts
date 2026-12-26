import type { MangalaGame } from './socialTypes'

export const notEnoughMangalaStars = 'Arkadaşınla oynamak için kullanabileceğin en az 2 yıldızın olmalı.'
export const legacyMangalaGame = 'Bu maçta yıldızların değişmez.'
const starsUnchanged = 'Bu maçta yıldızların değişmedi.'
export const heldMangalaStars = 'Bu maç için 2 yıldızın ayrıldı.'

export function mangalaResult(game: MangalaGame, me: string) {
  const won = game.winner === me
  const starsAtStake = game.stake === 2
  if (!game.winner) return {
    title: 'Berabere!',
    detail: starsAtStake ? '2 yıldızın geri döndü.' : starsUnchanged,
  }
  const title = won
    ? starsAtStake ? 'Kazandın! +2 yıldız.' : 'Kazandın!'
    : starsAtStake ? 'Kaybettin. −2 yıldız.' : 'Kaybettin.'
  const reason = game.reason === 'resign' ? (won ? 'Arkadaşın oyundan vazgeçti.' : 'Oyundan vazgeçtin.') : ''
  const detail = starsAtStake ? reason : [reason, starsUnchanged].filter(Boolean).join(' ')
  return { title, detail }
}
