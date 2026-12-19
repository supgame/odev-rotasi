// Kısa görsel not: iki kural, gerekçesiyle, adım adım kendiliğinden oynar. Durdur / tekrar / tümü.
import { useEffect, useState, type ReactNode } from 'react'
import { Icon } from '../ui/Icon'
import type { ReviewGrade } from './ReviewBank'
import { MathExample } from './MathExample'

type Step = { rule: string; line: ReactNode; why: string; ok?: boolean }
const STEP_MS = 3200
const H = ({ children }: { children: ReactNode }) => <mark className="rv-hl">{children}</mark>

const STEPS: Step[] = [
  { rule: 'Örnek cümle', line: <>sabah selin parka gitti.</>, why: 'Bu cümlede iki harf küçük kalmış. Bulalım.' },
  { rule: '1. Cümle başı', line: <><H>S</H>abah selin parka gitti.</>, why: 'Sabah, cümlenin ilk sözcüğü. İlk harfini büyük yazıyoruz.' },
  { rule: '2. Kişi adı', line: <>Sabah <H>S</H>elin parka gitti.</>, why: 'Selin bir kişinin adı. Kişi adının ilk harfi büyük yazılır.' },
  { rule: '3. Nokta', line: <>Sabah Selin parka gitti<H>.</H></>, why: 'Bu cümle bir olayı anlatıyor. Son sözcüğün hemen yanına nokta koyuyoruz.', ok: true },
  { rule: '4. Soru işareti', line: <>Selin nereye gitti<H>?</H></>, why: 'Selin’in nereye gittiğini soruyoruz. Cevap beklediğimiz için sona soru işareti koyuyoruz.' },
  { rule: 'Tamam', line: <>Selin parka gitti mi<H>?</H><br/>Selin parka gitti<H>.</H></>, why: 'İlk cümlede bir soru sorduk. İkinci cümlede yanıt verdik.', ok: true },
]

const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } }

export function ReviewNote({ grade, doneLabel, onDone }: { grade: ReviewGrade; doneLabel: string; onDone: () => void }) {
  if (grade === 4) return <MathExample doneLabel={doneLabel} onDone={onDone} />
  return <WritingNote doneLabel={doneLabel} onDone={onDone} />
}

function WritingNote({ doneLabel, onDone }: { doneLabel: string; onDone: () => void }) {
  const steps = STEPS
  const last = steps.length - 1
  const [calm] = useState(reduced)
  const [k, setK] = useState(calm ? last : 0)
  const [all, setAll] = useState(calm)
  const [playing, setPlaying] = useState(!calm)
  useEffect(() => {
    if (!playing || k >= last) return
    const t = window.setTimeout(() => {
      setK(k + 1)
      if (k + 1 === last) setPlaying(false)
    }, STEP_MS)
    return () => window.clearTimeout(t)
  }, [playing, k, last])

  const rules = [...new Set(steps.map((s) => s.rule).filter((r) => r !== 'Örnek cümle' && r !== 'Tamam'))]
  return (
    <section className={'panel rv-note' + (calm ? ' calm' : '')} aria-labelledby="rv-note-title">
      <span className="ribbon blue"><Icon name="pencil" size={22} />Kısa not</span>
      <h2 id="rv-note-title">Cümleyi nasıl yazalım?</h2>
      <p className="rv-note-rules">{rules.map((r) => <span key={r}>{r}</span>)}</p>
      <ol className={all ? 'rv-steps' : 'rv-steps single'}>
        {steps.map((s, n) => (
          <li key={n} className={'rv-step' + (n < k ? ' past' : n === k ? ' now' : ' later') + (s.ok ? ' ok' : '')} aria-hidden={n > k || (!all && n < k)}>
            <small>{!all && `${n+1}/${steps.length} · `}{s.rule}</small>
            <p className="rv-step-line">{s.line}{s.ok && <span className="rv-tick"><Icon name="check" size={20} /></span>}</p>
            <p className="rv-why">{s.why}</p>
          </li>
        ))}
      </ol>
      <p className="sr-only" aria-live="polite">{steps[k].why}</p>
      <div className="rv-note-ctrl" role="group" aria-label="Notu oynat">
        <button type="button" className="btn small ghost" disabled={k >= last && !playing} onClick={() => setPlaying((p) => !p)}>{playing ? 'Durdur' : 'Oynat'}</button>
        <button type="button" className="btn small ghost" onClick={() => { setAll(false); setK(0); setPlaying(true) }}>Tekrar</button>
        <button type="button" className="btn small ghost" disabled={all} onClick={() => { setAll(true); setK(last); setPlaying(false) }}>Tümü</button>
      </div>
      <button type="button" className="btn purple rv-note-go" onClick={onDone}>{doneLabel}<Icon name="next" size={24} /></button>
    </section>
  )
}
