import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { IcePrizes } from '../data/types'

const REFRESH_GAP = 5_000
const FIRST_RETRY = 60_000
const CLOCK_CHECK = 15 * 60_000

type ReadPrizes = (token: string) => Promise<IcePrizes | null>
type Settings = { active: boolean; targetClosesAt?: string; onSessionExpired?: () => void }
type Contest = { prizes: IcePrizes | null; closedFor?: number; checkingFor?: number }
const emptyContest: Contest = { prizes: null }
// Yalnız bu haftanın imzası doğrulandıktan sonra gelen kapanışla eşleştir.
// Aynı içerik başka bir tarihte tekrar verilirse kupa şartı ekleme.
const CUP_END = Date.parse('2026-12-28T20:00:00+03:00')
// Ödev imzası ilk yanıttan sonra da gelebilir. Hatalı bir örneği
// o sırada kesin sonuç sayarsak sonraki geçerli saat okunmaz.
function validClock(response: IcePrizes | null) {
  if (!response) return null
  const end = Date.parse(response.closes_at)
  const now = Date.parse(response.server_now)
  return Number.isFinite(end) && Number.isFinite(now) && response.final === (now >= end) ? response : null
}

function missingCup(target: string | undefined, prizes: IcePrizes | null) {
  return !!target && Date.parse(target) === CUP_END && (!prizes ||
    Date.parse(prizes.closes_at) !== CUP_END || !Number.isFinite(Date.parse(prizes.server_now)))
}

export function iceContestStatus(live: boolean, targetClosesAt: string | undefined, current?: Contest) {
  const contest = current ?? emptyContest
  const target = targetClosesAt ? Date.parse(targetClosesAt) : NaN
  const closed = contest.closedFor === target
  const missing = missingCup(targetClosesAt, contest.prizes)
  const checking = live && !!targetClosesAt && !closed && (!current || missing || contest.checkingFor === target)
  const resultsPending = !!contest.prizes && !contest.prizes.final &&
    contest.closedFor === Date.parse(contest.prizes.closes_at)
  return { prizes: missing ? null : contest.prizes, closed, checking, resultsPending }
}

