import { useEffect, useMemo, useRef, useState } from 'react'
import { errText, type Equipped, type Gender, type StudentHome } from '../data/types'
import { Avatar, peekMetrics, skinColor, type Look, type Mood } from '../avatar/Avatar'
import { Icon } from '../ui/Icon'
import { Activity } from '../winter/Activity'
import { winterContent } from '../winter/model'
import { Notes } from '../winter/Notes'
import { questionDisplay } from './questionDisplay'
import { report, useVisit } from './activity'
import { Modal } from '../ui/Modal'
import { topicsFor } from './topics'
import { useProgress } from './useProgress'
import { localDraftKey, questionDraftScope } from './draftScope'
import { markOpened, topicKey } from './homework'
import { PREVIEW_TOKEN, useStudentPreview, type DraftStore } from './previewContext'
import { matchMotionWeek } from '../motion/IntegrationWeek'
import { Stage } from '../motion/Stage'
import type { StageProps } from '../motion/model'
import '../motion/Integration.css'

type A = NonNullable<StudentHome['assignment']>

// Avatar kartın üst kenarından soruya bakar. Seçilen şıkkın doğru olup olmadığını BİLMEZ ve belli etmez:
// her seçimde aynı tepkiyi verir (o yöne bakar, başını sallar).
const PEEK = 180

// Taslak: sayfa yenilenir ya da çocuk çıkarsa işaretlediği cevaplar telefonda kalır.
type Draft = { answers: Record<string, number>; i: number }
// r2 cevapları aynı assignment.id kullansa da eski q1…q40 taslağından ayrı kalır.
// Eski anahtar biçimini korumak, mevcut kayıtları taşımadan olduğu yerde bırakır.
export function loadDraft(studentId: string, a: A, store?: DraftStore): Draft | null {
  try {
    const raw = (store ?? localStorage).getItem(localDraftKey(studentId, a.id, questionDraftScope(a.questions)))
    if (!raw) return null
    const d = JSON.parse(raw) as Draft
    // Öğretmen soruyu değiştirdiyse artık var olmayan soru/şık cevaplarını at.
    const answers: Record<string, number> = {}
    for (const q of a.questions) {
      const k = d.answers?.[q.id]
      if (Number.isInteger(k) && k >= 0 && k < q.options.length) answers[q.id] = k
    }
    if (!Object.keys(answers).length) return null
    return { answers, i: Math.min(Math.max(0, d.i | 0), a.questions.length - 1) }
  } catch { return null }
}
function saveDraft(studentId: string, assignmentId: string, d: Draft, store?: DraftStore, scope: 'r2' | 'legacy' = 'legacy') {
  try { (store ?? localStorage).setItem(localDraftKey(studentId, assignmentId, scope), JSON.stringify(d)) } catch { /* boş */ }
}
export function clearDraft(studentId: string, assignmentId: string, store?: DraftStore, scope: 'r2' | 'legacy' = 'legacy') {
  try { (store ?? localStorage).removeItem(localDraftKey(studentId, assignmentId, scope)) } catch { /* boş */ }
}

const SYNC_TEXT: Record<string, string> = {
  saving: 'Kaydediliyor…', saved: 'Kaydedildi',
  retry: 'Kaydedilemedi, tekrar denenecek', offline: 'İnternet yok, gelince kaydedilecek', error: 'Kaydedilemedi (cevapların bu cihazda duruyor)',
}

function QuestionStage(props: StageProps) {
  // Cevap değişince aynı sorunun anlatım durumunu sıfırlama.
  const [intro] = useState(props.intro)
  return <Stage {...props} intro={intro} />
}

