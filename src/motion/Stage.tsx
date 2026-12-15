import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Art } from './Art'
import { ClockBoard, Emphasis, MultiplyBoard } from './Boards'
import { Interaction } from './Interaction'
import lessonData from './lessons.json'
import questionData from './questions.json'
import type { Frame, StageProps } from './model'
import './Stage.css'

const lessons = lessonData as unknown as Record<string, Frame[]>
const questions = questionData as unknown as Record<string, Frame[]>
const repeatsInTask = new Set(['3-4', '4-7', '3-5', '3-7'])

const title: Record<string, string> = {
  '3m': 'Saatleri okuyalım',
  '3t': 'Büyük harfler',
  '4m': 'Alt alta çarpma',
  '4t': 'Olaylar ve atasözleri',
}

type Playback = 'ready' | 'playing' | 'paused' | 'silent' | 'error' | 'done'

function audioUrl(clip: string, index: number) {
  return `${import.meta.env.BASE_URL}motion/${clip}-${index}.mp3`
}

interface PlayerProps {
  frames: Frame[]
  clip: string
  heading: string
  lesson: boolean
  onChangeMode: () => void
  backToQuestion: boolean
  active: boolean
  props: StageProps
}

export function Stage(props: StageProps) {
  const topic = String(props.grade) + (props.index < 5 ? 'm' : 't')
  return <TopicStage key={`${topic}-${props.intro}`} topic={topic} props={props} />
}

function TopicStage({ topic, props }: { topic: string; props: StageProps }) {
  const [lesson, setLesson] = useState(props.intro)
  const [questionOpened, setQuestionOpened] = useState(!props.intro)
  const questionClip = `${props.grade}-${props.index}`
  const lessonFrames = lessons[topic]
  const questionFrames = questions[questionClip]

  function openQuestion() {
    setQuestionOpened(true)
    setLesson(false)
  }

  return (
    <>
      {lesson && (lessonFrames?.length ? (
        <ScenePlayer key={topic} frames={lessonFrames} clip={topic} heading={title[topic]} lesson active
          onChangeMode={openQuestion} backToQuestion={questionOpened} props={props} />
      ) : (
        <section className="motion-stage">
          <p>Anlatım şu anda açılamıyor.</p>
          <button type="button" className="motion-button" onClick={openQuestion}>Soruya geç</button>
        </section>
      ))}
      {questionOpened && (
        <div key="question-scene" hidden={lesson}>
          {questionFrames?.length ? (
            <ScenePlayer key={questionClip} frames={questionFrames} clip={questionClip} heading={title[topic]}
              lesson={false} active={!lesson} onChangeMode={() => setLesson(true)} backToQuestion={false} props={props} />
          ) : <Interaction {...props} intro={false} />}
        </div>
      )}
    </>
  )
}

