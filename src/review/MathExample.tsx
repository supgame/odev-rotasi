import { useEffect, useRef, useState } from 'react'
import { Icon } from '../ui/Icon'
import './math-example.css'

const STEPS = [
  {
    title: 'Çarpanların yerini değiştirelim',
    equation: '3 × 2 × 4 = 24',
    explanation: '3 sıra var. Her sırada 2 grup, her grupta 4 boncuk var.',
    duration: 5800,
  },
  {
    title: 'Çarpanların yerini değiştirelim',
    equation: '2 × 3 × 4 = 24',
    explanation: 'Şimdi iki sırada üçer grup var. Boncuk sayısı yine 24.',
    duration: 6000,
  },
  {
    title: 'İki kutuda kaç boncuk var?',
    equation: '2 × (3 × 5)',
    explanation: '2 kutu var. Her kutuda 3 sıra, her sırada 5 boncuk var.',
    duration: 5800,
  },
  {
    title: 'Önce bir kutuya bakalım',
    equation: '(3 × 5) = 15',
    explanation: 'Parantezdeki işlem bir kutuda kaç boncuk olduğunu gösterir.',
    duration: 6500,
  },
  {
    title: 'Şimdi iki kutuyu sayalım',
    equation: '2 × 15 = 30',
    explanation: 'Her kutuda 15 boncuk var. İki kutuda toplam 30 boncuk var.',
    duration: 5600,
  },
]

const GROUP_COLORS = ['#e5a12c', '#2c99a2', '#d66c88', '#8488ca', '#79a551', '#df744b']

function Bead({ x, y, color, radius = 9 }: { x: number; y: number; color: string; radius?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cy="1.5" r={radius} fill="#28364a" opacity=".12" />
      <circle r={radius} fill={color} stroke="#303849" strokeWidth="1.1" />
      <ellipse cx={-radius * .3} cy={-radius * .35} rx={radius * .25} ry={radius * .17} fill="#fff" opacity=".8" transform="rotate(-35)" />
    </g>
  )
}

function RearrangeScene({ turned }: { turned: boolean }) {
  return (
    <svg className={`math-example-scene math-rearrange${turned ? ' turned' : ''}`}
      viewBox="0 0 340 214" role="img"
      aria-label={turned ? 'İki sıra, her sırada üç grup, her grupta dört boncuk' : 'Üç sıra, her sırada iki grup, her grupta dört boncuk'}>
      <g className="math-row-guides math-row-guides-before">
        {[42, 107, 172].map(y => <rect key={y} x="97" y={y - 27} width="146" height="54" rx="27" />)}
      </g>
      <g className="math-row-guides math-row-guides-after">
        {[65, 149].map(y => <rect key={y} x="76" y={y - 27} width="188" height="54" rx="27" />)}
      </g>
      <g transform="translate(170 107)">
        {GROUP_COLORS.map((color, group) => {
          const x = (group % 2) * 84 - 42
          const y = Math.floor(group / 2) * 65 - 65
          return (
            <g className="math-bead-group" key={group} style={{
              transform: `rotate(${turned ? 90 : 0}deg) translate(${x}px, ${y}px) rotate(${turned ? -90 : 0}deg)`,
            }}>
              <circle cy="2" r="25" fill="#26374c" opacity=".09" />
              <circle r="25" fill="#fffaf0" stroke={color} strokeWidth="2.3" />
              {[[-10, -10], [10, -10], [-10, 10], [10, 10]].map(([bx, by]) =>
                <Bead key={`${bx}:${by}`} x={bx} y={by} color={color} />)}
            </g>
          )
        })}
      </g>
    </svg>
  )
}

