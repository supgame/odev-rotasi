import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { api } from '../data/api'
import { buildConversations, createFeed, receiptStatus, searchConversations, selectionAfterRefresh, type ChatMessage, type Conversation } from './chatModel'
import './TeacherChat.css'

const timeZone = 'Europe/Istanbul'
const dayFormat = new Intl.DateTimeFormat('tr-TR', { timeZone, dateStyle: 'full' })
const stampFormat = new Intl.DateTimeFormat('tr-TR', { timeZone, dateStyle: 'medium', timeStyle: 'short' })
const timeFormat = new Intl.DateTimeFormat('tr-TR', { timeZone, hour: '2-digit', minute: '2-digit' })
const stamp = (iso: string) => stampFormat.format(new Date(iso))
const preview = (m: ChatMessage) => (m.body ?? 'Mesajın içeriği artık görünmüyor.')
const wide = '(min-width: 761px)'

export function TeacherChat() {
  const feed = useMemo(() => createFeed(f => api.tActivity(f)), [])
  const { events, first, refreshing, refreshError, done, moreLoad, generation, pairs } = useSyncExternalStore(feed.subscribe, feed.get, feed.get)
  const [selected, setSelected] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const headRef = useRef<HTMLHeadingElement>(null)
  const itemRefs = useRef(new Map<string, HTMLButtonElement>())
  const backTo = useRef<string | null>(null)
  const seenGeneration = useRef(generation)

  useEffect(() => { feed.start(); void feed.refresh(true); return () => feed.stop() }, [feed])

  const conversations = useMemo(() => buildConversations(events), [events])
  const shown = useMemo(() => searchConversations(conversations, query), [conversations, query])
  const current = conversations.find(c => c.key === selected) ?? null
  const currentKey = current?.key
  const scrollTop = useRef<{ key: string; top: number; height: number } | null>(null)
  const msgsRef = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const lastOpened = useRef<string | null>(null)

  // Başarılı yenileme seçili çifti artık getirmiyorsa: masaüstünde ilk konuşma, telefonda liste.
  useEffect(() => {
    if (seenGeneration.current === generation) return
    seenGeneration.current = generation
    const desktop = window.matchMedia(wide).matches
    setSelected(previous => selectionAfterRefresh(previous, conversations, desktop))
  }, [generation, conversations])

  // Telefonda panel değişince başlık görünür; Geri ile odak açılan düğmeye döner.
  useEffect(() => {
    if (currentKey && !window.matchMedia?.(wide).matches) { headRef.current?.focus(); headRef.current?.scrollIntoView?.({ block: 'start' }) }
    else if (!currentKey && backTo.current) { itemRefs.current.get(backTo.current)?.focus(); backTo.current = null }
  }, [currentKey])

  async function loadPair(c: Conversation) {
    const box = msgsRef.current
    if (box) scrollTop.current = { key: c.key, top: box.scrollTop, height: box.scrollHeight }
    const result = await feed.pair(c.key, c.aId, c.bId)
    if (result === 'error' && scrollTop.current?.key === c.key) scrollTop.current = null
  }

  // Yeni açılışta en alta; geçmiş eklenince konumu koru; en alttayken yeni mesajı göster.
  const count = current?.messages.length ?? 0
  const lastId = current?.last.id
  useLayoutEffect(() => {
    const box = msgsRef.current
    if (!box || !currentKey) return
    if (lastOpened.current !== currentKey) { lastOpened.current = currentKey; scrollTop.current = null; box.scrollTop = box.scrollHeight; stick.current = true; return }
    const snap = scrollTop.current
    if (snap?.key === currentKey) { box.scrollTop = snap.top + (box.scrollHeight - snap.height); scrollTop.current = null }
    else if (stick.current) box.scrollTop = box.scrollHeight
  }, [currentKey, count, lastId])
  useEffect(() => { if (!selected) lastOpened.current = null }, [selected])

  const pair = current ? pairs[current.key] : undefined
  const pairComplete = done || pair?.done
  const listDone = done

  return (
    <section className="tchat" data-open={current ? '' : undefined}>
      <header className="tchat-head">
        <div>
          <h2>Sohbet</h2>
          <p>Son 30 gün · Türkiye saati · Yalnızca görüntüleme</p>
        </div>
        <button className="btn ghost small" type="button" disabled={refreshing || first === 'loading'} onClick={() => void feed.refresh(false)}>
          {refreshing ? 'Yenileniyor…' : 'Yenile'}
        </button>
      </header>
      {refreshError && <p className="err" role="alert">Yenilenemedi, önceki sohbetler gösteriliyor. Yenile düğmesiyle tekrar dene.</p>}
      <div className="tchat-body">
        <div className="tchat-list" aria-busy={first === 'loading'}>
          <input className="tchat-search" type="search" value={query} placeholder="Konuşma veya mesaj ara" aria-label="Konuşma ara"
            onChange={e => setQuery(e.target.value)} />
          {first === 'loading' && <p className="tchat-status" role="status">Sohbetler yükleniyor…</p>}
          {first === 'error' && <div className="tchat-note" role="alert">
            <p>Sohbetler yüklenemedi.</p>
            <button className="btn ghost small" type="button" onClick={() => void feed.refresh(true)}>Tekrar dene</button>
          </div>}
          {first === 'idle' && conversations.length === 0 && <p className="tchat-status" role="status">Son 30 günde öğrenci yazışması yok.</p>}
          {first === 'idle' && conversations.length > 0 && shown.length === 0 && <p className="tchat-status" role="status">
            {listDone ? 'Aramayla eşleşen konuşma yok.' : 'Yüklenen konuşmalarda eşleşme yok. Daha eski kayıtlarda aramak için aşağıdan geçmişi getir.'}</p>}
          <ul className="tchat-items" aria-label="Konuşmalar">
            {shown.map(c => (
              <li key={c.key}>
                <button type="button" className="tchat-item" aria-current={c.key === selected} ref={el => { if (el) itemRefs.current.set(c.key, el); else itemRefs.current.delete(c.key) }}
                  onClick={() => { setSelected(c.key); stick.current = true }}>
                  <span className="tchat-item-top"><strong>{c.aName} ↔ {c.bName}</strong><time dateTime={c.last.at}>{stamp(c.last.at)}</time></span>
                  <span className="tchat-preview">{c.last.senderName}: {preview(c.last)}</span>
                </button>
              </li>
            ))}
          </ul>
          {first === 'idle' && !listDone && <div className="tchat-note">
            <p>{moreLoad === 'error' ? 'Eski konuşmalar yüklenemedi.' : 'Liste yüklenen kayıtlara göre. Daha eski konuşmalar eksik olabilir.'}</p>
            <button className="btn ghost small" type="button" disabled={moreLoad === 'loading' || refreshing} onClick={() => void feed.more()}>
              {moreLoad === 'loading' ? 'Getiriliyor…' : moreLoad === 'error' ? 'Tekrar dene' : 'Daha eski konuşmaları getir'}
            </button>
          </div>}
        </div>
        <div className="tchat-thread">
          {!current ? <p className="tchat-empty">{selected ? 'Bu konuşma listede artık yok.' : 'Soldan bir konuşma seç.'}</p> : <>
            <div className="tchat-thread-head">
              <button className="btn ghost small tchat-back" type="button" onClick={() => { backTo.current = current.key; setSelected(null) }}>Geri</button>
              <h3 className="tchat-title" ref={headRef} tabIndex={-1}>{current.aName} ↔ {current.bName}</h3>
            </div>
            <div className="tchat-msgs" ref={msgsRef} role="log" aria-label={`${current.aName} ve ${current.bName} yazışması`}
              onScroll={e => { const b = e.currentTarget; stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 40 }}>
              {!pairComplete && <>
                <p className="tchat-note" role="status">Bu konuşmanın daha eski mesajları yüklenmemiş olabilir.</p>
                <button className="btn ghost small tchat-older" type="button" disabled={pair?.load === 'loading' || refreshing} onClick={() => void loadPair(current)}>
                  {pair?.load === 'loading' ? 'Getiriliyor…' : pair?.load === 'error' ? 'Tekrar dene' : 'Eski mesajları getir'}
                </button>
                {pair?.load === 'error' && <p className="err" role="alert">Eski mesajlar yüklenemedi.</p>}
              </>}
              <Messages conversation={current} />
            </div>
          </>}
        </div>
      </div>
    </section>
  )
}

