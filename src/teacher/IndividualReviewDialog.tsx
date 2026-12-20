import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { api } from '../data/api'
import type { TeacherTask } from '../data/types'
import { paragraphs, splitInstruction } from '../student/taskSequence'
import { Icon } from '../ui/Icon'
import './results.css'
import './individualReview.css'

type Item = { task: TeacherTask; recipient: TeacherTask['recipients'][number] }
type Selection = { key: string; pos: number; requested: string | null }

function itemKey(item: Item) {
  return JSON.stringify([item.task.id, item.recipient.student_id])
}

// A receipt change invalidates the mounted player, including an in-flight request.
function receiptKey(item: Item) {
  return JSON.stringify([itemKey(item), item.task.kind, item.recipient.submitted_at, item.recipient.expires_at])
}

function select(items: Item[], index: number, request: boolean): Selection {
  const pos = Math.min(Math.max(Number.isFinite(index) ? Math.trunc(index) : 0, 0), Math.max(0, items.length - 1))
  const item = items[pos]
  return { key: item ? itemKey(item) : '', pos, requested: item && request ? receiptKey(item) : null }
}

function formatDate(iso: string) {
  const date = new Date(iso)
  return Number.isFinite(+date) ? date.toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' }) : 'Belirtilmemiş'
}

function AssignedWork({ instruction }: { instruction: string }) {
  const { directions, reading } = splitInstruction(instruction)
  return <section className="ir-panel ir-work" aria-label="Öğrenciye verilen çalışma">
    <h4>Yönerge</h4>
    <p className="ir-directions">{directions || 'Yönerge yok.'}</p>
    {reading && <>
      <h4>Metin ve çalışma</h4>
      <div className="ir-material">
        {paragraphs(reading).map((part, index) => {
          const shapes = !/[\p{L}\p{N}]/u.test(part) && /\S/.test(part)
          return <p key={index} className={shapes ? 'ir-shapes' : undefined}>{part}</p>
        })}
      </div>
    </>}
  </section>
}

