import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Avatar } from '../avatar/Avatar'
import { report, useVisit } from './activity'
import { cleanMessage, invalidMessageText, MESSAGE_MAX_BYTES, QUICK_NOTES, type QuickNote } from '../data/messages'
import { isOutfit } from '../data/outfit'
import { ERR, type ClassmateMessage, type Equipped, type StudentHome } from '../data/types'
import { Icon } from '../ui/Icon'
import { InitialsBadge } from '../ui/InitialsBadge'
import { byName } from './SinifIsim'
import { ChatState, isExpired, isRefused, messageDay, messageDayLabel, messageError, messageText, messageTime, messageWaitError, pollWhileVisible, uuid } from './classmateMessages'
import { useStudentApi, useStudentPreview } from './previewContext'
import { OutfitCard, OutfitPreviews } from './OutfitCard'
import './Classmates.css'

type Mate = StudentHome['classmates'][number]
const NOTES = Object.entries(QUICK_NOTES) as [QuickNote, string][]

export type ClassmateChat = {
  drafts: Map<string, string>
  attempts: Map<string, string>
  openId: string | null
  onOpen: (peerId: string | null) => void
  onTryOutfit: (outfit: Equipped) => void
}

export function Classmates({ home, token, locked, onLogout, chat }: {
  home: StudentHome; token: string; locked: boolean; onLogout: () => void; chat: ClassmateChat
}) {
  if (!home.classmates.length) return null
  // Oturum değişince rozet, taslak ve açık pencere yeni öğrenciye geçmez.
  return <Mates key={token} mates={home.classmates} token={token} locked={locked} onLogout={onLogout} chat={chat} />
}

function Portrait({ mate, size, big = false, token }: { mate: Mate; size: number; big?: boolean; token?: string }) {
  return big || mate.gender || Object.keys(mate.equipped ?? {}).length > 0
    ? <Avatar animal={mate.animal} equipped={mate.equipped} seed={mate.id} gender={mate.gender} size={size} pet={big} interactive={big}
        onPlay={token ? (kind) => report(token, [kind]) : undefined} />
    : <InitialsBadge name={mate.display_name} size={size} />
}