function Messages({ conversation: c }: { conversation: Conversation }) {
  const days = c.messages.map(m => dayFormat.format(new Date(m.at)))
  return <>{c.messages.map((m, i) => {
    const receipt = receiptStatus(m)
    const head = i === 0 || days[i] !== days[i - 1] ? <div className="tchat-day">{days[i]}</div> : null
    return <Fragment key={m.id}>{head}
      <div className="tchat-msg" data-side={m.senderId === c.aId ? 'a' : 'b'}>
        <div className="tchat-meta">
          <strong>{m.senderName}</strong>
          <small><time dateTime={m.at} title={`Gönderim: ${stamp(m.at)}`}>{timeFormat.format(new Date(m.at))}</time>
            {receipt === 'rejected' ? ' · İletilmedi' : receipt === 'pending' ? ' · Beklemede (geçmiş kayıt)'
              : receipt === 'read' ? <> · <time dateTime={m.readAt as string} title={`Okuma: ${stamp(m.readAt as string)}`} aria-label={`Okundu, ${stamp(m.readAt as string)}`}>Okundu</time></>
              : receipt === 'unread' ? ' · Henüz okunmadı' : ''}</small>
        </div>
        <p className="tchat-bubble" data-empty={m.body ? undefined : ''}>{m.body ?? 'Mesajın içeriği artık görünmüyor.'}</p>
      </div>
    </Fragment>
  })}</>
}
