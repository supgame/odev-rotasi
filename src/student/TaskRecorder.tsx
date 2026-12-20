import { useCallback, useEffect, useRef, useState } from 'react'

export const MAX_SECONDS = 60
const MAX_BYTES = 1024 * 1024
const RECORDING_TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']

export type RecorderState = 'idle' | 'starting' | 'recording' | 'finishing'

function stop(recorder: MediaRecorder | null) {
  if (recorder && recorder.state !== 'inactive') recorder.stop()
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/**
 * Tek ses kaydı birden çok adım boyunca sürer; kayıt bileşenden bağımsız bu kancada yaşar.
 * Gönderilmemiş kayıt yalnız bellekte durur. Yeni kayıt başlarken eski ses hemen silinir,
 * eski kaydın geç gelen sonucu yeni kaydın yerine geçemez.
 */
export function useTaskRecorder({ onAudio, onDone }: {
  onAudio: (audio?: string) => void
  onDone: () => void // kayıt gerçekten başlamışsa, bitince (sesli ya da sessiz) bir kez
}) {
  const [state, setState] = useState<RecorderState>('idle')
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  const rec = useRef<MediaRecorder | null>(null)
  const alive = useRef(true)
  const deadline = useRef(0)
  const generation = useRef(0)
  const handlers = useRef({ onAudio, onDone })
  useEffect(() => { handlers.current = { onAudio, onDone } })
  const mimeType = typeof MediaRecorder !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'
    ? RECORDING_TYPES.find(type => MediaRecorder.isTypeSupported(type))
    : undefined

  useEffect(() => {
    alive.current = true
    generation.current++
    return () => {
      alive.current = false
      const r = rec.current
      if (r) {
        r.onstop = null
        r.ondataavailable = null
        r.onerror = null
      }
      stop(r)
      r?.stream.getTracks().forEach(t => t.stop())
    }
  }, [])
  useEffect(() => {
    if (state !== 'recording') return
    const t = setInterval(() => {
      const s = MAX_SECONDS - Math.ceil((deadline.current - performance.now()) / 1000)
      setSeconds(Math.max(0, Math.min(s, MAX_SECONDS)))
    }, 250)
    const end = setTimeout(() => stop(rec.current), Math.max(0, deadline.current - performance.now()))
    const stopWhenHidden = () => { if (document.hidden) stop(rec.current) }
    document.addEventListener('visibilitychange', stopWhenHidden)
    return () => {
      clearInterval(t)
      clearTimeout(end)
      document.removeEventListener('visibilitychange', stopWhenHidden)
    }
  }, [state])

  const start = useCallback(async () => {
    if (!mimeType || rec.current) return
    const mine = ++generation.current
    const current = () => alive.current && generation.current === mine
    handlers.current.onAudio(undefined) // eski ses yeni kayıt sanılıp gönderilmesin
    setError(''); setSeconds(0); setState('starting')
    let started = false
    const finish = (message = '') => {
      rec.current = null
      setState('idle'); setError(message)
      if (started) handlers.current.onDone()
    }
    let stream: MediaStream | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!current()) { stream.getTracks().forEach(t => t.stop()); return }
      if (document.hidden) {
        stream.getTracks().forEach(t => t.stop())
        finish('Kayda başlamak için ödev ekranına dön.')
        return
      }
      const r = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
      const chunks: Blob[] = []
      let size = 0
      let failure = ''
      r.ondataavailable = e => {
        if (failure || !e.data.size) return
        size += e.data.size
        if (size > MAX_BYTES) {
          failure = 'Kayıt çok uzun oldu. Biraz daha kısa konuşup yeniden kaydet.'
          stop(r)
        } else chunks.push(e.data)
        if (performance.now() >= deadline.current) stop(r)
      }
      r.onerror = () => { failure = 'Ses kaydedilemedi. Bir daha dene.' }
      r.onstop = () => {
        r.stream.getTracks().forEach(t => t.stop())
        if (!current()) return
        if (failure) return finish(failure)
        setState('finishing')
        const blob = new Blob(chunks, { type: (r.mimeType || mimeType).split(';')[0] })
        if (!blob.size) return finish('Sesin gelmedi. Bir daha dene.')
        const reader = new FileReader()
        reader.onload = () => { if (current()) { handlers.current.onAudio(String(reader.result)); finish() } }
        reader.onerror = () => { if (current()) finish('Kayıt açılamadı. Bir daha dene.') }
        reader.readAsDataURL(blob)
      }
      rec.current = r
      deadline.current = performance.now() + MAX_SECONDS * 1000
      r.start(250)
      started = true
      setState('recording')
    } catch {
      stream?.getTracks().forEach(t => t.stop())
      if (current()) finish('Mikrofon açılmadı. Bir büyüğünden mikrofona izin vermesini iste. Yine de ödevine bakabilirsin.')
    }
  }, [mimeType])

  const finishRecording = useCallback(() => {
    if (state !== 'recording') return
    setState('finishing')
    stop(rec.current)
  }, [state])

  return { supported: !!mimeType, state, seconds, error, start, stop: finishRecording, busy: state !== 'idle' }
}
