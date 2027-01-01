import type { CurrentCup } from '../data/types'

export function canPlayWinter(cup: CurrentCup | null, assignmentId: string, grade: number) {
  return !!cup && cup.id === assignmentId && cup.grade === grade && cup.open && cup.entry === 'winter'
}

export type CupReading =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; cups: CurrentCup[] }

const POLL_INTERVAL = 30_000
const isOnline = () => navigator.onLine !== false

export function watchCurrentCups(read: () => Promise<CurrentCup[]>, publish: (result: CupReading) => void) {
  let stopped = false
  let busy = false
  let timer = 0

  async function refresh() {
    if (stopped || busy || document.hidden) return
    if (!isOnline()) {
      publish({ status: 'error' })
      return
    }
    window.clearTimeout(timer)
    busy = true
    let delay = POLL_INTERVAL
    try {
      const cups = await read()
      if (stopped) return
      publish({ status: 'ready', cups })
      const now = Date.now()
      for (const cup of cups) {
        for (const at of [cup.opensAt, cup.closesAt]) {
          const remaining = Date.parse(at) - now
          if (remaining > 0) delay = Math.min(delay, remaining + 500)
        }
      }
    } catch {
      if (!stopped) publish({ status: 'error' })
    } finally {
      busy = false
      if (!stopped && !document.hidden && isOnline()) timer = window.setTimeout(refresh, delay)
    }
  }

  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('focus', refresh)
  window.addEventListener('online', refresh)
  void refresh()

  return {
    refresh,
    stop() {
      stopped = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
    },
  }
}
