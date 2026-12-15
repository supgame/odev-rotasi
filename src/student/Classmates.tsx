import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Avatar } from '../avatar/Avatar'
import { api } from '../data/api'
import { report, useVisit } from './activity'
import { cleanMessage, invalidMessageText, MESSAGE_MAX_BYTES, QUICK_NOTES, type QuickNote } from '../data/messages'
import { ERR, type ClassmateMessage, type StudentHome } from '../data/types'
import { Icon } from '../ui/Icon'
import { InitialsBadge } from '../ui/InitialsBadge'
import { byName } from './SinifIsim'
import { firstShown, isExpired, isRefused, messageError, messageText, messageTime, pollWhileVisible, uuid } from './classmateMessages'
import './Classmates.css'

type Mate = StudentHome['classmates'][number]
const NOTES = Object.entries(QUICK_NOTES) as [QuickNote, string][]

export function Classmates({ home, token, locked, onLogout }: {
  home: StudentHome; token: string; locked: boolean; onLogout: () => void
}) {
  if (!home.classmates.length) return null
  // Oturum değişince rozet, taslak ve açık pencere yeni öğrenciye geçmez.
  return <Mates key={token} mates={home.classmates} token={token} locked={locked} onLogout={onLogout} />
}

function Portrait({ mate, size, big = false, token }: { mate: Mate; size: number; big?: boolean; token?: string }) {
  return big || mate.gender || Object.keys(mate.equipped ?? {}).length > 0
    ? <Avatar animal={mate.animal} equipped={mate.equipped} seed={mate.id} gender={mate.gender} size={size} pet={big} interactive={big}
        onPlay={token ? (kind) => report(token, [kind]) : undefined} />
    : <InitialsBadge name={mate.display_name} size={size} />
}

