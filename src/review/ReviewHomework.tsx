// Tekrar ödevi: giriş, kısa not, tek soru paneli, eksik kontrolü ve "Ödevi bitir" onayı.
// Gerçek öğrencide de yerel öğretmen denemesinde de aynı bileşen çalışır.
import { useEffect, useRef, useState } from 'react'
import { errText, type StudentHome } from '../data/types'
import { Avatar, peekMetrics, skinColor, type Look } from '../avatar/Avatar'
import { Icon } from '../ui/Icon'
import { Modal } from '../ui/Modal'
import { useVisit } from '../student/activity'
import { useProgress } from '../student/useProgress'
import { markOpened, topicKey } from '../student/homework'
import { topicsFor } from '../student/topics'
import { PREVIEW_TOKEN, useStudentPreview, type DraftStore } from '../student/previewContext'
import { clearReviewDraft, loadReviewDraft, saveReviewDraft, memoryDrafts, taskText, type ReviewGrade, type ReviewItem } from './ReviewBank'
import { ReviewQuestion } from './ReviewItems'
import { ReviewNote } from './ReviewNote'
import { WeekNote } from './WeekNote'
import { WeekClock } from './WeekClock'
import './review.css'
import './week.css'

type A = NonNullable<StudentHome['assignment']>
type Phase = 'intro' | 'note' | 'work'
const PEEK = 138

const SYNC_TEXT: Record<string, string> = {
  saving: 'Kaydediliyor…', saved: 'Kaydedildi',
  retry: 'Kaydedilemedi, tekrar denenecek', offline: 'İnternet yok, gelince kaydedilecek', error: 'Kaydedilemedi (cevapların bu cihazda duruyor)',
}

/**
 * token: gerçek oturum, PREVIEW_TOKEN (öğretmenin öğrenci önizlemesi) ya da null (yerel deneme).
 * Yalnız gerçek oturumda tam cevaplar sunucuya eşitlenir; yarım eşleştirme hiçbir yerde cevap sayılmaz.
 */