/** Tek oturumun ödül okuması ve sunucudan alınan son zaman örneği. */
export function iceContestReader(token: string, read: ReadPrizes, publish: (contest: Contest) => void) {
  let settings: Settings = { active: false }
  let disposed = false
  let complete = false
  let loading = false
  let timer: number | undefined
  let lastStart = -Infinity
  let nextReadAt = -Infinity
  let emptyReply = false
  let retryDelay = FIRST_RETRY
  let prizes: IcePrizes | null = null
  let clock: { closesAt: number; earliest: number; deadline: number } | undefined
  let initialRetry = 2_000
  let answered = false
  let shown: Contest | undefined

  const available = () => settings.active && !document.hidden && navigator.onLine

  function tick() {
    window.clearTimeout(timer)
    if (disposed) return
    const now = performance.now()
    const closedFor = clock && clock.deadline <= now ? clock.closesAt : undefined
    const checkingFor = clock && clock.earliest <= now && now < clock.deadline ? clock.closesAt : undefined
    if (answered && (!shown || prizes !== shown.prizes || closedFor !== shown.closedFor || checkingFor !== shown.checkingFor)) {
      shown = { prizes, closedFor, checkingFor }
      publish(shown)
    }
    const canRead = available() && !complete && !loading
    const readAt = emptyReply && !settings.targetClosesAt ? Infinity : nextReadAt
    if (canRead && readAt <= now) {
      void refresh()
      return
    }
    // Pasif ekranlar da kapanış bilgisini korur. Ağ okuması yalnız etkin ekranda yapılır.
    const nextBoundary = clock && now < clock.earliest ? clock.earliest : clock?.deadline
    const wakeAt = Math.min(closedFor === undefined ? nextBoundary ?? Infinity : Infinity,
      canRead ? readAt : Infinity)
    if (Number.isFinite(wakeAt)) timer = window.setTimeout(tick, Math.min(wakeAt - now, 2_000_000_000))
  }

  function retryAt(now: number) {
    const at = now + retryDelay
    retryDelay = Math.min(retryDelay * 2, CLOCK_CHECK)
    return at
  }

  async function refresh() {
    const requestedTarget = settings.targetClosesAt
    lastStart = performance.now()
    loading = true
    // İstek sürerken de son geçerli saatin bitişini izlemeye devam et.
    tick()
    try {
      const response = validClock(await read(token))
      if (disposed) return
      const next = missingCup(settings.targetClosesAt, response) ? null : response
      const receivedAt = performance.now()
      answered = true
      prizes = next
      complete = next?.final === true
      emptyReply = next === null
      if (next) {
        const closesAt = Date.parse(next.closes_at)
        const gap = closesAt - Date.parse(next.server_now)
        // Sunucu yanıtı, isteğin başlangıcıyla geliş anı arasında üretir.
        // Olası vade aralıklarının kesişimi ilk ve sonraki gecikmeleri kapsar.
        // En erken anda tekrar girişi durdur, en geç anda oynanan maçı kapat.
        const previous = clock?.closesAt === closesAt ? clock : undefined
        if (Number.isFinite(closesAt) && (complete || Number.isFinite(gap))) {
          const left = complete ? 0 : Math.max(0, gap)
          const deadline = Math.min(previous?.deadline ?? Infinity, receivedAt + left)
          const earliest = Math.min(deadline, Math.max(previous?.earliest ?? -Infinity, lastStart + left))
          clock = { closesAt, earliest, deadline }
        }
        if (!complete) {
          if (clock?.closesAt === closesAt && clock.deadline > receivedAt) {
            retryDelay = FIRST_RETRY
            const crossed = clock.earliest <= receivedAt && (!previous || lastStart < previous.earliest)
            nextReadAt = crossed ? receivedAt : Math.min(clock.deadline, receivedAt + CLOCK_CHECK)
          } else {
            // Vade öncesinde başlayan okuma geç dönerse şimdi kesin sonucu iste.
            // Vade sonrasında başlamış bir okuma da eskiyse kademeli bekle.
            const crossedDuringRead = clock?.closesAt === closesAt && lastStart < clock.deadline &&
              clock.deadline <= receivedAt
            nextReadAt = crossedDuringRead ? receivedAt : retryAt(receivedAt)
          }
        }
      } else {
        retryDelay = FIRST_RETRY
        const newTarget = settings.targetClosesAt && settings.targetClosesAt !== requestedTarget
        nextReadAt = newTarget ? Math.max(receivedAt, lastStart + REFRESH_GAP) : receivedAt + FIRST_RETRY
      }
    } catch (error) {
      if (disposed) return
      emptyReply = false
      if (error instanceof Error && error.message === 'OTURUM_YOK') {
        complete = true
        prizes = null
        clock = undefined
        settings.onSessionExpired?.()
      } else if (!answered) {
        // İlk zaman bilgisi gelmeden maç başlatma. Ödeve dönüş daima açık.
        nextReadAt = performance.now() + initialRetry
        initialRetry = Math.min(initialRetry * 2, FIRST_RETRY)
      } else {
        nextReadAt = retryAt(performance.now())
      }
    } finally {
      loading = false
      tick()
    }
  }

  function wake() {
    if (available() && !complete && !loading && (!emptyReply || settings.targetClosesAt)) {
      // Bağlantı/odak/görünürlük aynı anda değişirse tek okuma yeter.
      nextReadAt = Math.min(nextReadAt, Math.max(performance.now(), lastStart + REFRESH_GAP))
    }
    tick()
  }

  document.addEventListener('visibilitychange', wake)
  window.addEventListener('online', wake)
  window.addEventListener('offline', tick)
  window.addEventListener('focus', wake)
  window.addEventListener('pageshow', wake)
  return {
    update(next: Settings) {
      const resume = !settings.active && next.active
      const changed = next.targetClosesAt !== settings.targetClosesAt
      const newTarget = changed && !!next.targetClosesAt && (emptyReply || (answered && missingCup(next.targetClosesAt, prizes)))
      if (newTarget) complete = false
      settings = next
      // İlk okuma etki kurulumundan sonra başlar. StrictMode prova kurulumu istek atmaz.
      if (resume) {
        window.clearTimeout(timer)
        timer = window.setTimeout(wake, 0)
      } else if (newTarget) {
        wake()
      } else {
        tick()
      }
    },
    stop() {
      disposed = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
      window.removeEventListener('offline', tick)
      window.removeEventListener('focus', wake)
      window.removeEventListener('pageshow', wake)
    },
  }
}

// Kupa tanımlanmayan, farklı tarihli eski eş paketlerde önceki giriş ve
// tekrar kuralını koru. Bu haftanın kupasını cihaz saati hiç kapatamaz.
export function otherMatchEnd(live: boolean, closesAt?: string) {
  const at = closesAt ? Date.parse(closesAt) : NaN
  return live && Number.isFinite(at) && at !== CUP_END ? at : Infinity
}

function useOtherMatchClosing(end: number) {
  const subscribe = useCallback((notify: () => void) => {
    if (!Number.isFinite(end)) return () => {}
    let timer: number
    function check() {
      window.clearTimeout(timer)
      const left = end - Date.now()
      if (left <= 0) notify()
      else timer = window.setTimeout(check, Math.min(left, 2_000_000_000))
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [end])
  return useSyncExternalStore(subscribe, () => Date.now() >= end, () => false)
}

export function useIceContest({ token, read, active, targetClosesAt, onSessionExpired }: Settings & {
  token: string | null
  read: ReadPrizes
}) {
  const reader = useRef<ReturnType<typeof iceContestReader> | null>(null)
  const [snapshot, setSnapshot] = useState<{ token: string; contest: Contest } | null>(null)

  useEffect(() => {
    if (!token) return
    const current = iceContestReader(token, read, contest => setSnapshot({ token, contest }))
    reader.current = current
    return () => {
      reader.current = null
      current.stop()
    }
  }, [token, read])

  useEffect(() => {
    reader.current?.update({ active, targetClosesAt, onSessionExpired })
  }, [token, read, active, targetClosesAt, onSessionExpired])

  const current = token && snapshot?.token === token ? snapshot.contest : undefined
  const status = iceContestStatus(!!token, targetClosesAt, current)
  const otherEnd = otherMatchEnd(!!token, targetClosesAt)
  const otherClosed = useOtherMatchClosing(otherEnd)
  return Number.isFinite(otherEnd) ? { ...status, closed: otherClosed, checking: false } : status
}