function Mates({ mates, token, locked, onLogout }: { mates: Mate[]; token: string; locked: boolean; onLogout: () => void }) {
  const [unread, setUnread] = useState<Record<string, number>>({})
  const [openId, setOpenId] = useState<string | null>(null)
  const [drafts] = useState(() => new Map<string, string>()) // pencere kapanınca yarım kalan yazı kaybolmasın
  const [attempts] = useState(() => new Map<string, string>())
  const alive = useRef(false)
  const version = useRef(0)
  const logout = useRef(onLogout)
  useEffect(() => { logout.current = onLogout })
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  const expired = useCallback(() => { if (alive.current) logout.current() }, [])
  const loadCounts = useCallback(async () => {
    const request = ++version.current
    try {
      const next = await api.messageCounts(token)
      if (alive.current && request === version.current) setUnread(next)
    } catch (e) {
      if (isExpired(e)) expired() // başka hatada rozet eski hâlinde kalır, arkadaş yine açılır
    }
  }, [token, expired])
  useEffect(() => { if (!locked) return pollWhileVisible(loadCounts, 30_000) }, [loadCounts, locked])

  const total = mates.reduce((sum,m) => sum + (unread[m.id] ?? 0), 0)
  const open = mates.find((m) => m.id === openId)
  return (
    <section className="home-mates" aria-labelledby="home-mates-title">
      <h2 id="home-mates-title">Sınıf arkadaşların</h2>
      <p className="mate-tip">
        {total > 0 && <strong>{total} yeni mesajın var. </strong>}
        Profilini görmek ve mesaj göndermek için arkadaşına dokun.
      </p>
      <ul className="mates">
        {[...mates].sort(byName).map((m) => {
          const count = unread[m.id] ?? 0
          return (
            <li key={m.id}>
              <button type="button" className="mate mate-open" disabled={locked} aria-haspopup="dialog"
                aria-label={m.display_name + (count ? `, ${count} yeni mesaj` : '')} onClick={() => { report(token, ['profile', undefined, m.id]); setOpenId(m.id) }}>
                <span className="mate-face" aria-hidden="true">
                  <Portrait mate={m} size={62} />
                  {count > 0 && <span className="mate-badge">{count > 9 ? '9+' : count}</span>}
                </span>
                <span>{m.display_name}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {open && <MateDialog key={open.id} mate={open} token={token} drafts={drafts} attempts={attempts}
        onRead={loadCounts} onExpired={expired} onClose={() => setOpenId(null)} />}
    </section>
  )
}

function MateDialog({ mate, token, drafts, attempts, onRead, onExpired, onClose }: {
  mate: Mate; token: string; drafts: Map<string, string>; attempts: Map<string, string>
  onRead: () => Promise<void>; onExpired: () => void; onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLOListElement>(null)
  const [messages, setMessages] = useState<ClassmateMessage[] | null>(null)
  const [from, setFrom] = useState<string | null>(null) // bu mesajdan öncesi düğmeyle açılır
  const [loadError, setLoadError] = useState('')
  const [text, setText] = useState(() => drafts.get(mate.id) ?? '')
  const [writing, setWriting] = useState(() => drafts.has(mate.id))
  const [busy, setBusy] = useState(false) // düğmeler aria-disabled olur; odak klavyede kaybolmasın
  const [notice, setNotice] = useState('')
  const [sendError, setSendError] = useState('')
  const alive = useRef(false)
  const version = useRef(0)
  const sending = useRef(false)
  const marking = useRef(new Set<string>())
  useVisit(token, messages ? ['conversation', undefined, mate.id] : null)

  useEffect(() => {
    alive.current = true
    if (!dialog.current?.open) dialog.current?.showModal()
    return () => { alive.current = false }
  }, [])

  const load = useCallback(async () => {
    const request = ++version.current
    try {
      const next = await api.messages(token, mate.id)
      if (!alive.current || request !== version.current) return
      setMessages(next)
      setFrom((current) => {
        const first = next.findIndex((m) => m.id === current)
        const anchor = firstShown(next)
        const start = next.findIndex((m) => m.id === anchor)
        return first >= 0 && first <= start ? current : next[start]?.id ?? null
      })
      setLoadError('')
      setSendError((last) => last === ERR.ARKADAS_HAZIR_DEGIL ? '' : last)
    } catch (e) {
      if (!alive.current || request !== version.current) return
      if (isExpired(e)) onExpired()
      else setLoadError(messageError(e, 'Mesajlar şu an yüklenemedi.'))
    }
  }, [token, mate.id, onExpired])
  useEffect(() => pollWhileVisible(load, 12_000), [load])

  const start = Math.max(0, messages?.findIndex((m) => m.id === from) ?? 0)
  const shown = messages?.slice(start) ?? []

  // Okundu: pencere açık, sekme önde ve mesaj ekranda görünüyorsa.
  useEffect(() => {
    const waiting = [...list.current?.querySelectorAll<HTMLElement>('[data-unread]') ?? []]
    if (!waiting.length) return
    const visible = new Set<string>()
    async function mark() {
      if (document.visibilityState !== 'visible') return
      const ids = [...visible].filter((id) => !marking.current.has(id))
      if (!ids.length) return
      ids.forEach((id) => marking.current.add(id))
      try {
        await api.readMessages(token, mate.id, ids)
        if (alive.current) setMessages((current) => current?.map((m) => ids.includes(m.id) ? { ...m, unread: false } : m) ?? null)
        void onRead()
      } catch (e) {
        if (isExpired(e) && alive.current) onExpired() // ağ hatasında sonraki yenilemede yeniden denenir
      } finally { ids.forEach((id) => marking.current.delete(id)) }
    }
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting, intersectionRatio } of entries) {
        const id = (target as HTMLElement).dataset.unread!
        if (isIntersecting && intersectionRatio >= .6) visible.add(id); else visible.delete(id)
      }
      void mark()
    // Uzun bir mesajın tamamı ekrana sığmayabilir. Son satırın
    // altındaki zaman bilgisi görünür olunca okundu kabul et.
    }, { threshold: .6, root: dialog.current, rootMargin: '-60px 0px 0px' })
    waiting.forEach((el) => observer.observe(el))
    document.addEventListener('visibilitychange', mark)
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', mark) }
  }, [messages, from, token, mate.id, onRead, onExpired])

  function write(value: string) {
    setText(value); setNotice(''); setSendError('')
    if (value) drafts.set(mate.id, value); else drafts.delete(mate.id)
  }

  async function send(content: { note: QuickNote } | { text: string }) {
    if (sending.current) return
    sending.current = true
    setBusy(true); setNotice(''); setSendError('')
    // Ağ yanıtı kaybolursa profil kapatılsa da aynı gönderim bir kez kaydedilir.
    const key = JSON.stringify([mate.id, content])
    const id = attempts.get(key) ?? uuid()
    attempts.set(key, id)
    try {
      const saved = await api.sendMessage(token, mate.id, { id, ...content })
      attempts.delete(key)
      if ('text' in content && drafts.get(mate.id) === text) drafts.delete(mate.id)
      if (!alive.current) return
      if ('text' in content) setText('')
      setMessages((current) => [...(current ?? []).filter((m) => m.id !== saved.id), saved])
      setFrom((current) => current ?? saved.id)
      setNotice(saved.status === 'sent' ? 'Mesajın arkadaşına ulaştı.' : 'Bu mesaj henüz iletilmedi.')
      void load()
    } catch (e) {
      if (isRefused(e)) attempts.delete(key)
      if (!alive.current) return
      if (isExpired(e)) onExpired()
      else setSendError(messageError(e, 'Mesaj gönderilemedi. İnternetini kontrol edip yeniden dene.'))
    } finally {
      sending.current = false
      if (alive.current) setBusy(false)
    }
  }
  function changeMode(next: boolean) {
    setWriting(next)
    setNotice(''); setSendError('')
  }

  const ready = cleanMessage(text)
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!ready || busy) return
    if (invalidMessageText(ready)) { setSendError(ERR.MESAJ_GECERSIZ); return }
    if (new TextEncoder().encode(ready).byteLength > MESSAGE_MAX_BYTES) { setSendError(ERR.MESAJ_BUYUK); return }
    void send({ text: ready })
  }

  const unavailable = [loadError, sendError].find(value => value === ERR.ARKADAS_HAZIR_DEGIL || value === ERR.ARKADAS_YOK)
  const reply = messages?.length ? !messages[messages.length - 1].mine : false
  return (
    <dialog ref={dialog} className="mate-dialog" aria-labelledby="mate-name" onClose={onClose}>
      <header className="mate-head">
        <h2 id="mate-name">{mate.display_name}</h2>
        <button type="button" className="mate-close" onClick={() => dialog.current?.close()}><Icon name="x" size={18} />Kapat</button>
      </header>
      <div className="mate-body">
        <div className="mate-stage"><div className="mate-portrait"><Portrait mate={mate} token={token} size={240} big /></div></div>
        <div className="mate-talk">
          <h3 id="mate-talk-title">Mesajlarınız</h3>
          <p className="mate-info">Öğretmenin de bu konuşmayı görebilir.</p>
          {unavailable || (!messages && !loadError) ? <p className="mate-quiet" role="status">{unavailable || 'Mesajlar yükleniyor…'}</p> : <>
            {start > 0 && <button type="button" className="mate-older" onClick={() => setFrom(messages![0].id)}>Önceki mesajları göster</button>}
            <ol ref={list} className="mate-list" aria-labelledby="mate-talk-title" aria-live="polite" aria-relevant="additions">
              {shown.map((m) => (
                <li key={m.id} className={m.mine ? 'mine' : ''}>
                  <p>{messageText(m)}</p>
                  <small data-unread={m.unread ? m.id : undefined}>{m.mine ? 'Sen' : mate.display_name}, <time dateTime={m.at}>{messageTime(m.at)}</time></small>
                  {m.status !== 'sent' && <small className="mate-state">İletilmedi</small>}
                </li>
              ))}
            </ol>
            {messages?.length === 0 && !loadError && <p className="mate-quiet">Henüz mesaj yok. İlk mesajı sen gönder!</p>}
            {loadError && <p className="mate-problem" role="alert">{loadError} <button type="button" onClick={() => { setLoadError(''); void load() }}>Yeniden dene</button></p>}

            <div className="mate-options" role="group" aria-label={reply ? 'Cevap ver' : 'Mesaj gönder'}>
              <button type="button" aria-pressed={!writing} onClick={() => changeMode(false)}>Hazır notlar</button>
              <button type="button" aria-pressed={writing} onClick={() => changeMode(true)}>Kendin yaz</button>
            </div>
            <p className="mate-notice" role="status">{notice}</p>
            {sendError && <p className="mate-problem" role="alert">{sendError}</p>}
            {!writing ? <>
            <p className="mate-tip">{reply ? 'Cevap vermek için bir nota dokun.' : 'Dokunduğun not hemen gider.'}</p>
            <div className="mate-notes">
              {NOTES.map(([note, label]) => (
                <button type="button" key={note} aria-disabled={busy} onClick={() => void send({ note })}>{label}</button>
              ))}
            </div>
            </> : <form className="mate-form" onSubmit={submit}>
              <label htmlFor="mate-text">Mesajın</label>
              <textarea id="mate-text" rows={4} value={text} readOnly={busy} aria-describedby="mate-hint" onChange={(e) => write(e.target.value)} />
              <p id="mate-hint">Mesajın doğrudan arkadaşına gider.</p>
              <button type="submit" className="btn purple" aria-disabled={busy} disabled={!ready}>{busy ? 'Gönderiliyor…' : 'Gönder'}</button>
            </form>}
            <p className="mate-quiet mate-keep">Mesajlar 30 gün boyunca görünür.</p>
          </>}
        </div>
      </div>
    </dialog>
  )
}
