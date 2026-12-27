import { useLayoutEffect, useRef, useState } from 'react'
import type { StudentHome } from '../data/types'
import { useStudentPreview } from '../student/previewContext'
import { Mark } from './Symbol'
import type ChessClub from './ChessClub'
import './entrance.css'

// Tahta, taş çizimleri ve motor ilk oyun açılışına kadar ödev paketine girmez.
export function ChessEntrance({ me, token, locked }: { me: StudentHome['me']; token: string; locked: boolean }) {
  const preview = useStudentPreview(token)
  const [Club, setClub] = useState<typeof ChessClub | null>(null)
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const trigger = useRef<HTMLButtonElement>(null)
  const ready = useRef<typeof ChessClub | null>(null)
  const pending = useRef<AbortController | null>(null)
  function cancelPendingOpen() {
    pending.current?.abort()
  }
  useLayoutEffect(() => {
    if (locked) cancelPendingOpen()
  }, [locked])
  useLayoutEffect(() => () => pending.current?.abort(), [])

  async function open() {
    const button = trigger.current
    if (locked || state === 'loading' || pending.current || !button) return
    const cached = ready.current
    if (cached) {
      setClub(() => cached)
      return
    }
    const request = new AbortController()
    const doc = button.ownerDocument
    // Dokunma ve bazı fare tıklamaları düğmeye odak vermeyebilir.
    const initialFocus = doc.activeElement
    pending.current = request
    const watch = { capture: true, signal: request.signal }
    const cancelAway = (event: Event) => {
      if (!event.composedPath().includes(button)) request.abort()
    }
    doc.addEventListener('focusin', cancelAway, watch)
    doc.addEventListener('click', cancelAway, watch)
    let visibility = doc.visibilityState
    doc.addEventListener('visibilitychange', () => {
      if (visibility !== 'hidden' && doc.visibilityState === 'hidden') request.abort()
      visibility = doc.visibilityState
    }, watch)
    setState('loading')
    try {
      const { default: Game } = await import('./ChessClub')
      ready.current = Game
      if (!request.signal.aborted && button.isConnected && (doc.activeElement === button || doc.activeElement === initialFocus)) {
        setClub(() => Game)
      }
      setState('idle')
    } catch {
      setState('error')
    } finally {
      request.abort()
      pending.current = null
    }
  }
  function close() {
    setClub(null)
    trigger.current?.focus({ preventScroll: true })
  }
  return <>
    <section aria-labelledby="chess-entrance-title" className="or-chess-entrance">
      <img src={`${import.meta.env?.BASE_URL ?? '/'}av/chess/club.webp`} alt="" loading="lazy" />
      <div>
        <h2 id="chess-entrance-title">Satranç Kulübü</h2>
        <p>Tek başına ya da aynı cihazda iki kişi oyna.</p>
        <button ref={trigger} type="button" disabled={locked} aria-disabled={state === 'loading' || undefined} aria-haspopup="dialog" onBlur={cancelPendingOpen} onClick={open}>
          {state === 'loading' ? 'Açılıyor…' : state === 'error' ? 'Tekrar dene' : 'Satranç oyna'} <Mark name="next" size={19} />
        </button>
      </div>
    </section>
    {state === 'error' && <p className="or-chess-error" role="alert">Satranç açılmadı. Bağlantını kontrol et.</p>}
    {!!Club && !locked && <Club key={me.id} me={me} preview={preview?.drafts} onClose={close} />}
  </>
}
