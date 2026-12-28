import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../data/api'
import type { SocialRequest, SocialState } from './socialTypes'
import { notEnoughMangalaStars } from './mangalaStake'

// A visible app opening or a real interaction counts. Polling, a forgotten
// tab and teacher preview must never keep an account active.
export function usePresence(token: string | null, onExpired: () => void) {
  useEffect(() => {
    if (!token) return
    let mounted = true
    let last = -Infinity
    function touch() {
      const now = performance.now()
      if (!token || document.hidden || now - last < 60_000) return
      last = now
      void api.social(token, { action: 'touch' }).catch(e => {
        if (mounted && e instanceof Error && e.message === 'OTURUM_YOK') onExpired()
      })
    }
    const initial = setTimeout(touch, 0)
    window.addEventListener('pointerdown', touch, { passive: true })
    window.addEventListener('keydown', touch)
    document.addEventListener('visibilitychange', touch)
    return () => {
      mounted = false
      clearTimeout(initial)
      window.removeEventListener('pointerdown', touch)
      window.removeEventListener('keydown', touch)
      document.removeEventListener('visibilitychange', touch)
    }
  }, [token, onExpired])
}

const messages: Record<string, string> = {
  ARKADAS_YOK: 'Bu arkadaşına şu anda davet gönderemiyorsun.',
  OYUN_MESGUL: 'Birinizin zaten daveti ya da oyunu var.',
  DAVET_BEKLE: 'Biraz bekle. Aynı arkadaşına iki dakika sonra tekrar davet gönderebilirsin.',
  OYUN_YOK: 'Bu davet ya da oyun artık açık değil.',
  SIRA_SENDE_DEGIL: 'Şimdi sıra arkadaşında.',
  HAMLE_GECERSIZ: 'Kendi sırandan taş olan bir kuyu seç.',
  OYUN_GUNCELLENDI: 'Tahta değişti. Yeni hamleye bak.',
  YILDIZ_YETERSIZ: notEnoughMangalaStars,
  OYUN_BASLAYAMADI: 'Oyun şu anda başlayamadı. Daha sonra tekrar dene.',
  DEMO_DEPOLAMA: 'Deneme oyunu için tarayıcıda yeterli yer yok. Depolama alanını kontrol et.',
  GUNCELLE: 'Mangala’nın durumu değişti. Yenileyip tekrar dene.',
}

export function useSocial(token: string | null, locked: boolean, onBalance: (n: number) => void, onExpired: () => void) {
  const [data, setData] = useState<SocialState | null>(null)
  const [busy, setBusy] = useState(false)
  const [lastMove, setLastMove] = useState<Extract<SocialRequest, { action: 'move' }>>()
  const [failure, setFailure] = useState<{ message: string; game?: string }>()
  const [offline, setOffline] = useState(false)
  const live = useRef(false)
  const reading = useRef(false)
  const saving = useRef(false)
  const rev = useRef(0)
  const receive = useCallback((d: SocialState) => {
    setData(d)
    // Son hamleyle zaman aşımı çakışırsa kesin iade, o maçın geçici hatasını kaldırır.
    // Yeni davette daha önce kapanan maçın hatasını gösterme.
    if (d.expired_game || d.game) setFailure(prev => {
      if (prev?.game && (prev.game === d.expired_game || (d.game && d.game.id !== prev.game))) return undefined
      return prev
    })
    onBalance(d.stars)
    setOffline(false)
  }, [onBalance])

  const expire = useCallback(() => {
    live.current = false
    ++rev.current
    setData(null)
    onExpired()
  }, [onExpired])

  const refresh = useCallback(async () => {
    if (!token || locked || reading.current || saving.current || document.hidden) return
    const id = ++rev.current
    reading.current = true
    try {
      const next = await api.social(token, { action: 'state' })
      if (live.current && rev.current === id) receive(next)
    } catch (e) {
      if (!live.current || rev.current !== id) return
      if (e instanceof Error && e.message === 'OTURUM_YOK') expire()
      else setOffline(true)
    } finally {
      reading.current = false
    }
  }, [token, locked, receive, expire])

  const status = data?.game?.status
  useEffect(() => {
    live.current = true
    const first = setTimeout(refresh, 0)
    const timer = setInterval(refresh, status === 'playing' ? 3000 : status === 'pending' ? 5000 : 15000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      live.current = false
      clearTimeout(first)
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [refresh, status])

  async function act(req: SocialRequest) {
    if (!token || locked || saving.current) return false
    ++rev.current
    saving.current = true
    setBusy(true)
    setFailure(undefined)
    try {
      const next = await api.social(token, req)
      if (!live.current) return false
      if (req.action === 'move' && next.game?.id === req.game && next.game.version === req.version + 1) {
        setLastMove(req)
      }
      receive(next)
      return true
    } catch (e) {
      if (!live.current) return false
      const code = e instanceof Error ? e.message : ''
      if (code === 'OTURUM_YOK') {
        expire()
        return false
      }
      setFailure({
        message: messages[code] ?? 'Sonucu kontrol edemedik. Bağlantını kontrol edip yenile.',
        game: 'game' in req ? req.game : undefined,
      })
      return false
    } finally {
      saving.current = false
      setBusy(false)
      if (live.current) void refresh()
    }
  }
  const confirmedPit = lastMove && data?.game?.id === lastMove.game && data.game.version === lastMove.version + 1
    ? lastMove.pit : undefined
  return { data, busy, offline, confirmedPit, error: failure?.message ?? '', act, refresh, clear: () => setFailure(undefined) }
}
export type Social = ReturnType<typeof useSocial>