function ScenePlayer({ frames, clip, heading, lesson, onChangeMode, backToQuestion, active, props }: PlayerProps) {
  const hasSavedAnswer = !lesson && props.answer !== undefined
  const [position, setPosition] = useState(hasSavedAnswer ? frames.length - 1 : 0)
  const [visiblePosition, setVisiblePosition] = useState<number | null>(hasSavedAnswer ? frames.length - 1 : null)
  const [status, setStatus] = useState<Playback>(hasSavedAnswer ? 'done' : 'ready')
  const [unlocked, setUnlocked] = useState(hasSavedAnswer)
  const audio = useRef<HTMLAudioElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const response = useRef<HTMLDivElement>(null)
  const continueButton = useRef<HTMLButtonElement>(null)
  const focusAfterFinish = useRef(false)
  const source = useRef(-1)
  const playRequest = useRef(0)
  const frame = visiblePosition === null ? undefined : frames[visiblePosition]
  const starting = status === 'playing' && visiblePosition !== position
  const last = position === frames.length - 1
  const awaitingAnswer = !lesson && status === 'done'
  const dedicatedBoard = awaitingAnswer && clip === '4-0'

  useEffect(() => {
    const media = audio.current
    return () => {
      playRequest.current += 1
      media?.pause()
    }
  }, [])

  useEffect(() => {
    if (!active || status !== 'playing' || visiblePosition !== position || last) return
    const prefetch = document.createElement('link')
    prefetch.rel = 'prefetch'
    prefetch.href = audioUrl(clip, position + 1)
    document.head.append(prefetch)
    return () => { prefetch.remove() }
  }, [active, clip, last, position, status, visiblePosition])

  useLayoutEffect(() => {
    if (!active || status !== 'done' || !focusAfterFinish.current) return
    focusAfterFinish.current = false
    if (lesson) continueButton.current?.focus()
    else response.current?.focus()
  }, [active, lesson, status])

  function finish() {
    focusAfterFinish.current = Boolean(controls.current?.contains(document.activeElement))
    setUnlocked(true)
    setStatus('done')
  }

  function startMedia(media: HTMLAudioElement) {
    const request = ++playRequest.current
    setStatus('playing')
    void media.play().catch((error: unknown) => {
      if (request !== playRequest.current) return
      if (error instanceof DOMException && error.name === 'NotSupportedError') {
        setVisiblePosition(source.current)
        setStatus('error')
      } else {
        setStatus('paused')
      }
    })
  }

  function move(index: number, play: boolean) {
    const media = audio.current
    if (!media) return
    playRequest.current += 1
    media.pause()
    media.src = audioUrl(clip, index)
    source.current = index
    setPosition(index)
    if (play) {
      if (index < position) setVisiblePosition(null)
      startMedia(media)
    } else {
      setVisiblePosition(index)
      setStatus('silent')
    }
  }

  function pausePlayback() {
    playRequest.current += 1
    audio.current?.pause()
    setStatus('paused')
  }

  function changeMode() {
    if (status === 'playing') pausePlayback()
    onChangeMode()
  }

  function playOrPause() {
    const media = audio.current
    if (!media) return
    if (status === 'playing') {
      pausePlayback()
    } else if (status === 'paused' && source.current === position) {
      startMedia(media)
    } else {
      move(position, true)
    }
  }

  function nextWithoutAudio() {
    if (last) finish()
    else move(position + 1, false)
  }

  function onEnded() {
    if (!active || status !== 'playing' || !audio.current?.ended) return
    if (last) finish()
    else move(position + 1, true)
  }

  function onMediaError() {
    if (!audio.current?.error || status === 'silent' || status === 'done') return
    playRequest.current += 1
    setVisiblePosition(position)
    setStatus('error')
  }

  const artwork = !dedicatedBoard && frame?.art
  const clock = !dedicatedBoard && frame?.clock
  const top = dedicatedBoard ? undefined : frame?.top
  const hasVisual = Boolean(artwork || clock || top !== undefined)
  const quiet = awaitingAnswer && repeatsInTask.has(clip)
  const hasCopy = !quiet && Boolean(frame?.line || frame?.note || (!clock && frame?.digital))
  const topic = String(props.grade) + (props.index < 5 ? 'm' : 't')
  const showAdvance = status === 'silent' || status === 'error'
  const caption = dedicatedBoard ? 'Şimdi yerini sen seç.' : frame?.caption ?? frame?.say

  return (
    <section className="motion-stage" aria-label={lesson ? `${heading} konu anlatımı` : `${heading} etkileşimli soru`}>
      <header className="motion-header">
        <div>
          <p className="motion-kicker">{lesson ? 'Konu anlatımı' : 'Soru sahnesi'}</p>
          <h2>{heading}</h2>
        </div>
        {(!lesson || backToQuestion) && (
          <button type="button" className="motion-button motion-quiet" onClick={changeMode}>
            {lesson ? 'Sorulara dön' : 'Konu anlatımı'}
          </button>
        )}
      </header>

      {caption && <p className="motion-caption" role={awaitingAnswer ? 'status' : undefined}>{caption}</p>}

      <div className={`motion-scene${hasVisual && hasCopy ? ' has-visual-copy' : ''}`}>
        {frame && hasVisual && (
          <div className="motion-visual">
            {artwork && <Art name={artwork} phase={frame.phase ?? 0} />}
            {clock && <ClockBoard clock={clock} focus={frame.focus} digital={frame.digital} arc={lesson && topic === '3m'} />}
            {top !== undefined && <MultiplyBoard frame={{ ...frame, top }} />}
          </div>
        )}
        {frame && hasCopy && (
          <div className="motion-copy">
            {frame.line && <p className="motion-line motion-pop" key={frame.line}><Emphasis>{frame.line}</Emphasis></p>}
            {frame.note && <p className="motion-note motion-pop" key={frame.note}><Emphasis>{frame.note}</Emphasis></p>}
            {!clock && frame.digital && <output className="motion-digital motion-pop" key={frame.digital}>{frame.digital}</output>}
          </div>
        )}
        {!hasVisual && !hasCopy && !dedicatedBoard && !quiet && (status === 'ready'
          ? <Invite topic={topic} />
          : <span className="motion-blank">{starting ? 'Ses hazırlanıyor…' : ''}</span>)}
        {unlocked && !lesson && (
          <div className="motion-challenge" hidden={!awaitingAnswer} ref={response} tabIndex={-1}>
            <p className="motion-kicker" role="status">{awaitingAnswer ? 'Cevap zamanı' : ''}</p>
            <Interaction {...props} intro={false} />
          </div>
        )}
      </div>

      {status === 'error' && <p className="motion-audio-error" role="status">Ses açılmadı. Okuyarak devam edebilirsin.</p>}

      <div className="motion-progress" role="progressbar" aria-label="Sahne adımları"
        aria-valuenow={position + 1} aria-valuemin={1} aria-valuemax={frames.length}>
        {frames.map((_, index) => <span aria-hidden="true" key={index} className={index < position || status === 'done'
          ? 'motion-past' : index === position ? 'motion-current' : undefined} />)}
      </div>

      <div className="motion-controls" ref={controls}>
        {status === 'done' ? (
          <>
            {lesson && <button type="button" className="motion-button motion-primary" ref={continueButton} onClick={onChangeMode}>Sorulara geç <span aria-hidden="true">→</span></button>}
            <button type="button" className="motion-button" onClick={() => move(0, true)}>
              <ControlIcon icon="repeat" /> Baştan dinle
            </button>
          </>
        ) : (
          <>
            {position > 0 && <button type="button" className="motion-button motion-icon" aria-label="Önceki adım" title="Önceki adım"
              onClick={() => move(position - 1, status === 'playing' || status === 'paused')}><ControlIcon icon="previous" /></button>}
            <button type="button" className="motion-button motion-primary" onClick={playOrPause}>
              <ControlIcon icon={status === 'playing' ? 'pause' : 'play'} />
              {status === 'playing' ? 'Duraklat' : status === 'paused' ? 'Devam et' : status === 'error' ? 'Sesi yeniden aç' : 'Dinle'}
            </button>
            {position > 0 && <button type="button" className="motion-button motion-icon" aria-label="Bu adımı tekrar dinle" title="Bu adımı tekrar dinle" onClick={() => move(position, true)}>
              <ControlIcon icon="repeat" />
            </button>}
            {showAdvance ? <button type="button" className="motion-button" onClick={nextWithoutAudio}>
              {last ? lesson ? 'Anlatımı bitir' : 'Cevapla' : 'Sonraki adım'} <span aria-hidden="true">→</span>
            </button> : (
              <button type="button" className="motion-button motion-quiet" onClick={() => {
                playRequest.current += 1
                audio.current?.pause()
                setVisiblePosition(position)
                setStatus('silent')
              }}>Okuyarak ilerle</button>
            )}
          </>
        )}
      </div>
      <audio ref={audio} preload="none" onEnded={onEnded} onError={onMediaError} onPlaying={() => {
        const media = audio.current
        if (active && status === 'playing' && media && !media.paused && media.currentSrc === media.src) {
          setVisiblePosition(source.current)
        }
      }} onPause={() => {
        const media = audio.current
        if (status === 'playing' && media?.paused && !media.ended && media.currentSrc === media.src) setStatus('paused')
      }} />
    </section>
  )
}

