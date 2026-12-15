import { useEffect, useRef, useState } from 'react'
import { errText, type Equipped, type Gender, type StudentHome } from '../data/types'
import { Avatar, peekMetrics, skinColor, type Look, type Mood } from '../avatar/Avatar'
import { Icon } from '../ui/Icon'
import { report, useVisit } from './activity'
import { Modal } from '../ui/Modal'
import { topicsFor } from './topics'
import { markOpened, topicKey } from './homework'
import { useStudentPreview, type DraftStore } from './previewContext'

type A = NonNullable<StudentHome['assignment']>

// Avatar kartın üst kenarından soruya bakar. Seçilen şıkkın doğru olup olmadığını BİLMEZ ve belli etmez:
// her seçimde aynı tepkiyi verir (o yöne bakar, başını sallar).
const PEEK = 180

// Taslak: sayfa yenilenir ya da çocuk çıkarsa işaretlediği cevaplar telefonda kalır.
type Draft = { answers: Record<string, number>; i: number }
const draftKey = (studentId: string, assignmentId: string) => `odev-rotasi:taslak:${studentId}:${assignmentId}`
export function loadDraft(studentId: string, a: A, store?: DraftStore): Draft | null {
  try {
    const raw = (store ?? localStorage).getItem(draftKey(studentId, a.id))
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
function saveDraft(studentId: string, assignmentId: string, d: Draft, store?: DraftStore) {
  try { (store ?? localStorage).setItem(draftKey(studentId, assignmentId), JSON.stringify(d)) } catch { /* boş */ }
}
export function clearDraft(studentId: string, assignmentId: string, store?: DraftStore) {
  try { (store ?? localStorage).removeItem(draftKey(studentId, assignmentId)) } catch { /* boş */ }
}

export function Quiz({ token, assignment, onSubmit, onCancel, animal, equipped, seed, gender, startIndex }: {
  token: string; assignment: A; onSubmit: (answers: Record<string, number>) => Promise<void>; onCancel: () => void
  animal: string; equipped: Equipped; seed: string; gender?: Gender | null; startIndex?: number
}) {
  const qs = assignment.questions
  const preview = useStudentPreview(token)
  const [draft] = useState(() => loadDraft(seed, assignment, preview?.drafts))
  const [answers, setAnswers] = useState<Record<string, number>>(draft?.answers ?? {})
  const topics = topicsFor(assignment)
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
  const [ask, setAsk] = useState<'send' | null>(null)
  useVisit(token, ['homework_open', assignment.id])
  useVisit(token, ['question', String(i + 1)])
  const q = qs[i]
  const t = topicAt(i)
  const from = split ? topics[t].start : 0
  // Başla, Diğer konu ve Geri aynı yoldan geçer. Görülmeyen konuyu okundu sayma.
  useEffect(() => {
    const key = topicKey(assignment.id, from)
    if (preview) preview.opened.add(key)
    else markOpened(seed, key)
  }, [preview, seed, assignment.id, from])
  const to = split ? endOf(t) : qs.length
  const last = i === to - 1
  const blanks = qs.filter((x) => answers[x.id] === undefined).length
  const [look, setLook] = useState<Look>({ x: 0, y: 0.9 })
  const [mood, setMood] = useState<Mood>('idle')
  const [nod, setNod] = useState(0)
  const lastAct = useRef(Date.now())
  const sending = useRef(false)

  useEffect(() => {
    if (Object.keys(answers).length) saveDraft(seed, assignment.id, { answers, i }, preview?.drafts)
  }, [answers, i, seed, assignment.id, preview])

  // Yeni soruda: soruya bak.
  useEffect(() => { setLook({ x: 0, y: 0.9 }); setMood('idle'); lastAct.current = Date.now() }, [i])
  // Boşta kalınca ara sıra etrafa / çocuğa bakar.
  useEffect(() => {
    const t = setInterval(() => {
      if (Date.now() - lastAct.current < 3500) return
      const r = Math.random()
      setLook(r < 0.35 ? { x: 0, y: -0.5 } : r < 0.6 ? { x: -0.7, y: 0.6 } : r < 0.8 ? { x: 0.7, y: 0.6 } : { x: 0, y: 0.9 })
    }, 2200)
    return () => clearInterval(t)
  }, [])

  function pick(k: number) {
    report(token, ['answer', `${i + 1} ${'ABCD'[k]}`])
    setAnswers({ ...answers, [q.id]: k })
    setErr('')
    lastAct.current = Date.now()
    const n = q.options.length
    setLook(q.type === 'tf' ? { x: k === 0 ? -0.9 : 0.9, y: 0.9 } : { x: 0.25, y: 0.5 + (k / Math.max(1, n - 1)) * 0.5 })
    setNod((v) => v + 1)
  }
  const pk = peekMetrics(PEEK)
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
    setAsk(null); setBusy(true); setErr(''); setMood('happy')
    try { await onSubmit(answers); clearDraft(seed, assignment.id, preview?.drafts) } catch (e) { setErr(errText(e)); setBusy(false); sending.current = false }
  }

  return (
    <div className="page narrow q-page">
      <div className="q-hud">
        <button className="icon-btn" disabled={busy} onClick={onCancel} aria-label="Çık"><Icon name="x" size={24} /></button>
        <div className="q-steps">
          {qs.slice(from, to).map((x, n) => (
            <button key={x.id} className={(from + n === i ? 'cur ' : '') + (answers[x.id] !== undefined ? 'done' : '')} disabled={busy || (frontier >= 0 && from + n > frontier)} onClick={() => setI(from + n)} aria-label={`${n + 1}. soru`} />
          ))}
        </div>
      </div>
      <p className="q-count display pop">{split ? `${topics[t].title} · ` : ''}Soru {i - from + 1} / {to - from}</p>

      <div className="peek-wrap" style={{ marginTop: pk.room + 26 }}>
        <div className={'peeker' + (busy ? ' hop' : '')} key={'p' + i} style={{ top: -pk.offset }}>
          <div className={'peek-nod' + (nod ? ' n' + (nod % 2) : '')}>
            <Avatar animal={animal} equipped={{ ...equipped, bg: undefined }} size={PEEK} seed={seed} gender={gender} frame={false} look={look} mood={busy ? 'happy' : mood} />
          </div>
        </div>
        <span className="paw l" style={{ background: hand }} />
        <span className="paw r" style={{ background: hand }} />
        <section className="panel question" key={q.id}>
          <p className="q-text big">{q.text}</p>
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
        </section>
      </div>

      {err && <p className="q-inline-error" role="status">{err}</p>}
      <div className="q-nav">
        <button className="btn ghost" disabled={busy || prev < 0} onClick={() => setI(prev)} aria-label="Geri"><Icon name="back" size={24} /></button>
        {!last || !answered
          ? <button className="btn purple big" disabled={busy || !answered} onClick={() => setI(i + 1)}>İleri<Icon name="next" size={26} /></button>
          : nextTopic >= 0
            ? <button className="btn purple big" onClick={() => setI(openIn(nextTopic))}>Diğer konu<Icon name="next" size={26} /></button>
            : <button className="btn big" disabled={busy} onClick={trySend}>{busy ? 'Gönderiliyor…' : <><Icon name="flag" size={28} />Bitir</>}</button>}
      </div>

      {ask === 'send' && (
        <Modal ribbon="Son adım" title="Gönderelim mi?" onClose={() => setAsk(null)}>
          <p className="muted">{preview ? 'Cevapların yalnızca bu denemede görünür.' : 'Gönderince cevaplarını değiştiremezsin.'}</p>
          <div className="row">
            <button className="btn" onClick={send}><Icon name="flag" size={24} />Gönder!</button>
            <button className="btn ghost" onClick={() => setAsk(null)}>Bir bakayım</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