function BoxesScene({ stage }: { stage: number }) {
  return (
    <svg className={`math-example-scene math-boxes stage-${stage}`} viewBox="0 0 340 214" role="img"
      aria-label={[
        'İki kutu, her kutuda beşerli üç sıra boncuk',
        'İlk kutudaki beşerli üç sıra boncuk, toplam on beş',
        'İki kutuda on beşer boncuk, toplam otuz',
      ][stage - 2]}>
      {[0, 1].map(box => (
        <g key={box} className={`math-box math-box-${box}`} transform={`translate(${24 + box * 150} 34)`}>
          <rect x="0" y="5" width="142" height="126" rx="15" fill="#a16e3b" opacity=".18" />
          <rect width="142" height="126" rx="15" fill="#efcf99" stroke="#906130" strokeWidth="1.7" />
          <rect x="7" y="7" width="128" height="112" rx="10" fill="#fff6df" stroke="#c69964" strokeWidth="1.2" />
          {[0, 1, 2].map(row => (
            <g key={row} className="math-box-row" style={{ animationDelay: `${row}s` }}>
              <rect className="math-box-highlight" x="10" y={15 + row * 35} width="122" height="26" rx="13" />
              {[0, 1, 2, 3, 4].map(col => <Bead key={col} x={25 + col * 23} y={28 + row * 35} color="#e5a12c" />)}
            </g>
          ))}
          {stage === 3 && box === 0 && <>
            <text className="math-box-counting count-five" x="71" y="156" textAnchor="middle">5</text>
            <text className="math-box-counting count-ten" x="71" y="156" textAnchor="middle">10</text>
          </>}
          <text className="math-box-count" x="71" y="156" textAnchor="middle">15</text>
        </g>
      ))}
    </svg>
  )
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function MathExample({ doneLabel, onDone }: { doneLabel: string; onDone: () => void }) {
  const [calm, setCalm] = useState(prefersReducedMotion)
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(!calm)
  const board = useRef<HTMLElement>(null)
  const last = STEPS.length - 1
  const current = STEPS[step]

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => {
      setCalm(media.matches)
      if (media.matches) setPlaying(false)
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (!playing || step === last) return
    const timer = window.setTimeout(() => {
      setStep(step + 1)
      if (step + 1 === last) setPlaying(false)
    }, current.duration)
    return () => window.clearTimeout(timer)
  }, [playing, step, last, current.duration])

  const resumeMotion = () => {
    board.current?.getAnimations({ subtree: true }).forEach(animation => {
      if (animation.playState === 'paused') animation.play()
    })
  }
  const toggle = () => {
    if (playing) board.current?.getAnimations({ subtree: true }).forEach(animation => {
      if (animation.playState === 'running') animation.pause()
    })
    else resumeMotion()
    setPlaying(!playing)
  }
  const move = (direction: number) => {
    resumeMotion()
    setPlaying(false)
    setStep(value => Math.min(last, Math.max(0, value + direction)))
  }
  const replay = () => {
    resumeMotion()
    setStep(0)
    setPlaying(!calm)
  }

  return (
    <section ref={board} className="panel rv-math-example" aria-labelledby="rv-math-title" data-step={step + 1}>
      <header className="math-example-header">
        <span>{step < 2 ? 1 : 2}. örnek</span>
        <span>Adım {step + 1} / {STEPS.length}</span>
      </header>
      <h2 id="rv-math-title">{current.title}</h2>
      <div className="math-example-board">
        {step < 2 ? <RearrangeScene turned={step === 1} /> : <BoxesScene stage={step} />}
      </div>
      <div className="math-example-words" aria-live="polite" aria-atomic="true">
        <p className="math-example-equation">{step === 3
          ? <>(3 × 5)<span className="math-example-result"> = 15</span></>
          : current.equation}</p>
        <p className="math-example-caption">{current.explanation}</p>
      </div>
      <div className="math-example-controls" role="group" aria-label="Örneği oynat">
        <button type="button" className="btn small ghost" aria-label="Önceki adım" disabled={step === 0} onClick={() => move(-1)}><Icon name="back" size={20} /></button>
        {!calm && <button type="button" className="btn small ghost" disabled={step === last} onClick={toggle}>{playing ? 'Durdur' : 'Oynat'}</button>}
        <button type="button" className="btn small ghost" onClick={replay}>Tekrar</button>
        <button type="button" className="btn small ghost" aria-label="Sonraki adım" disabled={step === last} onClick={() => move(1)}><Icon name="next" size={20} /></button>
      </div>
      <button type="button" className="btn purple math-example-done" onClick={onDone}>{doneLabel}<Icon name="next" size={22} /></button>
    </section>
  )
}
