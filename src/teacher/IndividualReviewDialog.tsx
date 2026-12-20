import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { api } from '../data/api'
import type { TaskMedia, TeacherTask } from '../data/types'
import { validateTaskMedia } from '../data/taskMedia'
import type { Item } from './individualSummary'
import { buildTaskSteps, stepDisplayTitle, type TaskStep } from '../student/taskSequence'
import { StepContent } from '../student/TaskSteps'
import { Icon } from '../ui/Icon'
import './results.css'
import './individualReview.css'

type Selection = { key: string; pos: number; requested: string | null }

function itemKey(item: Item) {
  return JSON.stringify([item.task.id, item.recipient.student_id])
}

// A receipt change invalidates the mounted player, including an in-flight request.
function receiptKey(item: Item) {
  return JSON.stringify([itemKey(item), item.task.kind, item.task.instruction, item.recipient.submitted_at, item.recipient.expires_at])
}

function select(items: Item[], index: number, request: boolean): Selection {
  const pos = Math.min(Math.max(Number.isFinite(index) ? Math.trunc(index) : 0, 0), Math.max(0, items.length - 1))
  const item = items[pos]
  return { key: item ? itemKey(item) : '', pos, requested: item && request ? receiptKey(item) : null }
}

// Öğrencinin gördüğü içerik ekranları; hazırlık, gönder, fotoğraf çek ve kontrol ekranları ile boş okuma atlanır.
function contentScreens(task: TeacherTask): TaskStep[] {
  const steps = buildTaskSteps(task)
  if (task.kind === 'audio') return steps.filter(step => step.record)
  const screens = steps
    .filter(step => ['read', 'question', 'count', 'think', 'write'].includes(step.kind))
    .filter(step => step.kind !== 'read' || step.lines.length > 0 || Boolean(step.text))
  if (screens.length) return screens
  const other = steps.filter(step => step.kind === 'check' || step.kind === 'photo')
  return other.length ? other : [{ kind: 'read', title: 'Ödev', lines: [], text: task.instruction.trim() }]
}