export function ReviewHomework({ items, assignment, me, token, drafts: externalDrafts, local = false, topicStart, onCancel, onSubmit }: {
  items: ReviewItem[]; assignment: A; me: StudentHome['me']; token: string | null
  drafts?: DraftStore; local?: boolean; topicStart?: number
  onCancel: () => void; onSubmit: (answers: Record<string, number>) => Promise<void>
}) {
  const grade = me.grade as ReviewGrade
  const preview = useStudentPreview(token)
  const live = !!token && !preview
  const [isolatedDrafts] = useState(memoryDrafts)
  const drafts = live ? externalDrafts : externalDrafts ?? preview?.drafts ?? isolatedDrafts
  const sync = useProgress(live ? token : null, assignment.id, me.id)
  const [draft] = useState(() => loadReviewDraft(me.id, assignment.id, items, drafts))
  const [answers, setAnswers] = useState<Record<string, number>>(draft?.answers ?? {})
  const [partial, setPartial] = useState<Record<string, number[]>>(draft?.partial ?? {})
  const [started, setStarted] = useState(draft?.started ?? false)
  const [phase, setPhase] = useState<Phase>(draft?.started ? 'work' : 'intro')
  const [noteBack, setNoteBack] = useState<Phase>('intro')
  const [i, setI] = useState(() => {
    if (topicStart === undefined) return draft?.i ?? 0
    const end = topicsFor(assignment).find(topic => topic.start > topicStart)?.start ?? items.length
    return draft && draft.i >= topicStart && draft.i < end ? draft.i : topicStart
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [ask, setAsk] = useState(false)
  const [nod, setNod] = useState(0)
  const sending = useRef(false)
  const saved = useRef(draft !== null)
  const q = items[i]
  const newWeek = items[0].id.startsWith('sunu2-')
  const subjectPrefix = q.subject ? `${q.subject} · ` : ''
  const questionText = newWeek && subjectPrefix && q.text.startsWith(subjectPrefix)
    ? q.text.slice(subjectPrefix.length) : q.text
  const title = newWeek
    ? (grade === 3 ? 'Saatler, trafik ve yazım' : 'Okuma, sağlığımız ve çarpma')
    : (grade === 3 ? 'Büyük harf, nokta ve soru işareti' : 'Çarpmada yer değiştirme ve parantez')

  useVisit(token ?? PREVIEW_TOKEN, ['homework_open', assignment.id])
  useVisit(token ?? PREVIEW_TOKEN, phase === 'work' ? ['question', String(i + 1)] : null)
  // Ana sayfadaki "Yeni" ünlemi sönsün (yerel denemede hiçbir yere yazılmaz).
  useEffect(() => {
    for (const t of topicsFor(assignment)) {
      const key = topicKey(assignment.id, t.start)
      if (preview) preview.opened.add(key)
      else if (live) markOpened(me.id, key)
    }
  }, [live, preview, me.id, assignment])

  useEffect(() => {
    if (sending.current) return
    const any = started || Object.keys(answers).length > 0 || Object.keys(partial).length > 0
    if (any) { saveReviewDraft(me.id, assignment.id, { answers, partial, i, started }, drafts); saved.current = true }
    else if (saved.current) { clearReviewDraft(me.id, assignment.id, drafts); saved.current = false }
  }, [answers, partial, i, started, me.id, assignment.id, drafts])

  const { update: syncUpdate, flush: syncFlush } = sync
  useEffect(() => { syncUpdate(answers) }, [answers, syncUpdate])
  useEffect(() => { window.scrollTo(0, 0) }, [i, phase])

  const missing = items.filter((x) => answers[x.id] === undefined)
  const last = i === items.length - 1

  function setAnswer(k: number | undefined) {
    if (sending.current || ask) return
    setAnswers((cur) => {
      const next = { ...cur }
      if (k === undefined) delete next[q.id]; else next[q.id] = k
      return next
    })
    if (k !== undefined) { setNod((v) => v + 1); setErr('') }
  }
  function setPart(links: number[] | undefined) {
    if (sending.current || ask) return
    setPartial((cur) => {
      const next = { ...cur }
      if (links) next[q.id] = links; else delete next[q.id]
      return next
    })
  }
  function begin() { setStarted(true); setPhase('work') }
  function openNote() { setNoteBack(phase); setPhase('note') }
  function exit() { syncFlush(); onCancel() }

  function tryFinish() {
    if (missing.length) {
      const first = items.findIndex((x) => answers[x.id] === undefined)
      const half = missing.filter((x) => partial[x.id]).length
      setErr(`${missing.length} soru eksik${half ? ` (${half} tanesi yarım)` : ''}. Seni ilk eksik soruya götürdüm.`)
      setI(first)
      return
    }
    setAsk(true)
  }
  async function finish() {
    if (sending.current) return
    sending.current = true
    syncFlush()
    setAsk(false); setBusy(true); setErr('')
    try {
      await onSubmit({ ...answers })
      clearReviewDraft(me.id, assignment.id, drafts)
    } catch (e) {
      setErr(errText(e)); setBusy(false); sending.current = false
    }
  }

  const hud = (
    <div className="q-hud rv-hud">
      <button className="icon-btn" disabled={busy} onClick={phase === 'note' ? () => setPhase(noteBack) : exit} aria-label={phase === 'note' ? 'Geri' : 'Çık'}><Icon name={phase === 'note' ? 'back' : 'x'} size={24} /></button>
      {phase === 'work' ? (
        <div className="rv-dots">
          {items.map((x, n) => (
            <button key={x.id} type="button" disabled={busy}
              className={(n === i ? 'cur ' : '') + (answers[x.id] !== undefined ? 'done' : partial[x.id] ? 'rv-half' : '')}
              onClick={() => { setErr(''); setI(n) }}
              aria-label={`${n + 1}. soru${answers[x.id] !== undefined ? ', cevaplandı' : partial[x.id] ? ', yarım' : ''}`} aria-current={n === i ? 'step' : undefined} />
          ))}
        </div>
      ) : <span className="grow" />}
      {phase === 'work' && <button type="button" className="btn small blue rv-note-btn" disabled={busy} onClick={openNote}><Icon name={grade === 4 ? 'play' : 'pencil'} size={20} />{grade === 4 ? 'Örnek' : 'Not'}</button>}
    </div>
  )
  const tag = local ? <p className="rv-local" role="note">Yerel öğretmen denemesi · hiçbir şey kaydedilmez</p> : null

  if (phase === 'intro') return (
    <div className="page narrow rv-page">
      {hud}{tag}
      <section className="panel rv-intro" aria-labelledby="rv-intro-title">
        <Avatar animal={me.animal} equipped={me.equipped} seed={me.id} gender={me.gender} size={112} frame={false} mood="happy" />
        <h1 id="rv-intro-title">{title}</h1>
        <p className="rv-sub">{grade}. sınıf · {items.length} soru ve bir oyun</p>
        <ul className="rv-ready">
          <li><span className="rv-ic"><Icon name="pencil" size={26} /></span><span><b>Kalemini ve defterini hazırla.</b></span></li>
          <li><span className="rv-ic"><Icon name="star" size={26} /></span><span><b>Bu çalışmaya not verilmeyecek.</b></span></li>
          <li><span className="rv-ic"><Icon name="eye" size={26} /></span><span><b>Kopya çekmeden kendi başına dene.</b> Yanlış yapabilirsin.</span></li>
        </ul>
        <div className="rv-intro-go">
          {!newWeek && grade === 4 ? <>
            <button type="button" className="btn purple" onClick={begin}>Sorulara başla<Icon name="next" size={22} /></button>
            <button type="button" className="btn ghost" onClick={openNote}><Icon name="play" size={22} />Örneği izle</button>
          </> : <>
            <button type="button" className="btn purple" onClick={openNote}><Icon name="play" size={22} />{grade === 3 ? 'Kısa notu izle' : 'Örneği izle'}</button>
            <button type="button" className="btn ghost" onClick={begin}>{newWeek ? 'Sorulara başla' : 'Notu geç, başla'}<Icon name="next" size={22} /></button>
          </>}
        </div>
      </section>
    </div>
  )

  if (phase === 'note') return (
    <div className="page narrow rv-page">
      {hud}{tag}
      {newWeek
        ? <WeekNote grade={grade} doneLabel={noteBack === 'work' ? `${i + 1}. soruya dön` : 'Sorulara başla'} onDone={begin} />
        : <ReviewNote grade={grade} doneLabel={noteBack === 'work' ? `${i + 1}. soruya dön` : 'Sorulara başla'} onDone={begin} />}
    </div>
  )

  const pk = peekMetrics(PEEK)
  const look: Look = { x: 0, y: 0.9 }
  return (
    <div className={'page narrow q-page rv-page' + (newWeek ? ' rv-week-page' : grade === 4 ? ' rv-math-page' : ' rv-turkish-page')}>
      {hud}{tag}
      <p className="q-count display pop rv-count-title">Soru {i + 1} / {items.length}</p>
      <p role="status" aria-live="polite" className="rv-sync">{live ? SYNC_TEXT[sync.status] ?? '' : ''}</p>

      <div className="peek-wrap" style={{ marginTop: pk.room + 18 }}>
        <div className={'peeker' + (busy ? ' hop' : '')} key={'p' + i} style={{ top: -pk.offset }}>
          <div className={'peek-nod' + (nod ? ' n' + (nod % 2) : '')}>
            <Avatar animal={me.animal} equipped={{ ...me.equipped, bg: undefined }} size={PEEK} seed={me.id} gender={me.gender} frame={false} look={look} mood={busy ? 'happy' : 'idle'} />
          </div>
        </div>
        <span className="paw l" style={{ background: skinColor(me.equipped, me.id, me.gender) }} />
        <span className="paw r" style={{ background: skinColor(me.equipped, me.id, me.gender) }} />
        <section className={'panel question rv-q rv-kind-' + q.kind + (!newWeek && grade === 4 ? ' rv-math' : '')} key={q.id} aria-labelledby={'rv-q-' + i}>
          {newWeek && q.subject && <p className="week-subject">{q.subject}</p>}
          {((newWeek && q.kind !== 'choice') || (grade === 3 && q.kind !== 'match' && q.kind !== 'choice')) && <p className="rv-task"><Icon name="target" size={18} />{taskText(q)}</p>}
          <p className={q.id === 'sunu1-4-11' ? 'rv-screen-reader' : questionText.length > 90 ? 'q-text big rv-long' : 'q-text big'} id={'rv-q-' + i}>{questionText}</p>
          {newWeek && q.clock && <WeekClock time={q.clock} />}
          {q.kind === 'choice' && q.scene && <p className="rv-board rv-choice-scene">{q.scene}</p>}
          <ReviewQuestion q={q} answer={answers[q.id]} partial={partial[q.id]} disabled={busy}
            onAnswer={setAnswer} onPartial={setPart} />
        </section>
      </div>

      {err && <p className="rv-error" role="status">{err}</p>}
      <div className="q-nav">
        <button className="btn ghost" disabled={busy || i === 0} onClick={() => { setErr(''); setI(i - 1) }} aria-label="Geri"><Icon name="back" size={24} /></button>
        {!last
          ? <button className="btn purple big" disabled={busy} onClick={() => { setErr(''); setI(i + 1) }}>{answers[q.id] === undefined ? 'Şimdilik geç' : 'İleri'}<Icon name="next" size={26} /></button>
          : <button className="btn big" disabled={busy} onClick={tryFinish}>{busy ? 'Gönderiliyor…' : <><Icon name="flag" size={28} />Ödevi bitir</>}</button>}
      </div>

      {ask && (
        <Modal ribbon="Son adım" title="Ödevi bitirelim mi?" onClose={() => setAsk(false)}>
          <p className="muted">{local ? 'Bu yerel deneme. Cevaplar hiçbir yere gitmez.' : token === PREVIEW_TOKEN ? 'Cevapların yalnızca bu denemede görünür.' : 'Bitirince cevaplarını değiştiremezsin.'} Ardından oyun açılacak.</p>
          <div className="row">
            <button className="btn" onClick={finish}><Icon name="flag" size={24} />Ödevi bitir</button>
            <button className="btn ghost" onClick={() => setAsk(false)}>Bir bakayım</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