function Mates({ mates, token, locked, onLogout, chat }: {
  mates: Mate[]; token: string; locked: boolean; onLogout: () => void; chat: ClassmateChat
}) {
  const api = useStudentApi(token)
  const preview = useStudentPreview(token)
  const [unread, setUnread] = useState<Record<string, number>>({})
  const { openId, onOpen, drafts, attempts, onTryOutfit } = chat
  // Dükkândan dönüşte açık sohbete ait bekleme süresi ilk sorguyla yenilenir.
  const [chats] = useState(() => new Map<string, ChatState>(openId ? [[openId, new ChatState()]] : []))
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
  }, [api, token, expired])
  useEffect(() => { if (!preview && !locked) return pollWhileVisible(loadCounts, 30_000) }, [preview, loadCounts, locked])

  const total = mates.reduce((sum,m) => sum + (unread[m.id] ?? 0), 0)
  const open = mates.find((m) => m.id === openId)
  const conversation = open && chats.get(open.id)
  function openChat(id: string) {
    if (!chats.has(id)) chats.set(id, new ChatState())
    onOpen(id)
  }
  return (
    <section className="home-mates" aria-labelledby="home-mates-title">
      <h2 id="home-mates-title">Sınıf arkadaşların</h2>
      <p className="mate-tip">
        {total > 0 && <strong>{total} yeni mesajın var. </strong>}
        {preview ? 'Bir profili açıp sohbeti deneyebilirsin. Mesajlar kimseye gitmez.' : 'Profilini görmek ve mesaj göndermek için arkadaşına dokun.'}
      </p>
      <ul className="mates">
        {[...mates].sort(byName).map((m) => {
          const count = unread[m.id] ?? 0
          return (
            <li key={m.id}>
              <button type="button" className="mate mate-open" disabled={locked} aria-haspopup="dialog"
                aria-label={m.display_name + (count ? `, ${count} yeni mesaj` : '')} onClick={() => openChat(m.id)}>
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
      {open && conversation && !locked && <MateDialog key={open.id} mate={open} token={token} drafts={drafts} attempts={attempts} chat={conversation} onTryOutfit={onTryOutfit}
        onRead={loadCounts} onExpired={expired} onClose={() => onOpen(null)} />}
    </section>
  )
}

function MateDialog({ mate, token, drafts, attempts, chat, onRead, onExpired, onTryOutfit, onClose }: {
  mate: Mate; token: string; drafts: Map<string, string>; attempts: Map<string, string>; chat: ChatState
  onRead: () => Promise<void>; onExpired: () => void; onTryOutfit: (outfit: Equipped) => void; onClose: () => void
}) {
  const api = useStudentApi(token)
  const preview = useStudentPreview(token)
  const dialog = useRef<HTMLDialogElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const profileButton = useRef<HTMLButtonElement>(null)
  const backButton = useRef<HTMLButtonElement>(null)
  const [profile, setProfile] = useState(false)
  const [messages, setMessages] = useState<ClassmateMessage[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [unavailable, setUnavailable] = useState('')
  const [text, setText] = useState(() => drafts.get(mate.id) ?? '')
  const [notesOpen, setNotesOpen] = useState(false)
  const [busy, setBusy] = useState(() => !!chat.pending)
  const [seconds, setSeconds] = useState(() => Math.ceil(chat.remainingWait() / 1000))
  const [notice, setNotice] = useState('')
  const [sendError, setSendError] = useState('')
  const [newMessageId, setNewMessageId] = useState<string | null>(null)
  const alive = useRef(false)
  const activeLoad = useRef<Promise<void> | null>(null)
  const waitTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const marking = useRef(new Set<string>())
  const read = useRef(new Set<string>())
  const pinned = useRef(true)
  const previous = useRef<ClassmateMessage[] | null>(null)
  const stickAfterSend = useRef(false)
  const restoreProfileFocus = useRef(false)
  const tryOutfit = useCallback((outfit: Equipped) => {
    if (!chat.pending) onTryOutfit(outfit)
  }, [chat, onTryOutfit])
  useVisit(token, messages ? ['conversation', undefined, mate.id] : null)

  useEffect(() => {
    alive.current = true
    if (!dialog.current?.open) dialog.current?.showModal()
    return () => { alive.current = false }
  }, [])

  useEffect(() => {
    const panel = dialog.current
    const viewport = window.visualViewport
    if (!panel || !viewport) return
    const resize = () => {
      panel.style.setProperty('--mate-view-height', `${viewport.height}px`)
      panel.style.setProperty('--mate-view-top', `${viewport.offsetTop}px`)
    }
    resize()
    viewport.addEventListener('resize', resize)
    viewport.addEventListener('scroll', resize)
    return () => {
      viewport.removeEventListener('resize', resize)
      viewport.removeEventListener('scroll', resize)
    }
  }, [])

  const renderWait = useCallback(function tick() {
    clearTimeout(waitTimer.current)
    const remaining = chat.remainingWait()
    const next = Math.ceil(remaining / 1000)
    setSeconds(next)
    if (next) waitTimer.current = setTimeout(tick, Math.ceil(remaining - (next - 1) * 1000))
  }, [chat])

  useEffect(() => {
    waitTimer.current = setTimeout(renderWait, 0)
    document.addEventListener('visibilitychange', renderWait)
    return () => {
      clearTimeout(waitTimer.current)
      document.removeEventListener('visibilitychange', renderWait)
    }
  }, [renderWait])

  const load = useCallback(() => {
    if (activeLoad.current) return activeLoad.current
    const request = chat.revision
    const pending = (async () => {
      try {
        const { messages: next, wait_ms, wait_message_id } = await api.messages(token, mate.id)
        if (!alive.current || request !== chat.revision) return
        chat.syncThreadWait(wait_ms, wait_message_id)
        renderWait()
        setMessages(next.map((m) => m.unread && read.current.has(m.id) ? { ...m, unread: false } : m))
        setLoadError('')
        setUnavailable('')
      } catch (e) {
        if (!alive.current || request !== chat.revision) return
        if (isExpired(e)) onExpired()
        else if (isUnavailable(e)) {
          setUnavailable(messageError(e, 'Sohbet şu an kullanılamıyor.'))
          setLoadError('')
        } else setLoadError(messageError(e, 'Mesajlar şu an yüklenemedi.'))
      }
    })().finally(() => { activeLoad.current = null })
    activeLoad.current = pending
    return pending
  }, [api, token, mate.id, onExpired, chat, renderWait])

  const reload = useCallback(async () => {
    await activeLoad.current
    if (alive.current && document.visibilityState === 'visible') await load()
  }, [load])

  useEffect(() => {
    if (preview) { void load(); return }
    return pollWhileVisible(load, 3_000)
  }, [preview, load])

  useEffect(() => {
    // Aynı sohbet önceki gönderim bitmeden yeniden açılmış olabilir.
    if (!chat.pending) return
    void chat.pending.then(() => {
      if (!alive.current) return
      setBusy(!!chat.pending)
      setText(drafts.get(mate.id) ?? '')
      renderWait()
      void reload()
    })
  }, [chat, drafts, mate.id, reload, renderWait])

  useLayoutEffect(() => {
    if (profile) backButton.current?.focus()
    else if (restoreProfileFocus.current) {
      restoreProfileFocus.current = false
      profileButton.current?.focus()
    }
  }, [profile])

  useLayoutEffect(() => {
    const scroller = thread.current
    if (!scroller || !messages || profile || unavailable) return
    const old = previous.current
    previous.current = messages
    if (!old || stickAfterSend.current || pinned.current) {
      scroller.scrollTop = scroller.scrollHeight
      if (!old && !stickAfterSend.current) {
        const firstUnread = scroller.querySelector<HTMLElement>('[data-unread-bubble]')
        if (firstUnread && firstUnread.getBoundingClientRect().top < scroller.getBoundingClientRect().top) {
          scrollToMessage(scroller, firstUnread)
        }
      }
      pinned.current = isNearBottom(scroller)
      stickAfterSend.current = false
      if (pinned.current) setNewMessageId(null)
      return
    }
    const incoming = messages.find((m) => !m.mine && m.unread && !old.some((entry) => entry.id === m.id))
    if (incoming) setNewMessageId((current) => messages.some((m) => m.id === current && m.unread) ? current : incoming.id)
    else setNewMessageId((current) => messages.some((m) => m.id === current && m.unread) ? current : null)
  }, [messages, profile, unavailable])

  useEffect(() => {
    const scroller = thread.current
    if (!scroller || profile || unavailable || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (pinned.current) scroller.scrollTop = scroller.scrollHeight
    })
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [profile, unavailable])

  // Uzun mesajlarda son satırın yanındaki zaman ekrana girince okundu sayılır.
  useEffect(() => {
    const scroller = thread.current
    if (!scroller || profile || unavailable) return
    const waiting = scroller.querySelectorAll<HTMLElement>('[data-unread]')
    if (!waiting.length) return
    const visible = new Set<string>()
    const inFlight = marking.current
    async function mark() {
      if (!alive.current || !dialog.current?.open || document.visibilityState !== 'visible') return
      const ids = [...visible].filter((id) => !inFlight.has(id) && !read.current.has(id))
      if (!ids.length) return
      ids.forEach((id) => inFlight.add(id))
      try {
        await api.readMessages(token, mate.id, ids)
        ids.forEach((id) => read.current.add(id))
        if (alive.current) setMessages((current) => current?.map((m) => ids.includes(m.id) ? { ...m, unread: false } : m) ?? null)
        void onRead()
      } catch (e) {
        if (isExpired(e) && alive.current) onExpired()
      } finally {
        ids.forEach((id) => inFlight.delete(id))
      }
    }
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting, intersectionRatio } of entries) {
        const id = (target as HTMLElement).dataset.unread!
        if (isIntersecting && intersectionRatio >= .6) visible.add(id)
        else visible.delete(id)
      }
      void mark()
    }, { threshold: .6, root: scroller })
    waiting.forEach((el) => observer.observe(el))
    document.addEventListener('visibilitychange', mark)
    return () => {
      observer.disconnect()
      visible.clear()
      document.removeEventListener('visibilitychange', mark)
    }
  }, [api, messages, profile, unavailable, token, mate.id, onRead, onExpired])

  function write(value: string) {
    setText(value)
    setNotice('')
    setSendError('')
    if (value) drafts.set(mate.id, value)
    else drafts.delete(mate.id)
  }

  function send(content: { note: QuickNote } | { text: string }) {
    if (chat.pending || chat.remainingWait() || unavailable) return
    setBusy(true)
    setNotice('')
    setSendError('')
    // Ağ yanıtı kaybolursa pencere kapatılsa da aynı gönderim bir kez kaydedilir.
    const key = JSON.stringify([mate.id, content])
    const id = attempts.get(key) ?? uuid()
    attempts.set(key, id)
    void chat.send(deliver).then(() => {
      if (!alive.current) return
      setBusy(false)
      if (!preview) void reload()
    })

    async function deliver() {
      try {
        const { wait_ms, wait_message_id, ...saved } = await api.sendMessage(token, mate.id, { id, ...content })
        chat.invalidate()
        chat.syncWait(wait_ms, wait_message_id)
        attempts.delete(key)
        if ('text' in content && drafts.get(mate.id) === text) {
          drafts.delete(mate.id)
          if (alive.current) setText('')
        }
        if (!alive.current) return
        renderWait()
        stickAfterSend.current = true
        setNewMessageId(null)
        setMessages((current) => {
          const rest = (current ?? []).filter((m) => m.id !== saved.id)
          const next = rest.findIndex((m) => m.at > saved.at || (m.at === saved.at && m.id > saved.id))
          if (next < 0) return [...rest, saved]
          return [...rest.slice(0, next), saved, ...rest.slice(next)]
        })
        if ('note' in content) setNotesOpen(false)
        setNotice(preview ? 'Mesaj yalnızca deneme sohbetine eklendi.' : saved.status === 'sent' ? 'Mesajın gönderildi.' : 'Bu mesaj henüz iletilmedi.')
      } catch (e) {
        const wait = messageWaitError(e)
        chat.invalidate()
        if (wait !== null) chat.syncWait(wait)
        if (isRefused(e)) attempts.delete(key)
        if (!alive.current) return
        if (wait !== null) renderWait()
        else if (isExpired(e)) onExpired()
        else if (isUnavailable(e)) {
          setUnavailable(messageError(e, 'Sohbet şu an kullanılamıyor.'))
          setLoadError('')
        } else setSendError(messageError(e, 'Mesaj gönderilemedi. İnternetini kontrol edip yeniden dene.'))
      }
    }
  }

  const ready = cleanMessage(text)
  const waiting = seconds > 0
  function submit(e: FormEvent | KeyboardEvent) {
    e.preventDefault()
    if (!ready || chat.pending || chat.remainingWait() || unavailable) return
    if (invalidMessageText(ready)) { setSendError(ERR.MESAJ_GECERSIZ); return }
    if (new TextEncoder().encode(ready).byteLength > MESSAGE_MAX_BYTES) { setSendError(ERR.MESAJ_BUYUK); return }
    composer.current?.focus({ preventScroll: true })
    void send({ text: ready })
  }

  function onComposerKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return
    if (!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches) submit(e)
  }

  function trackScroll() {
    if (!thread.current) return
    pinned.current = isNearBottom(thread.current)
    if (pinned.current) setNewMessageId(null)
  }

  function jumpToNew() {
    const scroller = thread.current
    if (!scroller) return
    scroller.scrollTop = scroller.scrollHeight
    const bubble = [...scroller.querySelectorAll<HTMLElement>('[data-unread-bubble]')]
      .find((element) => element.getAttribute('data-unread-bubble') === newMessageId)
    if (bubble && bubble.getBoundingClientRect().top < scroller.getBoundingClientRect().top) scrollToMessage(scroller, bubble)
    scroller.focus({ preventScroll: true })
    trackScroll()
    setNewMessageId(null)
  }

  function openProfile() {
    restoreProfileFocus.current = true
    report(token, ['profile', undefined, mate.id])
    setProfile(true)
  }

  return (
    <dialog ref={dialog} className="mate-dialog" aria-labelledby="mate-name" onClose={onClose}
      onCancel={(e) => {
        if (profile) { e.preventDefault(); setProfile(false) }
        else if (notesOpen) { e.preventDefault(); setNotesOpen(false); composer.current?.focus() }
      }}>
      <header className="mate-head">
        {profile ? <button ref={backButton} type="button" className="mate-icon mate-back" aria-label="Sohbete dön" onClick={() => setProfile(false)}>
          <Icon name="back" size={18} />
        </button> : <button ref={profileButton} type="button" className="mate-profile-link" aria-label={`${mate.display_name} profilini aç`} onClick={openProfile}>
          <span className="mate-head-portrait" aria-hidden="true"><Portrait mate={mate} size={42} /></span>
          <span className="mate-contact"><span className="mate-contact-name">{mate.display_name}</span><span className="mate-contact-link">Profili gör</span></span>
        </button>}
        <h2 id="mate-name" className={profile ? 'mate-profile-name' : 'mate-sr-only'}>{mate.display_name}</h2>
        <button type="button" className="mate-icon mate-close" aria-label="Kapat" onClick={() => dialog.current?.close()}><Icon name="x" size={18} /></button>
      </header>
      <div className="mate-info" id="mate-info">
        <Icon name="eye" size={15} />
        {preview ? <span>Deneme sohbeti. Mesajlar kimseye gitmez.</span>
          : <span>Öğretmenin bu sohbeti görebilir. <span className="mate-retention">Mesajlar 30 gün görünür.</span></span>}
      </div>
      <div className="mate-profile-view" hidden={!profile}>
        {profile && <div className="mate-profile-portrait"><Portrait mate={mate} size={240} big token={token} /></div>}
      </div>
      <div className="mate-chat" hidden={profile}>
        <div className="mate-thread-wrap">
          <div ref={thread} className="mate-thread" role="region" aria-label="Sohbet geçmişi" tabIndex={0} onScroll={trackScroll}>
            {unavailable ? <p className="mate-thread-state" role="status">{unavailable}</p>
              : messages?.length ? <MessageList messages={messages} name={mate.display_name} preview={!!preview}
                busy={busy} onTryOutfit={tryOutfit} />
              : !loadError && (messages ? <div className="mate-welcome">
                <div className="mate-welcome-portrait" aria-hidden="true"><Portrait mate={mate} size={106} /></div>
                <h3>İlk selam senden gelsin!</h3>
                <p>{mate.display_name} ile sohbet etmek için bir mesaj yaz ya da hazır not gönder.</p>
              </div> : <p className="mate-thread-state" role="status">Mesajlar yükleniyor…</p>)}
            {loadError && !unavailable && <p className="mate-thread-state mate-problem" role="alert">{loadError}
              <button type="button" onClick={() => void load()}>Yeniden dene</button>
            </p>}
          </div>
          {newMessageId && !unavailable && <button type="button" className="mate-new" aria-label="Yeni mesajlara git" onClick={jumpToNew}>
            Yeni mesaj <Icon name="next" size={14} />
          </button>}
        </div>
        {!unavailable && (messages !== null || loadError) && <div className="mate-compose">
          <p className="mate-sr-only" role="status">{busy ? 'Mesaj gönderiliyor…' : notice}</p>
          <p className="mate-sr-only" role="status">{waiting ? 'Yeni mesaj göndermek için geri sayımı bekle.' : 'Mesaj gönderebilirsin.'}</p>
          {waiting && <p className="mate-wait" id="mate-wait" role="timer" aria-live="off">{seconds} saniye sonra gönderebilirsin.</p>}
          {sendError && <p className="mate-problem mate-send-error" role="alert">{sendError}</p>}
          <div className="mate-note-drawer" id="mate-note-drawer" hidden={!notesOpen} role="group" aria-labelledby="mate-notes-title">
            <h3 id="mate-notes-title">Hazır notlar</h3>
            <div className="mate-notes">
              {NOTES.map(([note, label]) => (
                <button type="button" key={note} aria-disabled={busy} disabled={waiting} onClick={() => {
                  if (chat.pending || chat.remainingWait()) return
                  composer.current?.focus({ preventScroll: true })
                  void send({ note })
                }}>{label}</button>
              ))}
            </div>
          </div>
          <form className="mate-form" onSubmit={submit}>
            <button type="button" className="mate-icon mate-note-toggle" aria-label="Hazır notlar" aria-expanded={notesOpen}
              aria-controls="mate-note-drawer" onClick={() => setNotesOpen((open) => !open)}>
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
                <circle cx="12" cy="12" r="8.75" />
                <path d="M8.25 14a4.25 4.25 0 0 0 7.5 0M9 9.5h.01m5.99 0h.01" />
              </svg>
            </button>
            <textarea ref={composer} id="mate-text" aria-label="Mesaj yaz" aria-describedby={waiting ? 'mate-info mate-wait' : 'mate-info'} placeholder="Mesaj yaz…"
              rows={1} value={text} onKeyDown={onComposerKey} onChange={(e) => write(e.target.value)} />
            <button type="submit" className="mate-send" aria-label="Gönder" aria-disabled={busy} disabled={!ready || waiting}>
              <span>Gönder</span>
              <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m21 3-7.5 18-3.7-7-7-3.7L21 3ZM21 3 9.8 14" />
              </svg>
            </button>
          </form>
        </div>}
      </div>
    </dialog>
  )
}

