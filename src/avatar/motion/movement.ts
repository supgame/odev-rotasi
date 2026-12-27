import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type RefObject } from 'react'

// Görünen sahne kendiliğinden canlanır. Cihaz daha az hareket isterse
// dikkat dağıtabilen göz takibini ve gövde sıçramasını sakinleştir.
const system = typeof window === 'undefined' ? undefined : window.matchMedia?.('(prefers-reduced-motion: reduce)')
function subscribe(listener: () => void) {
  system?.addEventListener?.('change', listener)
  return () => system?.removeEventListener?.('change', listener)
}
const reduced = () => !!system?.matches
const server = () => false
export const useReducedMotion = () => useSyncExternalStore(subscribe, reduced, server)

const watchers = new Map<Element, (value: boolean) => void>()
let observer: IntersectionObserver | undefined
function watch(elem: Element, callback: (value: boolean) => void) {
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) watchers.get(entry.target)?.(entry.isIntersecting)
  })
  watchers.set(elem, callback)
  observer.observe(elem)
  return () => {
    observer?.unobserve(elem)
    watchers.delete(elem)
    if (!watchers.size) {
      observer?.disconnect()
      observer = undefined
    }
  }
}

/** Görüş alanı dışında kalan rafları ve gizli sayfaları çalıştırma. */
export function useVisible<T extends Element>(root: RefObject<T | null>, enabled = true, onHide?: () => void) {
  const [shown, setShown] = useState(false)
  const hide = useEffectEvent(() => onHide?.())
  useEffect(() => {
    const elem = root.current
    if (!elem || !enabled) { hide(); return }
    let visible = typeof IntersectionObserver === 'undefined'
    const update = () => {
      const inside = visible && !document.hidden
      setShown(inside)
      if (!inside) hide()
    }
    const stop = visible ? undefined : watch(elem, inside => { visible = inside; update() })
    document.addEventListener('visibilitychange', update)
    update()
    return () => {
      document.removeEventListener('visibilitychange', update)
      stop?.()
    }
  }, [root, enabled])
  return enabled && shown
}

// Bir dokunuş tek gösteridir. Sekmeye dönüş ve yeni kıyafet
// eski bir tıklamayı tekrarlamaz. En uzun sahne (kâğıt uçak) 1,72 s sürer.
export function useSurprise(active: boolean, trigger: number, look: string) {
  const previous = useRef(trigger)
  const [cue, setCue] = useState<{ look: string; trigger: number }>()
  useEffect(() => {
    const next = trigger > previous.current
    previous.current = trigger
    if (!active || !next) { setCue(undefined); return }
    setCue({ look, trigger })
    const end = window.setTimeout(() => setCue(undefined), 2000)
    return () => window.clearTimeout(end)
  }, [active, trigger, look])
  // Yeni seçim daha ilk karede temiz olmalı. Etki temizliğini bekleme.
  return active && cue?.look === look ? cue.trigger : 0
}
