import type { LeagueScore } from './socialTypes'

const istanbul = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
})

export function weekMonday(time: number) {
  const parts = Object.fromEntries(istanbul.formatToParts(time).map(p => [p.type, p.value]))
  const d = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day))
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7)
  return d.toISOString().slice(0, 10)
}

export function rankScores(scores: readonly LeagueScore[]) {
  const sorted = [...scores].sort((a, b) => b.best - a.best)
  let rank = 0
  return sorted.map((s, i) => {
    if (!i || sorted[i - 1].best !== s.best) rank = i + 1
    return { ...s, rank }
  })
}

/** Davete dönerken Enter tuşu yanlışlıkla kabul veya iptal düğmesine gitmesin. */
export function focusGameNotice() {
  const notice = document.getElementById('mangala-notice')
  notice?.scrollIntoView({ block: 'center' })
  notice?.focus({ preventScroll: true })
}
