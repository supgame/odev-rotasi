import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Avatar } from '../avatar/Avatar'
import { uuid } from '../data/requestId'
import { ERR, type Equipped, type StudentHome } from '../data/types'
import { isExpired, isRefused, messageError, messageWaitError } from './classmateMessages'
import { useStudentApi, useStudentPreview } from './previewContext'
import './OutfitShare.css'

const clock = () => performance.now()

interface Props {
  home: StudentHome
  token: string
  outfit: Equipped
  attempts: Map<string, string>
  onClose: () => void
  onSessionExpired?: () => void
}

export function OutfitShare({ home, token, outfit, attempts, onClose, onSessionExpired }: Props) {
  const api = useStudentApi(token)
  const preview = useStudentPreview(token)
  const dialog = useRef<HTMLDialogElement>(null)
  const done = useRef<HTMLButtonElement>(null)
  const picker = useRef<HTMLSelectElement>(null)
  const sending = useRef(false)
  const [peerId, setPeerId] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(false)
  const [pickAgain, setPickAgain] = useState(false)
  const [waitByPeer, setWaitByPeer] = useState<Record<string, number>>({})
  const [now, setNow] = useState(clock)
  const waitUntil = waitByPeer[peerId] ?? 0
  const seconds = Math.max(0, Math.ceil((waitUntil - now) / 1000))
  const classmates = home.classmates.filter((peer) => peer.id !== home.me.id)
    .sort((a, b) => a.display_name.localeCompare(b.display_name, 'tr'))
  const recipient = classmates.find((peer) => peer.id === peerId)
  const { animal, id, gender } = home.me

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  useEffect(() => {
    if (notice) done.current?.focus()
    else if (pickAgain && !busy) picker.current?.focus()
  }, [notice, pickAgain, busy])

  useEffect(() => {
    if (!waitUntil) return
    function tick() {
      const time = clock()
      setNow(time)
      if (time >= waitUntil) window.clearInterval(timer)
    }
    const timer = window.setInterval(tick, 250)
    tick()
    return () => window.clearInterval(timer)
  }, [waitUntil])

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending.current || !recipient || notice || clock() < waitUntil) return
    sending.current = true
    setBusy(true)
    setError('')
    setRetry(false)
    const attempt = JSON.stringify(['outfit', recipient.id, outfit])
    const requestId = attempts.get(attempt) ?? uuid()
    attempts.set(attempt, requestId)
    try {
      const message = await api.sendMessage(token, recipient.id, { id: requestId, outfit })
      attempts.delete(attempt)
      setNotice(preview ? 'Kombin deneme sohbetine eklendi.' : message.status === 'sent'
        ? `Kombinini gönderdin. ${recipient.display_name} artık sohbetinde görebilir.` : 'Kombinin henüz iletilmedi.')
    } catch (e) {
      const ms = messageWaitError(e)
      if (isRefused(e)) attempts.delete(attempt)
      if (ms !== null) {
        const time = clock()
        setNow(time)
        setWaitByPeer((previous) => ({ ...previous, [recipient.id]: time + ms }))
        setError('Biraz bekleyip yeniden deneyebilirsin.')
        setRetry(true)
      } else if (isExpired(e)) {
        setError(ERR.OTURUM_YOK)
        onSessionExpired?.()
      } else if (e instanceof Error && (e.message === 'ARKADAS_HAZIR_DEGIL' || e.message === 'ARKADAS_YOK')) {
        const another = classmates.length > 1 ? ' Başka bir arkadaş seçebilirsin.' : ''
        const reason = e.message === 'ARKADAS_HAZIR_DEGIL'
          ? `${recipient.display_name} henüz giriş yapmadı. İlk girişinden sonra gönderebilirsin.`
          : ERR.ARKADAS_YOK
        setError(reason + another)
        setPeerId('')
        setPickAgain(true)
      } else {
        setError(messageError(e, 'Gönderimi kontrol edemedik. Yeniden deneyebilirsin.'))
        setRetry(true)
      }
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  return <dialog ref={dialog} className="panel outfit-share" aria-labelledby="outfit-share-title"
    onCancel={(event) => { if (sending.current) event.preventDefault() }} onClose={onClose}>
    <h2 id="outfit-share-title">Kombin gönder</h2>
    <div className="outfit-share-look">
      <Avatar animal={animal} equipped={outfit} seed={id} gender={gender} size={144} alive={false} pet />
    </div>
    {preview && <p className="outfit-share-preview">Öğretmen denemesi. Arkadaşına gerçek mesaj gitmez.</p>}
    <p className="outfit-share-notice" role="status">{busy ? 'Kombin gönderiliyor…' : notice}</p>
    {notice ? <button ref={done} type="button" className="btn blue" onClick={() => dialog.current?.close()}>Tamam</button>
      : <form onSubmit={send}>
        {classmates.length > 0 ? <label htmlFor="outfit-recipient">Kime göndermek istersin?
          <select ref={picker} id="outfit-recipient" value={peerId} autoFocus disabled={busy} onChange={(event) => {
            setPeerId(event.target.value)
            setError('')
            setRetry(false)
            setPickAgain(false)
          }}>
            <option value="" disabled>Arkadaş seç</option>
            {classmates.map((peer) => <option key={peer.id} value={peer.id}>{peer.display_name}</option>)}
          </select>
        </label> : <p>Şu an sınıf listende gönderebileceğin bir arkadaş yok.</p>}
        <p className="outfit-share-error" role="alert">{error}</p>
        <div className="outfit-share-actions">
          <button type="button" className="btn ghost" disabled={busy} onClick={() => dialog.current?.close()}>Kapat</button>
          {classmates.length > 0 && <button type="submit" className="btn blue" disabled={busy || !recipient || !!seconds}>
            {busy ? 'Gönderiliyor…' : seconds ? `${seconds} sn bekle` : retry ? 'Tekrar dene' : 'Gönder'}
          </button>}
        </div>
      </form>}
  </dialog>
}
