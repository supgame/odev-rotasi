import { useEffect, useState, type ReactNode } from 'react'
import { Icon } from '../ui/Icon'
import type { ReviewGrade } from './ReviewBank'
import { WeekClock } from './WeekClock'
import './week.css'

type Step = { title: string; visual: ReactNode; explanation: string; duration: number }

const readingScene = (highlight: number) => (
  <div className="week-reading">
    <p>Teneffüste yağmur {highlight === 1 ? <mark>dinmişti</mark> : 'dinmişti'} ama banklar {highlight === 2 ? <mark>ıslaktı</mark> : 'ıslaktı'}.</p>
    <p><b>Ece</b> “Yağmur dindi, bankta oturalım!”</p>
    <p><b>Bora</b> “Banklar ıslak, ayakta bekleyelim.”</p>
  </div>
)

const CLOCK_STEPS: Step[] = [
  {
    title: 'Önce uzun yelkovana bak.',
    visual: <><WeekClock time="8:40" focus="minute" /><p className="week-caption">Yelkovan 8'i gösteriyor.</p></>,
    explanation: 'Uzun kol yelkovandır. Dakikayı gösterir. 8 sayısını dakika diye okumayız. Her sayı arası beş dakikadır.', duration: 15000,
  },
  {
    title: 'Beşer beşer say.',
    visual: <><WeekClock time="8:40" focus="minute" countMinutes /><p className="week-caption week-minute-count">5 · 10 · 15 · 20 · 25 · 30 · 35 · <mark>40</mark></p></>,
    explanation: '12’den başlayıp yelkovana kadar sayalım. 8 sayısına gelince 40 dakika geçmiş olur.', duration: 15000,
  },
  {
    title: 'Şimdi kısa akrebe bak.',
    visual: <><WeekClock time="8:40" focus="hour" /><p className="week-caption">Akrep 8 ile 9 arasında.</p></>,
    explanation: 'Kısa kol akreptir. 8’i geçmiş, 9’a henüz ulaşmamış. Saati söylerken akrebin geçtiği sayıyı alırız.', duration: 15000,
  },
  {
    title: 'Saati söyleyelim.',
    visual: <><WeekClock time="8:40" /><p className="week-caption"><mark>Sekizi kırk geçiyor.</mark></p></>,
    explanation: 'Akrep 8’i geçtiği için sekizi, yelkovan 40 dakikayı gösterdiği için kırk geçiyor deriz.', duration: 15000,
  },
]

const READING_STEPS: Step[] = [
  {
    title: 'Metni okuyalım.', visual: readingScene(0),
    explanation: 'Ece ve Bora farklı önerilerde bulunuyor. Hangisinin önerisi duruma daha uygun? Metinde ipuçları arayalım.', duration: 23000,
  },
  {
    title: 'Ece’nin düşüncesine bakalım.', visual: readingScene(1),
    explanation: 'Yağmurun dinmesi Ece’nin bankta oturma önerisini destekleyen bir ayrıntı. Peki banklar nasıl?', duration: 18000,
  },
  {
    title: 'Bora’nın düşüncesine bakalım.', visual: readingScene(2),
    explanation: 'Bora ayakta beklemeyi öneriyor. Metindeki “banklar ıslaktı” bilgisi bu öneriyi destekliyor.', duration: 18000,
  },
  {
    title: 'İki düşünceyi değerlendirelim.',
    visual: <div className="week-reading"><p>Yağmur <mark>dinmişti</mark> ama banklar <mark>ıslaktı</mark>.</p><p><b>Daha uygun öneri:</b> Ayakta beklemek (Bora).</p></div>,
    explanation: 'Yağmur dinse bile banklar ıslak. Bu durumda Bora’nın önerisi daha uygun. Görüşleri değerlendirirken metindeki iki bilgiyi de kullandık.', duration: 20000,
  },
]

function reduceMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function WeekNote({ grade, doneLabel, onDone }: { grade: ReviewGrade; doneLabel: string; onDone: () => void }) {
  const steps = grade === 3 ? CLOCK_STEPS : READING_STEPS
  const last = steps.length - 1
  const [calm, setCalm] = useState(reduceMotion)
  const [step, setStep] = useState(0)
  const [all, setAll] = useState(calm)
  const [playing, setPlaying] = useState(!calm)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => {
      setCalm(media.matches)
      if (media.matches) setPlaying(false)
    }
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])

  useEffect(() => {
    if (!playing || all || step === last) return
    const timer = window.setTimeout(() => {
      setStep(step + 1)
      if (step + 1 === last) setPlaying(false)
    }, steps[step].duration)
    return () => window.clearTimeout(timer)
  }, [playing, all, step, last, steps])

  function move(direction: number) {
    setAll(false)
    setPlaying(false)
    setStep(value => Math.max(0, Math.min(last, value + direction)))
  }

  function replay() {
    setAll(false)
    setStep(0)
    setPlaying(!calm)
  }

  return (
    <section className="panel week-note" aria-labelledby="week-note-title">
      <h2 id="week-note-title">{grade === 3 ? 'Saati okuyalım' : 'Görüşleri metne göre değerlendirelim'}</h2>
      <ol className="week-steps" aria-live={all ? 'off' : 'polite'}>
        {steps.map((s, n) => (all || n === step) && (
          <li key={n} className="week-step">
            <p className="week-step-number">Adım {n + 1} / {steps.length}</p>
            <h3>{s.title}</h3>
            <div className="week-visual">{s.visual}</div>
            <p className="week-explanation">{s.explanation}</p>
          </li>
        ))}
      </ol>
      <div className="week-note-controls" role="group" aria-label="Notu oynat">
        <button type="button" className="btn small ghost" disabled={all || step === 0} onClick={() => move(-1)} aria-label="Önceki adım"><Icon name="back" size={20} /></button>
        {!calm && <button type="button" className="btn small ghost" disabled={all || step === last} onClick={() => setPlaying(p => !p)}>{playing ? 'Durdur' : 'Sürdür'}</button>}
        <button type="button" className="btn small ghost" onClick={replay}>Tekrar</button>
        <button type="button" className="btn small ghost" disabled={all} onClick={() => { setPlaying(false); setAll(true) }}>Tümü</button>
        <button type="button" className="btn small ghost" disabled={all || step === last} onClick={() => move(1)} aria-label="Sonraki adım"><Icon name="next" size={20} /></button>
      </div>
      <button type="button" className="btn purple week-note-done" onClick={onDone}>{doneLabel}<Icon name="next" size={22} /></button>
    </section>
  )
}