function ReceiptMedia({ item, studentName, autoLoad, shared, screenIndex, screenCount }: {
  item: Item; studentName: string; autoLoad: boolean; shared: string; screenIndex: number; screenCount: number
}) {
  const { task, recipient } = item
  const expires = Date.parse(recipient.expires_at ?? '')
  const [now, setNow] = useState(Date.now)
  const [attempt, setAttempt] = useState(autoLoad ? 1 : 0)
  const [media, setMedia] = useState<TaskMedia>('')
  const [badClips, setBadClips] = useState<number[]>([])
  const [failed, setFailed] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const audio = useRef<HTMLAudioElement>(null)
  const submitted = Boolean(recipient.submitted_at)
  const available = submitted && expires > now
  const multiple = Array.isArray(media)
  const aligned = !multiple || media.length === screenCount
  const url = multiple ? (aligned ? media[screenIndex] : '') : media
  const playerKey = multiple ? screenIndex : 'shared'
  const clipFailed = multiple && badClips.includes(screenIndex)

  // Recheck on expiry and on returning to the page (background timers can be throttled).
  useEffect(() => {
    const boundary = submitted ? expires : 0
    let timer: number | undefined
    function refresh() {
      window.clearTimeout(timer)
      const time = Date.now()
      setNow(time)
      if (submitted && !(expires > time)) {
        audio.current?.pause()
        setMedia('')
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
  }, [submitted, expires])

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
        else {
          validateTaskMedia(task.kind, result)
          setMedia(result)
        }
      } catch {
        if (active && Date.now() < expires) setFailed(true)
      }
    })
    return () => { active = false }
  }, [attempt, available, expires, task.id, task.kind, recipient.student_id])

  // Removing an audio element alone can leave a detached player audible.
  useLayoutEffect(() => {
    const player = audio.current
    return () => { player?.pause() }
  }, [available, url, playerKey])

  function failMedia() {
    audio.current?.pause()
    if (multiple) setBadClips(previous => [...previous, screenIndex])
    else {
      setMedia('')
      setExpanded(false)
      setFailed(true)
    }
  }

  function retry() {
    if (!submitted || Date.now() >= expires) return
    audio.current?.pause()
    setMedia('')
    setBadClips([])
    setExpanded(false)
    setFailed(false)
    setAttempt(value => value + 1)
  }

  return <section className={'ir-answer' + (expanded && available && url ? ' ir-expanded' : '')} aria-label="Verdiği cevap">
    <div className="ir-answer-head">
      <h4>Verdiği cevap</h4>
      {shared && available && media && !multiple && <span className="ir-shared">{shared}</span>}
    </div>
    {!available ? <p className="res-note" role="status">{submitted ? 'Dosyanın saklama süresi doldu.' : 'Öğrenci henüz cevap göndermedi.'}</p>
      : failed || !aligned || clipFailed ? <div className="ir-load-state" role="status">
        <p className="res-note">Cevap dosyası açılamadı.</p>
        <button type="button" className="btn small ghost" onClick={retry}>Tekrar dene</button>
      </div> : url ? task.kind === 'audio'
        ? <audio key={playerKey} ref={audio} controls preload="metadata" src={url} aria-label={`${studentName} ses kaydı`} onError={failMedia} />
        : <div className="ir-photo">
          <button type="button" className="btn small ghost" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
            {expanded ? 'Fotoğrafı küçült' : 'Fotoğrafı büyüt'}
          </button>
          <img src={url} alt={`${studentName} ödev fotoğrafı`} onError={failMedia} />
        </div>
        : attempt ? <p className="res-note" role="status">Açılıyor…</p>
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
  const jump = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const closeRef = useRef(onClose)
  const titleId = useId()
  const [local, setLocal] = useState({ key: selection.key, n: 0 })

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

  const groups = currentItems.map(i => contentScreens(i.task))
  const starts = [0]
  for (const group of groups) starts.push(starts[starts.length - 1] + group.length)
  const total = starts[groups.length]
  const screens = pos >= 0 ? groups[pos] : []
  const n = Math.min(local.key === selection.key ? local.n : 0, Math.max(0, screens.length - 1))
  const current = pos >= 0 ? starts[pos] + n : -1
  const screen = screens[n]
  const first = starts[pos] + 1
  const last = starts[pos] + screens.length

  useEffect(() => {
    const active = jump.current?.querySelector<HTMLElement>('[aria-current="true"]')
    if (active) active.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [current])

  function go(index: number) {
    if (index < 0 || index >= total || index === current) return
    const target = starts.findIndex(start => start > index) - 1
    if (target !== pos) {
      dialog.current?.querySelector('audio')?.pause()
      setSelection(select(currentItems, target, true))
    }
    setLocal({ key: itemKey(currentItems[target]), n: index - starts[target] })
    body.current?.scrollTo({ top: 0 })
  }

  function onKey(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.target instanceof HTMLAudioElement) return
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      go(current + (e.key === 'ArrowRight' ? 1 : -1))
    }
  }

  return <dialog ref={dialog} className="res-dialog ir-dialog" aria-labelledby={titleId} onKeyDown={onKey}
    onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === dialog.current) close() }}>
    <div className="res-dlg-in">
      <header className="res-dlg-head">
        <h2 id={titleId}>{item ? `${studentName} · ${item.task.title}` : studentName}</h2>
        <button ref={closeButton} type="button" className="btn small res-close" onClick={close}>Kapat</button>
      </header>
      {total > 1 && <div ref={jump} className="res-jump ir-jump" role="group" aria-label="Hızlı soru geçişi">
        {Array.from({ length: total }, (_, i) => <button key={i} type="button" className="res-jump-btn"
          aria-label={`Soru ${i + 1}`} aria-current={i === current ? 'true' : undefined} onClick={() => go(i)}>{i + 1}</button>)}
      </div>}
      <div ref={body} className="res-dlg-body" role="region" aria-label="Ödev ve teslim" tabIndex={0}>
        {item && screen ? <article className="res-qcard ir-card" aria-labelledby={titleId}>
          <div className="task-steps ir-step">
            <h3 className="step-title">{stepDisplayTitle(screen)}</h3>
            <StepContent key={current} step={screen} recording readOnly />
          </div>
          <ReceiptMedia key={receipt} item={item} studentName={studentName} autoLoad={selection.requested === receipt}
            screenIndex={n} screenCount={screens.length}
            shared={screens.length > 1 ? `${first}–${last}. sorular için tek ${item.task.kind === 'audio' ? 'kayıt' : 'fotoğraf'}` : ''} />
        </article> : <p className="res-empty">Bu öğrencinin ödevi bulunamadı.</p>}
      </div>
      {total > 1 && <nav className="res-nav" aria-label="Sorular arası geçiş">
        <button type="button" className="btn small ghost" aria-label="Önceki soru" disabled={current <= 0} onClick={() => go(current - 1)}>
          <Icon name="back" size={20} /><span className="res-nav-txt">Önceki</span>
        </button>
        <p className="res-pos" aria-live="polite"><b>Soru {current + 1} / {total}</b></p>
        <button type="button" className="btn small" aria-label="Sonraki soru" disabled={current >= total - 1} onClick={() => go(current + 1)}>
          <span className="res-nav-txt">Sonraki</span><Icon name="next" size={20} />
        </button>
      </nav>}
    </div>
  </dialog>
}