function Invite({ topic }: { topic: string }) {
  const icons: Record<string, string> = {
    '3m': 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.5l3 2',
    '3t': 'M5 19l4-12 4 12M6.5 15h5M16 19v-8m0-3v.5',
    '4m': 'M7 7l10 10M17 7L7 17M4 20h16',
    '4t': 'M4 6c3-1.200 6-1.200 8 .5 2-1.700 5-1.700 8-.5v12c-3-1.200-6-1.200-8 .5-2-1.700-5-1.700-8-.5z M12 6.500v12',
  }
  return <div className="motion-invite">
    <span className="motion-invite-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.900"
        strokeLinecap="round" strokeLinejoin="round"><path d={icons[topic] ?? icons['3m']} /></svg>
    </span>
    <span>Başlamaya hazır mısın?</span>
    <small>Dinle düğmesine dokun.</small>
  </div>
}

function ControlIcon({ icon }: { icon: 'play' | 'pause' | 'repeat' | 'previous' }) {
  const paths = {
    play: 'M9 5l11 7-11 7z',
    pause: 'M9 6v12m6-12v12',
    repeat: 'M4 11a8 8 0 1 1 2.3 6.7M4 5v6h6',
    previous: 'M6 6v12m11-12l-8 6 8 6z',
  }
  return <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill={icon === 'play' ? 'currentColor' : 'none'}
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={paths[icon]} /></svg>
}
