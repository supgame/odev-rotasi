import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { ArenaArt, GoalArt, PenguinArt, PuckArt, WeatherMark } from './IceArt'
import {
  aimFromDrag, GOAL_LINE, guardedGoal, guardPeriod, isWeather, keeperPosition, makeGoals, parseWeatherBars, PUCK_START, RINK_HEIGHT, RINK_WIDTH,
  shotPosition, traceShot, weatherNames,
} from './rink'
import type { Point, Shot, Weather } from './rink'
import './rink.css'

type Props = {
  question: {
    text: string
    options: readonly string[]
    answer: number
    why: string
    weather?: readonly Weather[]
  }
  round: number
  score: number
  paused: boolean
  aimButtons?: boolean
  onAimButtons?: (show: boolean) => void
  onImpact?: (choice: number) => void
  onGoal: (choice: number) => void
  onReady: () => void
  onExit: () => void
}

type Phase = 'ready' | 'aiming' | 'shot' | 'retry' | 'feedback' | 'complete'
type Outcome = 'correct' | 'wrong' | 'save' | 'miss'
type Feedback = { outcome: Outcome; choice: number; impact: Point }
type Drag = { pointer: number; start: Point; capture: SVGSVGElement }
type Flight = { shot: Shot; start: number; shownAt: number | null; reducedMotion: boolean }

const RETRY_MS = 820
const PRACTICE_GOAL_MS = 680

function svgPoint(svg: SVGSVGElement, event: PointerEvent<SVGSVGElement>): Point | null {
  const matrix = svg.getScreenCTM()
  if (!matrix) return null
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
}

function choiceName(option: string): string {
  if (isWeather(option)) return weatherNames[option]
  if (option === '⚑') return 'Bayrak'
  const bars = parseWeatherBars(option)
  if (bars) return bars.map(({ weather, count }) => `${weatherNames[weather]} ${count}`).join(', ')
  const parts = option.trim().split(/[\s·,]+/).filter(Boolean)
  if (parts.length > 1) return parts.map(choiceName).join(' ve ')
  switch (option) {
    case '': return 'İşaretsiz'
    case '?': return 'Soru işareti'
    case '.': return 'Nokta'
    case '!': return 'Ünlem işareti'
    case ',': return 'Virgül'
    default: return option
  }
}

function feedbackText(outcome: Outcome, practice: boolean, flagSide: string, reduced: boolean): string {
  switch (outcome) {
    case 'correct': return practice ? 'Bayraklı kaleye gol!' : 'Doğru gol! +1 puan'
    case 'wrong': return practice ? `Bayrak ${flagSide}. Yeniden dene.` : 'Bu gol 0 puan.'
    case 'save': return reduced ? 'Kalkan durdurdu. Tekrar dene!' : 'Penguen kurtardı. Bir daha at!'
    case 'miss': return 'Disk döndü. Yeniden nişan al!'
  }
}