function ReceiptMedia({ item, studentName, autoLoad }: { item: Item; studentName: string; autoLoad: boolean }) {
  const { task, recipient } = item
  const expires = Date.parse(recipient.expires_at ?? '')
  const deadline = Date.parse(task.closes_at)
  const [now, setNow] = useState(Date.now)
  const [attempt, setAttempt] = useState(autoLoad ? 1 : 0)
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const audio = useRef<HTMLAudioElement>(null)
  const submitted = Boolean(recipient.submitted_at)
  const available = submitted && expires > now

  // Recheck on expiry and on returning to the page (background timers can be throttled).
  useEffect(() => {
    const boundary = submitted ? expires : deadline
    let timer: number | undefined
    function refresh() {
      window.clearTimeout(timer)
      const time = Date.now()
      setNow(time)
      if (submitted && !(expires > time)) {
        audio.current?.pause()
        setUrl('')
        setExpanded(false)
      }
      if (boundary > time) timer = window.setTimeout(refresh, Math.min(boundary - time, 2_147_483_647))
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [submitted, expires, deadline])

  useLayoutEffect(() => {
    if (!available || !attempt) return
    let active = true
    // StrictMode's discarded mount should never initiate a media request.
    queueMicrotask(async () => {
      if (!active || Date.now() >= expires) return
      try {
        const result = await api.tTaskMedia(task.id, recipient.student_id)
        if (!active || Date.now() >= expires) return
        if (!result) setFailed(true)
        else setUrl(result)
      } catch {
        if (active && Date.now() < expires) setFailed(true)
      }
    })
    return () => { active = false }
  }, [attempt, available, expires, task.id, recipient.student_id])

  // Removing an audio element alone can leave a detached player audible.
  useLayoutEffect(() => {
    const player = audio.current
    return () => { player?.pause() }
  }, [available, url])


  function failMedia() {
    audio.current?.pause()
    setUrl('')
    setExpanded(false)
    setFailed(true)
  }

  function retry() {
    if (!submitted || Date.now() >= expires) return
    setUrl('')
    setExpanded(false)
    setFailed(false)
    setAttempt(value => value + 1)
  }

  const status = submitted ? available ? 'Gönderdi' : 'Saklama süresi doldu' : deadline > now ? 'Bekliyor' : 'Gönderilmedi'
  return <section className={'ir-panel ir-media' + (expanded && available && url ? ' ir-expanded' : '')} aria-label="Öğrencinin teslimi">
    <header className="ir-panel-head">
      <h4>{task.kind === 'audio' ? 'Ses kaydı' : 'Fotoğraf'}</h4>
      <span className={'ir-status' + (available ? ' ir-received' : '')}>{status}</span>
    </header>
    <dl className="ir-dates">
      <div><dt>Son teslim</dt><dd>{formatDate(task.closes_at)}</dd></div>
      {recipient.submitted_at && <div><dt>Gönderdiği zaman</dt><dd>{formatDate(recipient.submitted_at)}</dd></div>}
      {recipient.submitted_at && recipient.expires_at && <div><dt>Saklama bitişi</dt><dd>{formatDate(recipient.expires_at)}</dd></div>}
    </dl>
    {!available ? <p className="res-note" role="status">{submitted ? 'Teslim dosyasına artık erişilemiyor.' : 'Henüz bir teslim yok.'}</p>
      : failed ? <div className="ir-load-state" role="status">
        <p className="res-note">Teslim dosyası açılamadı.</p>
        <button type="button" className="btn small ghost" onClick={retry}>Tekrar dene</button>
      </div> : url ? task.kind === 'audio'
        ? <audio ref={audio} controls preload="metadata" src={url} aria-label={`${studentName} ses kaydı`} onError={failMedia} />
        : <div className="ir-photo">
          <button type="button" className="btn small ghost" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
            {expanded ? 'Fotoğrafı küçült' : 'Fotoğrafı büyüt'}
          </button>
          <img src={url} alt={`${studentName} ödev fotoğrafı`} onError={failMedia} />
        </div>
        : attempt ? <p className="res-note" role="status">Teslim açılıyor…</p>
          : <button type="button" className="btn small" onClick={retry}>Teslimi aç</button>}
  </section>
}

export function IndividualReviewDialog({ studentName, items, initialIndex, onClose }: {
  studentName: string; items: Item[]; initialIndex: number; onClose: () => void
}) {
  // Respect the latest task's recipients if a list refresh removed or updated a receipt.
  const currentItems = items.flatMap(({ task, recipient }) => {
    const current = task.recipients.find(r => r.student_id === recipient.student_id)
    return current ? [{ task, recipient: current }] : []
  })
  const [selection, setSelection] = useState(() => select(currentItems, initialIndex, true))
  const matched = currentItems.findIndex(item => itemKey(item) === selection.key)
  const pos = matched >= 0 ? matched : currentItems.length ? Math.min(selection.pos, currentItems.length - 1) : -1
  const item = currentItems[pos]
  const receipt = item ? receiptKey(item) : ''
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const closeRef = useRef(onClose)
  const titleId = useId()
  const taskTitleId = useId()

  useLayoutEffect(() => { closeRef.current = onClose }, [onClose])
  useLayoutEffect(() => {
    const d = dialog.current
    if (!d) return
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (!d.open) d.showModal()
    closeButton.current?.focus()
    return () => {
      if (d.open) d.close()
      previous?.focus()
    }
  }, [])

  // A changed or removed receipt may be opened manually, but must not auto-fetch.
  if ((matched < 0 && selection.key) || (selection.requested !== null && selection.requested !== receipt)) {
    setSelection(select(currentItems, pos, false))
  }

  function close() {
    dialog.current?.querySelector('audio')?.pause()
    closeRef.current()
  }

  function go(index: number) {
    if (index < 0 || index >= currentItems.length || index === pos) return
    dialog.current?.querySelector('audio')?.pause()
    setSelection(select(currentItems, index, true))
    body.current?.scrollTo({ top: 0 })
  }

  return <dialog ref={dialog} className="res-dialog ir-dialog" aria-labelledby={titleId}
    onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === dialog.current) close() }}>
    <div className="res-dlg-in">
      <header className="res-dlg-head">
        <h2 id={titleId}>{studentName}</h2>
        <span className="res-dlg-status">Bireysel ödevler</span>
        <button ref={closeButton} type="button" className="btn small res-close" onClick={close}>Kapat</button>
      </header>
      <div ref={body} className="res-dlg-body" role="region" aria-label="Ödev ve teslim" tabIndex={0}>
        {item ? <article className="res-qcard ir-card" aria-labelledby={taskTitleId}>
          <header className="ir-task-head">
            <h3 id={taskTitleId}>{item.task.title}</h3>
          </header>
          <div className="ir-columns">
            <AssignedWork instruction={item.task.instruction} />
            <ReceiptMedia key={receipt} item={item} studentName={studentName} autoLoad={selection.requested === receipt} />
          </div>
        </article> : <p className="res-empty">Bu öğrencinin ödevi bulunamadı.</p>}
      </div>
      {currentItems.length > 1 && <nav className="res-nav" aria-label="Bireysel ödevler arası geçiş">
        <button type="button" className="btn small ghost" aria-label="Önceki ödev" disabled={pos <= 0} onClick={() => go(pos - 1)}>
          <Icon name="back" size={20} /><span className="res-nav-txt">Önceki</span>
        </button>
        <p className="res-pos" aria-live="polite"><b>Ödev {pos + 1} / {currentItems.length}</b></p>
        <button type="button" className="btn small" aria-label="Sonraki ödev" disabled={pos >= currentItems.length - 1} onClick={() => go(pos + 1)}>
          <span className="res-nav-txt">Sonraki</span><Icon name="next" size={20} />
        </button>
      </nav>}
    </div>
  </dialog>
}
