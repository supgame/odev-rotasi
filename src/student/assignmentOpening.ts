export const RETRY = 15_000
const MAX_RETRY = 120_000

/**
 * Saat gelince check'i çağırır. Beklerken istek atmaz, saate dakikada bir bakar; uyku ve uzun süre bu yüzden sorun olmaz.
 * Ödev hâlâ açılmadıysa (cihazın saati ileri olabilir) aralığı ikiye katlayarak (en çok 120 sn) yeniden dener.
 */
export function whenOpen(at: number, ready: () => boolean, check: () => void, once = false) {
  let next = at
  let last = -Infinity
  let wait = RETRY
  let timer: ReturnType<typeof setTimeout> | undefined
  function tick() {
    clearTimeout(timer)
    let delay = next - Date.now()
    if (delay <= 0) {
      if (!ready()) delay = 5_000
      else {
        last = Date.now()
        check()
        if (once) { stop(); return }
        next = last + wait
        delay = wait
        wait = Math.min(wait * 2, MAX_RETRY)
      }
    }
    timer = setTimeout(tick, Math.min(delay, 60_000))
  }
  function back() {
    const now = Date.now()
    if (now >= at && now - last >= RETRY) next = Math.min(next, now)
    tick()
  }
  function stop() {
    clearTimeout(timer)
    window.removeEventListener('focus', back)
    window.removeEventListener('pageshow', back)
    document.removeEventListener('visibilitychange', back)
  }
  window.addEventListener('focus', back)
  window.addEventListener('pageshow', back)
  document.addEventListener('visibilitychange', back)
  tick()
  return stop
}

export type Opening = { id: string; at: string }

/** Saat isteği başarısızsa (undefined) aynı öğrencinin son bildiği saat kalır; kesin yok (null) ya da açık ödev siler. */
export function rememberOpening(last: Opening | null, id: string, open: boolean, next: string | null | undefined): Opening | null {
  if (open || next === null) return null
  if (next !== undefined) return { id, at: next }
  return last?.id === id ? last : null
}

/** Süren okuma varken yenisini başlatmaz; isteyen aynı okumayı bekler. */
export function single(load: () => Promise<void>) {
  let running: Promise<void> | null = null
  const run = () => running ??= Promise.resolve(load()).finally(() => { running = null })
  return Object.assign(run, { busy: () => !!running })
}

/** Zamanlayıcıların kullandığı güncel kilit ve okuma; HomeScreen her çizimden sonra update ile yeniler. */
export function openingReader() {
  let locked = false
  let load: () => Promise<void> = async () => {}
  const retry = single(() => load())
  return {
    update(nextLocked: boolean, nextLoad: () => Promise<void>) { locked = nextLocked; load = nextLoad },
    retry,
    idle: () => !document.hidden && !locked && !retry.busy(),
  }
}