export function IceRink({ question, round, score, paused, aimButtons, onAimButtons, onImpact, onGoal, onReady, onExit }: Props) {
  const id = 'ice' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const practice = round === -1
  const introductory = round === 0
  const goals = useMemo(() => makeGoals(question.options.length), [question.options.length])
  const defaultChoice = Math.floor((goals.length - 1) / 2)
  const defaultAim = goals[defaultChoice]?.x ?? PUCK_START.x
  const [phase, setPhase] = useState<Phase>('ready')
  const [waiting, setWaiting] = useState(false)
  const [shield, setShield] = useState(0)
  const [guarded, setGuarded] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [localPause, setLocalPause] = useState(false)
  const [localAimButtons, setLocalAimButtons] = useState(false)
  const [manualAim, setManualAim] = useState<number | null>(null)
  const [dragAim, setDragAim] = useState<number | null>(null)
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )

  const stageRef = useRef<HTMLDivElement>(null)
  const readyRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const puckRef = useRef<SVGGElement>(null)
  const keeperRef = useRef<SVGGElement>(null)
  const phaseRef = useRef<Phase>('ready')
  const dragRef = useRef<Drag | null>(null)
  const flightRef = useRef<Flight | null>(null)
  const readySentRef = useRef(false)
  const clockRef = useRef(0)
  const frameStarterRef = useRef<() => void>(() => {})
  const onGoalRef = useRef(onGoal)
  const onImpactRef = useRef(onImpact)
  const stopped = paused || localPause
  const stoppedRef = useRef(stopped)
  const showAim = aimButtons ?? localAimButtons
  const selectedAim = manualAim ?? defaultAim

  const updatePhase = useCallback((next: Phase) => {
    phaseRef.current = next
    setPhase(next)
  }, [])

  const releaseDrag = useCallback(() => {
    const drag = dragRef.current
    if (!drag) return
    dragRef.current = null
    if (drag.capture.hasPointerCapture(drag.pointer)) drag.capture.releasePointerCapture(drag.pointer)
    setDragAim(null)
    if (phaseRef.current === 'aiming') updatePhase('ready')
  }, [updatePhase])

  useEffect(() => {
    onGoalRef.current = onGoal
    onImpactRef.current = onImpact
  }, [onGoal, onImpact])

  useEffect(() => {
    stoppedRef.current = stopped
    if (stopped) releaseDrag()
  }, [stopped, releaseDrag])

  useEffect(() => {
    stageRef.current?.focus({ preventScroll: true })
    return () => {
      const drag = dragRef.current
      dragRef.current = null
      if (drag?.capture.hasPointerCapture(drag.pointer)) drag.capture.releasePointerCapture(drag.pointer)
    }
  }, [])

  useEffect(() => {
    if (stopped) return
    if (phase === 'complete' && practice) readyRef.current?.focus()
    if (phase === 'feedback' && waiting) nextRef.current?.focus()
    if (phase === 'feedback' && practice) stageRef.current?.focus({ preventScroll: true })
  }, [phase, practice, stopped, waiting])

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    function updateMotion() {
      setReducedMotion(media.matches)
    }
    media.addEventListener('change', updateMotion)
    return () => media.removeEventListener('change', updateMotion)
  }, [])

  useEffect(() => {
    window.addEventListener('blur', releaseDrag)
    window.addEventListener('resize', releaseDrag)
    return () => {
      window.removeEventListener('blur', releaseDrag)
      window.removeEventListener('resize', releaseDrag)
    }
  }, [releaseDrag])

  useEffect(() => {
    let frame = 0
    let previous = 0
    let currentShield = -1
    let lastGuarded: boolean | undefined

    function placePuck({ x, y }: Point) {
      const scale = .61 + .39 * Math.max(0, (y - 206) / (PUCK_START.y - 206))
      puckRef.current?.setAttribute('transform', `translate(${x} ${y}) scale(${scale})`)
    }

    function tick(now: number) {
      frame = 0
      // Sayfa gizlenirse veya oyun durursa saat de durur. Düşük ekran hızında saniyeyi kare sayısıyla uzatma.
      if (previous) clockRef.current += Math.max(0, now - previous)
      previous = now
      const time = clockRef.current
      const flight = flightRef.current
      if (!practice && !flight && reducedMotion) {
        const nextShield = guardedGoal(time, goals.length, introductory)
        if (nextShield !== currentShield) {
          currentShield = nextShield
          setShield(nextShield)
        }
      }
      if (!practice && !reducedMotion) {
        if (!flight) {
          // Ekran okuyucu da seçili kaleye o anda atılan diskin kurtarılıp kurtarılmayacağını bildirir.
          const covered = traceShot(selectedAim, goals, time, true, false, introductory).result === 'save'
          if (covered !== lastGuarded) {
            lastGuarded = covered
            setGuarded(covered)
          }
        }
        keeperRef.current?.setAttribute('transform', `translate(${keeperPosition(time, flight?.reducedMotion ?? reducedMotion, introductory)} 345)`)
      }
      if (flight) {
        const { shot, start } = flight
        const elapsed = time - start
        if (!flight.reducedMotion) placePuck(shotPosition(shot, elapsed))

        if (flight.shownAt === null && (flight.reducedMotion || elapsed >= shot.impactAfter)) {
          flight.shownAt = time
          if (shot.result === 'goal') {
            const outcome = shot.choice === question.answer ? 'correct' : 'wrong'
            setFeedback({ outcome, choice: shot.choice, impact: shot.impact })
            updatePhase('feedback')
            onImpactRef.current?.(shot.choice)
            // Her giriş biçiminde açıklamayı çocuk okuyup ilerleyene kadar bırak.
            if (!practice) {
              setWaiting(true)
              return
            }
          } else {
            setFeedback({ outcome: shot.result, choice: -1, impact: shot.impact })
            updatePhase('retry')
          }
        }

        const afterImpact = flight.shownAt === null ? -1 : time - flight.shownAt
        if (shot.result === 'goal' && practice && afterImpact >= PRACTICE_GOAL_MS) {
          flightRef.current = null
          if (shot.choice === question.answer) {
            updatePhase('complete')
            return
          }
          placePuck(PUCK_START)
          updatePhase('ready')
        } else if (shot.result !== 'goal' && afterImpact >= RETRY_MS) {
          flightRef.current = null
          placePuck(PUCK_START)
          updatePhase('ready')
        }
      }
      if (!practice || flightRef.current) frame = requestAnimationFrame(tick)
    }

    function startFrame() {
      const awaitingNext = phaseRef.current === 'feedback' && !practice
      if (!frame && !stopped && !document.hidden && !awaitingNext && phaseRef.current !== 'complete' &&
          (!practice || flightRef.current)) {
        previous = performance.now()
        frame = requestAnimationFrame(tick)
      }
    }

    function syncVisibility() {
      cancelAnimationFrame(frame)
      frame = 0
      if (document.hidden) releaseDrag()
      startFrame()
    }

    frameStarterRef.current = startFrame
    syncVisibility()
    document.addEventListener('visibilitychange', syncVisibility)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', syncVisibility)
    }
  }, [goals, introductory, practice, question.answer, reducedMotion, releaseDrag, selectedAim, stopped, updatePhase])

  function shoot(aim: number) {
    if (stopped || stoppedRef.current || document.hidden || phaseRef.current !== 'ready') return
    const time = clockRef.current
    // Kalkan değişirken son görülen konumu esas al.
    const shotTime = reducedMotion ? shield * guardPeriod(introductory) : time
    flightRef.current = {
      shot: traceShot(aim, goals, shotTime, !practice, reducedMotion, introductory),
      start: time,
      shownAt: null,
      reducedMotion,
    }
    setFeedback(null)
    updatePhase('shot')
    frameStarterRef.current()
  }

  function advance() {
    const flight = flightRef.current
    if (stopped || phaseRef.current !== 'feedback' || !waiting || !flight) return
    flightRef.current = null
    updatePhase('complete')
    onGoalRef.current(flight.shot.choice)
  }

  function beginDrag(event: PointerEvent<SVGSVGElement>) {
    if (stopped || event.button !== 0 || !event.isPrimary || dragRef.current || phaseRef.current !== 'ready') return
    const point = svgPoint(event.currentTarget, event)
    if (!point || Math.abs(point.x - PUCK_START.x) > 62 || Math.abs(point.y - PUCK_START.y) > 53) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { pointer: event.pointerId, start: point, capture: event.currentTarget }
    stageRef.current?.focus({ preventScroll: true })
    setManualAim(null)
    setFeedback(null)
    updatePhase('aiming')
  }

  function moveDrag(event: PointerEvent<SVGSVGElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointer !== event.pointerId) return
    const point = svgPoint(event.currentTarget, event)
    if (point) setDragAim(aimFromDrag(drag.start, point))
  }

  function finishDrag(event: PointerEvent<SVGSVGElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointer !== event.pointerId) return
    const point = svgPoint(event.currentTarget, event)
    const aim = point ? aimFromDrag(drag.start, point) : null
    releaseDrag()
    if (aim !== null) shoot(aim)
  }

  function cancelDrag(event: PointerEvent<SVGSVGElement>) {
    if (dragRef.current?.pointer === event.pointerId) releaseDrag()
  }

  function nudge(direction: -1 | 1) {
    if (stopped || phaseRef.current !== 'ready' || goals.length === 0) return
    setFeedback(null)
    setManualAim(old => {
      const current = old === null ? defaultChoice : goals.findIndex(goal => goal.x === old)
      const next = Math.max(0, Math.min(goals.length - 1, current + direction))
      return goals[next].x
    })
  }

  function stageKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        event.preventDefault()
        if (!event.repeat) nudge(event.key === 'ArrowLeft' ? -1 : 1)
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        if (!event.repeat) shoot(selectedAim)
        break
      case 'Escape':
        if (!event.repeat && dragRef.current) releaseDrag()
        break
    }
  }

  function toggleAim() {
    const next = !showAim
    if (!next) setManualAim(null)
    if (aimButtons === undefined) setLocalAimButtons(next)
    onAimButtons?.(next)
  }

  function acceptPractice() {
    if (readySentRef.current || stopped) return
    readySentRef.current = true
    onReady()
  }

  const aimedChoice = goals.findIndex(goal => goal.x === selectedAim)
  const aim = phase === 'aiming' ? dragAim : phase === 'ready' && (showAim || manualAim !== null) ? selectedAim : null
  const guide = aim === null ? null : traceShot(aim, goals, 0, false, reducedMotion).impact
  const feedbackChoice = feedback?.outcome === 'correct' || feedback?.outcome === 'wrong'
  const canAim = phase === 'ready' && !stopped
  const hint = practice ? 'Diskten başla, bayrağa doğru kaydır.' : reducedMotion
    ? 'Kalende kalkan varsa geçmesini bekle.' : 'Doğru kaleye kaydır. Penguene dikkat!'
  const punctuationHint = !practice && question.text.includes('□')
    ? question.text.indexOf('□') === question.text.lastIndexOf('□') ? 'Eksik işareti bul.' : 'İki işareti sırayla bul.'
    : ''
  const displayedScore = score + Number(!onImpact && feedback?.outcome === 'correct')
  const weatherAlt = question.weather ? ' Gözlemler: ' + question.weather.map(w => weatherNames[w]).join(', ') + '.' : ''
  const controlsId = id + '-aim-controls'
  const flagX = goals[question.answer]?.x ?? PUCK_START.x
  const flagSide = flagX < PUCK_START.x ? 'solda' : flagX > PUCK_START.x ? 'sağda' : 'ortada'
  const cueAngle = practice ? Math.atan2(flagX - PUCK_START.x, PUCK_START.y - GOAL_LINE) * 180 / Math.PI : 0
  return (
    <section className="ice-rink" aria-labelledby={id + '-title'} data-ice-round={round} data-ice-phase={phase} data-ice-paused={stopped}>
      <header className="ice-top">
        <div className="ice-titleline">
          <div className="ice-emblem" aria-hidden="true">
            <svg viewBox="0 0 30 30" focusable="false"><path d="m7 21 14-14 2.5 2.5-9.8 10.2c-1.3 1.4-2.9 2.2-4.8 2.3Z" fill="currentColor" /><ellipse cx="19" cy="21" rx="4" ry="2.2" fill="#8ee5ec" /></svg>
          </div>
          <h1 id={id + '-title'}>Buzda Gol</h1>
        </div>
        <div className="ice-top-actions">
          <button type="button" className="ice-action" onClick={() => setLocalPause(value => !value)} disabled={paused}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d={localPause ? 'm5 3 8 5-8 5Z' : 'M4 3h2.7v10H4zm5.3 0H12v10H9.3z'} fill="currentColor" /></svg>
            <span>{localPause ? 'Devam et' : 'Duraklat'}</span>
          </button>
          <button type="button" className="ice-action ice-exit" disabled={!!onImpact && phase === 'feedback'} onClick={onExit}>Çık</button>
        </div>
      </header>

      <div className="ice-prompt">
        <div className="ice-progress">
          <span>{practice ? 'Puansız ısınma' : `Tur ${round + 1} / 6`}{punctuationHint && <span> · {punctuationHint}</span>}</span>
          {!practice && <span className="ice-score" data-ice-score={displayedScore}>{displayedScore} puan</span>}
        </div>
        <p className="ice-question" id={id + '-question'}>
          {question.text.split(/(\S+□”?)/u).map((part, index) => {
            if (!part.includes('□')) return part
            const [word, end] = part.split('□')
            return (
              <span className="ice-last-word" key={index}>
                {word}<span className="ice-question-blank" aria-hidden="true" />
                <span className="ice-sr"> boşluk </span>{end}
              </span>
            )
          })}
        </p>
        {question.weather && (
          <ol className="ice-weather" role="list" aria-label="Hava gözlemleri">
            {question.weather.map((weather, index) => <li key={index}><WeatherMark weather={weather} /></li>)}
          </ol>
        )}
      </div>

      <div className="ice-stage" ref={stageRef} tabIndex={0} role="group" data-ice-stage
        aria-label="Atış sahası"
        aria-describedby={`${id}-question ${id}-keyboard ${id}-goals ${id}-goalie`}
        onKeyDown={stageKeys}>
        <p className="ice-sr" id={id + '-keyboard'}>
          {punctuationHint} {weatherAlt} Sol ve sağ okla nişan al. Enter veya boşluk tuşuyla atış yap.
          {aimedChoice >= 0 && ` Nişan soldan ${aimedChoice + 1}. kalede.`}
        </p>
        <p className="ice-sr" id={id + '-goals'}>
          Kaleler soldan sağa: {question.options.map((option, i) => `${i + 1}. kale, ${choiceName(option)}`).join('. ')}.
        </p>
        <p className="ice-sr" role="status" aria-live="polite" aria-atomic="true">
          {aim !== null && aimedChoice >= 0 && phase === 'ready' && `Nişan: soldan ${aimedChoice + 1}. kale, ${choiceName(question.options[aimedChoice])}.`}
        </p>
        <p className="ice-sr" id={id + '-goalie'} role="status" aria-live="polite" aria-atomic="true">
          {!practice && !stopped && reducedMotion && !feedbackChoice && `Soldan ${shield + 1}. kale kapalı.`}
          {!practice && canAim && !reducedMotion && (guarded ? 'Penguen hedefini koruyor.' : 'Hedefin açık.')}
        </p>
        <svg className="ice-svg" viewBox={`0 0 ${RINK_WIDTH} ${RINK_HEIGHT}`} aria-hidden="true"
          onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={finishDrag}
          onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag}>
          <ArenaArt id={id} />
          <rect x="298" y="463" width="124" height="106" rx="34" fill="transparent" data-ice-puck-hit />
          {goals.map((goal, index) => (
            <GoalArt key={index} id={id} choice={index} goal={goal} option={question.options[index]}
              status={feedbackChoice ? index === question.answer ? 'correct' : index === feedback.choice ? 'wrong' : undefined : undefined} />
          ))}
          {guide && (
            <g className="ice-guide" data-ice-aim={Math.round(aim ?? PUCK_START.x)}>
              <path d={`M${PUCK_START.x} ${PUCK_START.y - 6} ${guide.x} ${guide.y}`}
                fill="none" stroke="#294d74" strokeWidth="8.5" strokeDasharray="9 15" strokeLinecap="round" opacity=".86" />
              <path d={`M${PUCK_START.x} ${PUCK_START.y - 6} ${guide.x} ${guide.y}`}
                fill="none" stroke="#effdff" strokeWidth="3" strokeDasharray="9 15" strokeLinecap="round" opacity=".95" />
              <circle cx={guide.x} cy={guide.y} r="10" fill="#dff8ff" stroke="#435f86" strokeWidth="3" />
              <circle cx={guide.x} cy={guide.y} r="2.6" fill="#385274" />
            </g>
          )}
          {!practice && reducedMotion && !feedbackChoice && (
            <g data-ice-shield={shield} transform={`translate(${goals[shield].x} 224)`}>
              <path d="M0-26L25-17V0Q25 18 0 30Q-25 18-25 0V-17Z" fill="#773847" stroke="#ffdd89" strokeWidth="4" />
              <path d="M-10-9L10 11M10-9L-10 11" stroke="#fff4c5" strokeWidth="6" strokeLinecap="round" />
            </g>
          )}
          {!practice && (
            <g ref={keeperRef} transform={`translate(${keeperPosition(0, reducedMotion, introductory)} 345)`} data-ice-keeper>
              <PenguinArt />
            </g>
          )}
          <g ref={puckRef} transform={`translate(${PUCK_START.x} ${PUCK_START.y})`} data-ice-puck>
            <g transform="scale(1.16)"><PuckArt id={id} /></g>
          </g>
          {feedback && (phase === 'retry' || phase === 'feedback') && (
            <g transform={`translate(${feedback.impact.x} ${feedback.impact.y})`} className="ice-impact"
              stroke={feedback.outcome === 'correct' ? '#ddffb4' : '#effbff'}>
              <path d="M-12-8l-8-6m18 3-1-10m10 11 6-9m1 17 10-3" strokeWidth="3.8" strokeLinecap="round" />
            </g>
          )}
          {phase === 'ready' && (practice || !feedback) && guide === null && (
            <path className="ice-swipe-cue" transform={`rotate(${cueAngle} 360 477)`}
              d="m351 469 9-10 9 10m-18-13 9-10 9 10" fill="none" stroke="#446e93" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
          )}
        </svg>
        {stopped && (
          <div className="ice-pause-cover"><span>Oyun durakladı</span></div>
        )}
      </div>

      <div className="ice-bottom" onKeyDown={event => {
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
      }}>
        <div id={id + '-message'} className="ice-message" role="status" aria-live="polite" aria-atomic="true" data-ice-outcome={feedback?.outcome}>
          {feedback && (
            <>
              <strong>{feedbackText(feedback.outcome, practice, flagSide, reducedMotion)}</strong>
              {feedback.outcome === 'wrong' && !practice && <span className="ice-sr">Doğru kale: {choiceName(question.options[question.answer])}.</span>}
              {!practice && feedbackChoice && question.why && <span>{question.why}</span>}
            </>
          )}
          {!feedback && <span>{hint}</span>}
          {!feedback && showAim && <span className="ice-key-hint">← → ile seç. Enter ile at.</span>}
        </div>
        {waiting ? (
          <button type="button" className="ice-ready" ref={nextRef} disabled={stopped} data-ice-next aria-describedby={id + '-message'} onClick={advance}>
            {onImpact ? 'Sıramı gör' : 'Sonraki tur'} <span aria-hidden="true">→</span>
          </button>
        ) : phase === 'complete' && practice ? (
          <button type="button" className="ice-ready" ref={readyRef} onClick={acceptPractice} disabled={stopped} data-ice-ready>Hazırım <span aria-hidden="true">→</span></button>
        ) : (
          <button type="button" className="ice-aim-toggle" onClick={toggleAim} aria-controls={showAim ? controlsId : undefined}
            aria-expanded={showAim} aria-label={showAim ? 'Nişan düğmelerini gizle' : undefined} disabled={!canAim}>
            {showAim ? 'Gizle' : 'Nişan düğmeleri'}
          </button>
        )}
        {showAim && !waiting && phase !== 'complete' && (
          <div className="ice-aim-controls" id={controlsId} role="group" aria-label="Nişan düğmeleri">
            <button type="button" onClick={() => nudge(-1)} aria-disabled={!canAim} aria-label="Sola nişan al" data-ice-left>←</button>
            <button type="button" onClick={() => nudge(1)} aria-disabled={!canAim} aria-label="Sağa nişan al" data-ice-right>→</button>
            <button type="button" onClick={() => shoot(selectedAim)} aria-disabled={!canAim} data-ice-shoot>Atış yap</button>
          </div>
        )}
      </div>
    </section>
  )
}
