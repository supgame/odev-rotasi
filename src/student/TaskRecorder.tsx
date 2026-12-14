import { useEffect, useRef, useState } from 'react'

const MAX_SECONDS = 60
const MAX_BYTES = 1024 * 1024
const RECORDING_TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']

function stop(recorder: MediaRecorder | null) {
  if (recorder && recorder.state !== 'inactive') recorder.stop()
}

// Gönderilmemiş ses kaydı yalnız bileşenin belleğinde durur.
export function TaskRecorder({ audio, disabled, onAudio, onRecording }: {
  audio?: string
  disabled: boolean
  onAudio: (audio?: string) => void
  onRecording: (recording: boolean) => void
}) {
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'finishing'>('idle')
  const [seconds, setSeconds] = useState(0)
  const [err, setErr] = useState('')
  const rec = useRef<MediaRecorder | null>(null)
  const alive = useRef(true)
  const deadline = useRef(0)
  const mimeType = typeof MediaRecorder !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'
    ? RECORDING_TYPES.find(type => MediaRecorder.isTypeSupported(type))
    : undefined

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      const r = rec.current
      if (r) {
        r.onstop = null
        r.ondataavailable = null
        r.onerror = null
      }
      stop(r)
      r?.stream.getTracks().forEach((t) => t.stop())
    }
  }, [])
  useEffect(() => {
    if (state !== 'recording') return
    const t = setInterval(() => {
      const s = MAX_SECONDS - Math.ceil((deadline.current - performance.now()) / 1000)
      setSeconds(Math.min(s, MAX_SECONDS))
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

  function finish(message = '') {
    rec.current = null
    setState('idle'); onRecording(false); setErr(message)
  }
  async function start() {
    if (!mimeType) return
    setErr(''); setSeconds(0); setState('starting'); onRecording(true)
    let stream: MediaStream | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!alive.current) { stream.getTracks().forEach((t) => t.stop()); return }
      if (document.hidden) {
        stream.getTracks().forEach((t) => t.stop())
        finish('Kayda başlamak için ödev ekranına dön.')
        return
      }
      const r = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
      const chunks: Blob[] = []
      let size = 0
      let failure = ''
      r.ondataavailable = (e) => {
        if (failure || !e.data.size) return
        size += e.data.size
        if (size > MAX_BYTES) {
          failure = 'Kayıt 1 MB sınırını geçti. Daha kısa kaydet.'
          stop(r)
        } else {
          chunks.push(e.data)
        }
        if (performance.now() >= deadline.current) stop(r)
      }
      r.onerror = () => { failure = 'Ses kaydedilemedi. Bir daha dene.' }
      r.onstop = () => {
        r.stream.getTracks().forEach((t) => t.stop())
        if (!alive.current) return
        if (failure) return finish(failure)
        setState('finishing')
        const blob = new Blob(chunks, { type: (r.mimeType || mimeType).split(';')[0] })
        if (!blob.size) return finish('Ses alınamadı. Bir daha dene.')
        const reader = new FileReader()
        reader.onload = () => { if (alive.current) { onAudio(String(reader.result)); finish() } }
        reader.onerror = () => { if (alive.current) finish('Kayıt okunamadı. Bir daha dene.') }
        reader.readAsDataURL(blob)
      }
      rec.current = r
      deadline.current = performance.now() + MAX_SECONDS * 1000
      r.start(250)
      setState('recording')
    } catch {
      stream?.getTracks().forEach((t) => t.stop())
      if (alive.current) finish('Mikrofon açılamadı. Mikrofon iznini kontrol edip tekrar dene.')
    }
  }
  const busy = state !== 'idle'

  return (
    <div className="task-recorder">
      {audio && !busy && <audio controls src={audio} aria-label="Ses kaydın" />}
      <div className="row">
        {state === 'recording'
          ? <button type="button" className="btn red" onClick={() => { setState('finishing'); stop(rec.current) }}>Kaydı bitir ({seconds}/{MAX_SECONDS} sn)</button>
          : <button type="button" className="btn ghost" disabled={disabled || busy || !mimeType} onClick={start}>{state === 'starting' ? 'Mikrofon açılıyor…' : state === 'finishing' ? 'Kayıt hazırlanıyor…' : audio ? 'Yeniden kaydet' : 'Ses kaydet'}</button>}
        {audio && !busy && <button type="button" className="btn ghost" disabled={disabled} onClick={() => onAudio(undefined)}>Kaydı sil</button>}
      </div>
      {!mimeType && <p className="hint">Bu tarayıcıda ses kaydı açılamıyor.</p>}
      {mimeType && <p className="hint">Kayıt en fazla {MAX_SECONDS} saniye ve 1 MB olabilir.</p>}
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  )
}