export function Quiz({ token, trialDrafts, assignment, onSubmit, onCancel, animal, equipped, seed, gender, startIndex }: {
  assignment: A; onSubmit: (answers: Record<string, number>) => Promise<void>; onCancel: () => void
  animal: string; equipped: Equipped; seed: string; gender?: Gender | null; startIndex?: number
} & ({ token: string; trialDrafts?: never } | { token: null; trialDrafts: DraftStore })) {
  const qs = assignment.questions
  const preview = useStudentPreview(token)
  const drafts = trialDrafts ?? preview?.drafts
  const draftScope = questionDraftScope(assignment.questions)
  // Önizleme ve deneme taslağı sunucuya hiç yazılmaz (null).
  const sync = useProgress(preview || trialDrafts ? null : token, assignment.id, seed, draftScope)
  const [draft] = useState(() => loadDraft(seed, assignment, drafts))
  const [answers, setAnswers] = useState<Record<string, number>>(draft?.answers ?? {})
  const winter = useMemo(() => winterContent(assignment), [assignment])
  const topics = topicsFor(winter ? { ...assignment, title: winter.title } : assignment)
  const split = topics.length > 1
  const topicAt = (k: number) => Math.max(0, topics.filter((x) => x.start <= k).length - 1)
  const endOf = (n: number) => topics[n + 1]?.start ?? qs.length
  // Konudaki ilk cevapsız soru; hepsi cevaplıysa -1.
  const openIn = (n: number) => qs.findIndex((x, k) => k >= topics[n].start && k < endOf(n) && answers[x.id] === undefined)
  const [i, setI] = useState(() => {
    const n = topicAt(startIndex ?? draft?.i ?? 0)
    const open = openIn(n)
    if (open >= 0) return open
    return draft && topicAt(draft.i) === n ? draft.i : endOf(n) - 1
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [changed, setChanged] = useState(false)
  const [ask, setAsk] = useState<'send' | null>(null)
  const motion = useMemo(() => matchMotionWeek(assignment), [assignment])
  useVisit(token ?? PREVIEW_TOKEN, ['homework_open', assignment.id])
  useVisit(token ?? PREVIEW_TOKEN, ['question', String(i + 1)])
  const q = qs[i]
  const order = motion?.optionOrder[i]
  const stageOptions = useMemo(() => order?.map(k => q.options[k]), [order, q.options])
  useEffect(() => { if (motion || winter) window.scrollTo(0, 0) }, [i, motion, winter])
  const t = topicAt(i)
  const from = split ? topics[t].start : 0
  // Başla, Diğer konu ve Geri aynı yoldan geçer. Görülmeyen konuyu okundu sayma.
  useEffect(() => {
    const key = topicKey(assignment.id, from)
    if (preview) preview.opened.add(key)
    else if (token !== null) markOpened(seed, key)
  }, [preview, seed, assignment.id, from, token])
  const to = split ? endOf(t) : qs.length
  const last = i === to - 1
  const blanks = qs.filter((x) => answers[x.id] === undefined).length
  const [look, setLook] = useState<Look>({ x: 0, y: 0.9 })
  const [mood, setMood] = useState<Mood>('idle')
  const [nod, setNod] = useState(0)
  const lastAct = useRef(Date.now())
  const sending = useRef(false)
  const hasSavedDraft = useRef(draft !== null)

  useEffect(() => {
    if (Object.keys(answers).length) {
      saveDraft(seed, assignment.id, { answers, i }, drafts, draftScope)
      hasSavedDraft.current = true
    } else if (hasSavedDraft.current) {
      clearDraft(seed, assignment.id, drafts, draftScope)
      hasSavedDraft.current = false
    }
  }, [answers, i, seed, assignment.id, drafts, draftScope])

  // Yerel geri yükleme dahil her cevap değişiminde tam harita; fark yoksa istek çıkmaz.
  const { update: syncUpdate, flush: syncFlush } = sync
  useEffect(() => { syncUpdate(answers) }, [answers, syncUpdate])

  // Yeni soruda: soruya bak.
  useEffect(() => {
    if (motion) return
    setLook({ x: 0, y: 0.9 }); setMood('idle'); lastAct.current = Date.now()
  }, [i, motion])
  // Boşta kalınca ara sıra etrafa / çocuğa bakar.
  useEffect(() => {
    if (motion) return
    const t = setInterval(() => {
      if (Date.now() - lastAct.current < 3500) return
      const r = Math.random()
      setLook(r < 0.35 ? { x: 0, y: -0.5 } : r < 0.6 ? { x: -0.7, y: 0.6 } : r < 0.8 ? { x: 0.7, y: 0.6 } : { x: 0, y: 0.9 })
    }, 2200)
    return () => clearInterval(t)
  }, [motion])

  function pick(k: number | undefined) {
    if (sending.current || ask) return
    setAnswers(current => {
      if (k !== undefined) return { ...current, [q.id]: k }
      const next = { ...current }
      delete next[q.id]
      return next
    })
    setErr('')
    if (k === undefined) return
    if (token !== null) report(token, ['answer', `${i + 1} ${'ABCD'[k]}`])
    if (motion) return
    lastAct.current = Date.now()
    const n = q.options.length
    setLook(q.type === 'tf' ? { x: k === 0 ? -0.9 : 0.9, y: 0.9 } : { x: 0.25, y: 0.5 + (k / Math.max(1, n - 1)) * 0.5 })
    setNod((v) => v + 1)
  }
  const peekSize = winter ? 128 : PEEK
  const portrait = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!winter || !portrait.current) return
    const host = portrait.current
    // Alt yüz ile göz katmanlarının farklı karelerde görünmesini önle.
    let active = true
    const check = () => {
      const images = [...host.querySelectorAll<HTMLImageElement>('.av-head img, .av-stage img')]
      if (images.length && images.every(image => image.complete && image.naturalWidth)) {
        void Promise.all(images.map(image=>image.decode())).then(()=>{
          if (active && images.every(image=>image.isConnected)) host.dataset.ready = 'true'
        }).catch(()=>{})
      } else if (!host.querySelector('.av-head') && host.querySelector('.avatar')) {
        host.dataset.ready = 'true'
      }
    }
    const observer = new MutationObserver(check)
    observer.observe(host, {childList:true,subtree:true})
    host.addEventListener('load',check,true)
    check()
    return ()=>{active = false; observer.disconnect();host.removeEventListener('load',check,true)}
  },[winter])
  const pk = peekMetrics(peekSize)
  const hand = skinColor(equipped, seed, gender)

  // İleri atlanmaz: yalnız cevaplananlar ve sıradaki soru açılır.
  const frontier = openIn(t)
  const answered = answers[q.id] !== undefined
  const nextTopic = split ? topics.findIndex((_, n) => n !== t && openIn(n) >= 0) : -1
  // Konunun başından geri: diğer konuda daha önce verilen son cevaba döner.
  const prev = i > from ? i - 1
    : !split ? -1
    : qs.reduce((found, x, k) => {
      const n = topicAt(k)
      const open = openIn(n)
      return n !== t && answers[x.id] !== undefined && (open < 0 || k < open) ? k : found
    }, -1)

  function trySend() {
    if (blanks > 0) {
      setErr(`${blanks} ${blanks === 1 ? 'soru boş kaldı. Önce onu cevapla.' : 'soru boş kaldı. Önce onları cevapla.'}`)
      setI(qs.findIndex((x) => answers[x.id] === undefined))
      return
    }
    setAsk('send')
  }
  async function send() {
    if (sending.current) return
    sending.current = true
    syncFlush()
    setAsk(null); setBusy(true); setErr(''); setMood('happy')
    try {
      await onSubmit(answers)
      clearDraft(seed, assignment.id, drafts, draftScope)
    } catch (e) {
      if (e instanceof Error && e.message === 'ODEV_SURUMU_DEGISTI') setChanged(true)
      else setErr(errText(e))
      setBusy(false)
      sending.current = false
    }
  }

  return (
    <div className={'page narrow q-page' + (winter ? ' winter-page' : '')}>
      <div className="q-hud">
        <button className="icon-btn" disabled={busy} onClick={() => { syncFlush(); onCancel() }} aria-label="Çık"><Icon name="x" size={24} /></button>
        <div className="q-steps">
          {qs.slice(from, to).map((x, n) => (
            <button key={x.id} className={(from + n === i ? 'cur ' : '') + (answers[x.id] !== undefined ? 'done' : '')} disabled={busy || (frontier >= 0 && from + n > frontier)} onClick={() => setI(from + n)} aria-label={`${n + 1}. soru`} />
          ))}
        </div>
      </div>
      <p className="q-count display pop">{split ? `${topics[t].title} · ` : ''}Soru {i - from + 1} / {to - from}</p>
      <p role="status" aria-live="polite" style={{ margin: '0 0 4px', minHeight: 16, fontSize: 12, textAlign: 'center', opacity: 0.65 }}>{SYNC_TEXT[sync.status] ?? ''}</p>

      {motion && order && stageOptions ? (
        <fieldset className="motion-quiz-stage" disabled={busy || ask !== null} aria-label="Sesli soru sahnesi">
          <QuestionStage key={q.id} grade={motion.grade} index={i} options={stageOptions}
            answer={answered ? order.indexOf(answers[q.id]) : undefined}
            onPick={k => pick(k === undefined ? undefined : order[k])}
            intro={!answered && (i === 0 || i === 5)} />
        </fieldset>
      ) : <div className="peek-wrap" style={{ marginTop: pk.room + 26 }}>
        <div className={'peeker' + (busy ? ' hop' : '')} ref={portrait} key={winter ? 'winter' : 'p' + i} style={{ top: -pk.offset }}>
          <div className={'peek-nod' + (nod ? ' n' + (nod % 2) : '')}>
            <Avatar animal={animal} equipped={{ ...equipped, bg: undefined }} size={peekSize} seed={seed} gender={gender} frame={false} look={look} mood={busy ? 'happy' : mood} />
          </div>
        </div>
        <span className="paw l" style={{ background: hand }} />
        <span className="paw r" style={{ background: hand }} />
        <section className="panel question" key={q.id}>
          {winter ? <Activity key={q.id} item={winter.questions[i]} options={q.options} disabled={busy}
            value={answers[q.id]} onPick={pick} /> : <>
          <p className="q-text big">{questionDisplay(q.text, i).text}</p>
          <div className={'options ' + (q.type === 'tf' ? 'tf' : '')}>
            {q.options.map((o, k) => (
              <button key={k} className={'option' + (answers[q.id] === k ? ' picked' : '')} aria-pressed={answers[q.id] === k} disabled={busy} onClick={() => pick(k)}>
                {q.type === 'mc'
                  ? <span className="opt-letter">{'ABCD'[k]}</span>
                  : <span className="tf-ic"><Icon name={k === 0 ? 'check' : 'x'} size={28} /></span>}
                <span>{o}</span>
                <span className="selection-dot" aria-hidden="true" />
              </button>
            ))}
          </div>
          </>}
        </section>
      </div>}

      {changed && <p className="q-inline-error" role="alert">
        Bu ödevin başka bir sürümüne başladın. Buradaki cevaplar gönderilmedi.{' '}
        <button type="button" className="link" onClick={() => window.location.reload()}>Kayıtlı sürümü aç</button>
      </p>}
      {err && <p className="q-inline-error" role="status">{err}</p>}
      <div className="q-nav">
        <button className="btn ghost" disabled={busy || prev < 0} onClick={() => setI(prev)} aria-label="Geri"><Icon name="back" size={24} /></button>
        {!last || !answered
          ? <button className="btn purple big" disabled={busy || !answered} onClick={() => setI(i + 1)}>İleri<Icon name="next" size={26} /></button>
          : nextTopic >= 0
            ? <button className="btn purple big" onClick={() => setI(openIn(nextTopic))}>Diğer konu<Icon name="next" size={26} /></button>
            : <button className="btn big" disabled={busy} onClick={trySend}>{busy ? 'Gönderiliyor…' : <><Icon name="flag" size={28} />Bitir</>}</button>}
      </div>

      {winter && <Notes key={t} notes={winter.notes} subject={winter.questions[i].subject} />}
      {ask === 'send' && (
        <Modal ribbon="Son adım" title="Gönderelim mi?" onClose={() => setAsk(null)}>
          <p className="muted">{preview || trialDrafts ? 'Cevapların yalnızca bu denemede görünür.' : 'Gönderince cevaplarını değiştiremezsin.'}</p>
          <div className="row">
            <button className="btn" onClick={send}><Icon name="flag" size={24} />Gönder!</button>
            <button className="btn ghost" onClick={() => setAsk(null)}>Bir bakayım</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