function isUnavailable(e: unknown) {
  return e instanceof Error && (e.message === 'ARKADAS_HAZIR_DEGIL' || e.message === 'ARKADAS_YOK')
}

function isNearBottom(scroller: HTMLElement) {
  return scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop <= 72
}

function scrollToMessage(scroller: HTMLElement, bubble: HTMLElement) {
  scroller.scrollTop += bubble.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 12
}

const MessageList = memo(function MessageList({ messages, name, preview, busy, onTryOutfit }: {
  messages: ClassmateMessage[]; name: string; preview: boolean; busy: boolean; onTryOutfit: (outfit: Equipped) => void
}) {
  return <OutfitPreviews><ol className="mate-list" aria-label="Mesajlar" aria-live="polite" aria-relevant="additions">
    {messages.map((m, index) => {
      const startsDay = index === 0 || messageDay(messages[index - 1].at) !== messageDay(m.at)
      const outfit = isOutfit(m.outfit) ? m.outfit : undefined
      const sender = <span className="mate-sr-only">{m.mine ? 'Sen' : name} </span>
      return <li key={m.id} className={m.mine ? 'mine' : ''}>
        {startsDay && <div className="mate-day">{messageDayLabel(m.at)}</div>}
        <div className={outfit ? 'mate-bubble mate-bubble-outfit' : 'mate-bubble'} data-unread-bubble={m.unread ? m.id : undefined}>
          {outfit && <>{sender}<OutfitCard outfit={outfit} busy={busy} onTry={onTryOutfit} /></>}
          <p>
            {!outfit && <>{sender}<span className="mate-message-text">{messageText(m)}</span>{' '}</>}
            <small className="mate-message-meta" data-unread={m.unread ? m.id : undefined}>
              <time dateTime={m.at}>{messageTime(m.at)}</time>
              {m.mine && (preview ? <span className="mate-state">Deneme</span> : m.status === 'sent'
                ? <span className="mate-sent" role="img" aria-label="Gönderildi"><Icon name="check" size={13} /></span>
                : <span className="mate-state">İletilmedi</span>)}
            </small>
          </p>
        </div>
      </li>
    })}
  </ol></OutfitPreviews>
})
