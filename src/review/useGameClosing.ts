import { useCallback, useSyncExternalStore } from 'react'

// Açık kalan sekmede de aynı anda hem oyun hem tekrar giriş düğmesi kapanır.
// Önizleme ve diğer haftalar için saat kurulmaz. Kayıtta son söz sunucunundur.
export function useGameClosing(closesAt?: string): boolean {
  const end = closesAt ? Date.parse(closesAt) : Infinity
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
