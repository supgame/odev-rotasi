import { useEffect, useRef, useState } from 'react'
import { raceClock, extendsAnswers, type Action, type RaceClient, type RaceState } from './model'

function restore(key: string | undefined, current: RaceState): number[] {
  if (key) try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (Array.isArray(saved?.answers) && JSON.stringify(saved.questions) === JSON.stringify(current.questions) &&
        extendsAnswers(saved.answers, current.answers)) return saved.answers
  } catch { /* Sekme depolaması kapalı olabilir. */ }
  return current.answers
}

function remember(key: string | undefined, data?: RaceState) {
  if (!key) return
  try {
    if (data) sessionStorage.setItem(key, JSON.stringify({ answers: data.answers, questions: data.questions }))
    else sessionStorage.removeItem(key)
  } catch { /* Sunucuya kayıt yine sürer. */ }
}

export function useRace(client: RaceClient) {
  const [data, setData] = useState<RaceState | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(300)
  const [busy, setBusy] = useState(true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const control = useRef<{ send: (action: Action) => void; enter: (index: number, n: number) => void } | null>(null)

  useEffect(() => {
    let alive = true, flight: Action | null = null, latest = 0, confirmed = 0
    let value: RaceState | undefined
    let deadline = 0, lastRead = 0, retryAt = 0
    const clock = raceClock()
    const key = client.draftKey
    const waiting = () => value?.state === 'playing' && value.answers.length > confirmed
    // Birikmiş yanıtları tek istekle ilet. Cevap beklenirken sıradaki işlem çözülebilir.
    async function send(action: Action, manual = false) {
      if (!alive) return
      // Her yeni yanıt bütün diziyi taşır. Geciken okuma ve önceki kaydın
      // dönüşü son yanıtı bekletmemeli, yeni durumu da geri almamalı.
      if (flight && (action === 'read' || flight === 'start')) {
        if (manual) setBusy(true)
        return
      }
      const requestId = ++latest
      const sentAt = performance.now()
      const op = waiting() ? 'save' : action
      flight = op
      if (manual || op === 'start' || !value) setBusy(true)
      lastRead = sentAt
      try {
        const result = await client.request(op, op === 'save' ? value!.answers : [])
        if (!alive || requestId !== latest) return
        const now = performance.now()
        deadline = clock(result, now)
        confirmed = result.answers.length
        let conflict = false
        if (result.state === 'playing') {
          const local = value?.state === 'playing' ? value.answers : restore(key, result)
          if (extendsAnswers(local, result.answers)) result.answers = local
          else if (!extendsAnswers(result.answers, local)) conflict = true
        }
        value = result
        setData(value)
        setPending(waiting())
        if (!waiting()) remember(key)
        setSecondsLeft(value.state === 'playing' ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0)
        setError(conflict ? 'Diğer ekranda verilen cevaplar kaydedildi. Buradan devam edebilirsin.' : '')
        // İlk yanıt çok geciktiyse ölçümü kısa sürede iyileştir.
        if (result.state === 'playing' && now - sentAt > 1000) lastRead = now - 12_000
        retryAt = 0
      } catch (e) {
        if (!alive || requestId !== latest) return
        const expired = e instanceof Error && /OTURUM_YOK|YETKISIZ/.test(e.message)
        setError(expired ? 'Oturumunu kontrol et. Çıkıp yeniden giriş yap.' : waiting()
          ? 'Cevapların gönderilemedi. Süre dolmadan bağlanırsan yeniden göndereceğiz.'
          : 'Bağlantı kurulamadı. Yeniden dene.')
        retryAt = performance.now() + (expired ? 30_000 : 2500)
      } finally {
        if (requestId === latest) {
          flight = null
          if (alive) setBusy(false)
        }
      }
      if (alive && !retryAt && waiting()) void send('save')
    }
    function enter(index: number, n: number) {
      if (value?.state !== 'playing' || performance.now() >= deadline ||
          index !== value.answers.length || index >= 20 || !Number.isInteger(n) || n < 0 || n > 9999) return
      value = { ...value, answers: [...value.answers, n] }
      remember(key, value)
      setData(value)
      setPending(true)
      void send('save')
    }
    function tick() {
      const now = performance.now()
      if (value?.state === 'playing') setSecondsLeft(Math.max(0, Math.ceil((deadline - now) / 1000)))
      if (document.hidden && !waiting()) return
      const timeUp = value?.state === 'playing' && now >= deadline
      if (retryAt ? now >= retryAt : now - lastRead >= (timeUp ? 350 : 15_000)) void send('read')
    }
    const sync = () => { if (!document.hidden || waiting()) void send('read') }
    control.current = { send: action => { void send(action, true) }, enter }
    void send('read')
    const interval = window.setInterval(tick, 200)
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('online', sync)
    return () => {
      alive = false
      control.current = null
      clearInterval(interval)
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('online', sync)
      // Kapatma sırasında önceki istek hâlâ sürüyorsa, en son diziyi de hemen gönder.
      if (waiting()) void client.request('save', value!.answers).catch(() => {})
    }
  }, [client])

  return { data, secondsLeft, busy, pending, error, refresh: () => control.current?.send('read'),
    start: () => control.current?.send('start'), answer: (n: number) => control.current?.enter(data?.answers.length ?? -1, n) }
}
