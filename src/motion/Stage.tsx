import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Art } from './Art'
import { ClockBoard, Emphasis, MultiplyBoard } from './Boards'
import { Interaction } from './Interaction'
import { Practice } from './Practice'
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

const questionPrompts: Record<string, string> = {
  '3-0': 'Dijital saati seç.',
  '3-1': 'Bilete yazılacak saati seç.',
  '3-3': 'Efe bu saati nasıl okumalı?',
  '3-6': 'İki adı da doğru yazan cümleyi seç.',
  '3-8': 'Günlüğe yazılacak doğru cümleyi seç.',
  '3-9': 'Doğru yazılan duyuruyu seç.',
  '4-3': 'Bora hangi adımı unutmuş?',
  '4-5': 'Atasözü bu olayda ne anlatıyor?',
  '4-6': 'Olaya uyan atasözünü seç.',
  '4-8': 'Atasözünün olaya neden uyduğunu açıklayan cümleyi seç.',
  '4-9': 'Atasözünü anlatan devam cümlesini seç.',
}

type Playback = 'ready' | 'playing' | 'paused' | 'silent' | 'error' | 'waiting' | 'done'

function audioUrl(clip: string, index: number) {
  return `${import.meta.env.BASE_URL}motion/${clip}-${index}.mp3?v=20261215b`
}

interface PlayerProps {
  frames: Frame[]
  clip: string
  heading: string
  lesson: boolean
  onChangeMode: () => void
  backToQuestion: boolean
  active: boolean
  focusOnActivate: boolean
  props: StageProps
}

export function Stage(props: StageProps) {
  const topic = String(props.grade) + (props.index < 5 ? 'm' : 't')
  return <TopicStage key={`${props.grade}-${props.index}`} topic={topic} props={props} />
}

function TopicStage({ topic, props }: { topic: string; props: StageProps }) {
  const [lesson, setLesson] = useState(props.intro)
  const [questionOpened, setQuestionOpened] = useState(!props.intro)
  const [focusOnActivate, setFocusOnActivate] = useState(false)
  const questionClip = `${props.grade}-${props.index}`
  const lessonFrames = lessons[topic]
  const questionFrames = questions[questionClip]

  function openQuestion() {
    setFocusOnActivate(true)
    setQuestionOpened(true)
    setLesson(false)
  }

  return (
    <>
      {lesson && (lessonFrames?.length ? (
        <ScenePlayer key={topic} frames={lessonFrames} clip={topic} heading={title[topic]} lesson active
          onChangeMode={openQuestion} backToQuestion={questionOpened} focusOnActivate={focusOnActivate} props={props} />
      ) : (
        <section className="motion-stage" data-mode="lesson">
          <p>Anlatım şu anda açılamıyor.</p>
          <button type="button" className="motion-button" onClick={openQuestion}>Soruya geç</button>
        </section>
      ))}
      {questionOpened && (
        <div key="question-scene" hidden={lesson}>
          {questionFrames?.length ? (
            <ScenePlayer key={questionClip} frames={questionFrames} clip={questionClip} heading={title[topic]}
              lesson={false} active={!lesson} focusOnActivate={focusOnActivate} onChangeMode={() => {
                setFocusOnActivate(true)
                setLesson(true)
              }} backToQuestion={false} props={props} />
          ) : <Interaction {...props} intro={false} />}
        </div>
      )}
    </>
  )
}

function ScenePlayer({ frames, clip, heading, lesson, onChangeMode, backToQuestion, active, focusOnActivate, props }: PlayerProps) {
  const hasSavedAnswer = !lesson && props.answer !== undefined
  const [position, setPosition] = useState(hasSavedAnswer ? frames.length - 1 : 0)
  const [visiblePosition, setVisiblePosition] = useState<number | null>(hasSavedAnswer ? frames.length - 1 : null)
  const [status, setStatus] = useState<Playback>(hasSavedAnswer ? 'done' : 'ready')
  const [unlocked, setUnlocked] = useState(hasSavedAnswer)
  const [subtitles, setSubtitles] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [positiveStep, setPositiveStep] = useState<number>()
  const stage = useRef<HTMLDialogElement>(null)
  const scene = useRef<HTMLDivElement>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const response = useRef<HTMLDivElement>(null)
  const practicePrompt = useRef<HTMLParagraphElement>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  const continueButton = useRef<HTMLButtonElement>(null)
  const playButton = useRef<HTMLButtonElement>(null)
  const advanceButton = useRef<HTMLButtonElement>(null)
  const focusNext = useRef<'finish' | 'practice' | 'scene' | 'play' | 'advance'>(null)
  const playback = useRef(status)
  const source = useRef(-1)
  const playRequest = useRef(0)

  const frame = visiblePosition === null ? undefined : frames[visiblePosition]
  const starting = status === 'playing' && visiblePosition !== position
  const last = position === frames.length - 1
  const awaitingAnswer = !lesson && status === 'done'
  const dedicatedBoard = awaitingAnswer && clip === '4-0'
  const reading = status === 'silent' || status === 'error'
  const practice = lesson && visiblePosition === position && (reading || status === 'waiting')
    ? frame?.practice : undefined

  useLayoutEffect(() => {
    if (stage.current) stage.current.open = true
  }, [])

  useLayoutEffect(() => {
    if (!active || !focusOnActivate) return
    if (response.current && !response.current.hidden) response.current.focus()
    else playButton.current?.focus()
  }, [active, focusOnActivate])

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
    if (!active) return
    if (status === 'done' && focusNext.current === 'finish') {
      focusNext.current = null
      if (lesson) continueButton.current?.focus()
      else response.current?.focus()
    } else if (practice && focusNext.current === 'practice') {
      focusNext.current = null
      practicePrompt.current?.focus()
    } else if (focusNext.current === 'scene') {
      focusNext.current = null
      scene.current?.focus({ preventScroll: true })
    } else if (focusNext.current === 'play') {
      focusNext.current = null
      playButton.current?.focus()
    } else if (reading && focusNext.current === 'advance') {
      focusNext.current = null
      advanceButton.current?.focus()
    }
  }, [active, lesson, position, practice, reading, status])

  function updateStatus(next: Playback) {
    playback.current = next
    setStatus(next)
  }

  function stopAudio() {
    playRequest.current += 1
    audio.current?.pause()
  }

  function finish(focus = Boolean(controls.current?.contains(document.activeElement))) {
    focusNext.current = focus ? 'finish' : null
    setUnlocked(true)
    updateStatus('done')
  }

  function startMedia(media: HTMLAudioElement) {
    const request = ++playRequest.current
    updateStatus('playing')
    void media.play().catch((error: unknown) => {
      if (request !== playRequest.current) return
      if (error instanceof DOMException && error.name === 'NotSupportedError') showAudioError()
      else updateStatus('paused')
    })
  }

  function move(index: number, play: boolean) {
    const media = audio.current
    if (!media) return
    stopAudio()
    source.current = play ? index : -1
    setPosition(index)
    if (play) {
      media.src = audioUrl(clip, index)
      if (index < position) setVisiblePosition(null)
      startMedia(media)
    } else {
      setVisiblePosition(index)
      updateStatus('silent')
    }
  }

  function changeMode() {
    if (playback.current === 'playing') {
      stopAudio()
      updateStatus('paused')
    }
    onChangeMode()
  }

  function restart(index: number, play: boolean) {
    setPositiveStep(undefined)
    move(index, play)
    if (!play && lesson && frames[index]?.practice) focusNext.current = 'practice'
    else if (status === 'done' || index === 0) focusNext.current = 'play'
  }

  function playOrPause() {
    const media = audio.current
    if (!media) return
    if (playback.current === 'playing') {
      stopAudio()
      updateStatus('paused')
    } else if (playback.current === 'paused' && source.current === position) {
      startMedia(media)
    } else {
      restart(position, true)
    }
  }

  function readStep() {
    stopAudio()
    setVisiblePosition(position)
    updateStatus('silent')
    focusNext.current = lesson && frames[position]?.practice ? 'practice' : 'advance'
  }

  function nextWithoutAudio() {
    if (lesson && frames[position]?.practice) return
    if (last) finish()
    else {
      move(position + 1, false)
      if (lesson && frames[position + 1]?.practice) focusNext.current = 'practice'
    }
  }

  function onEnded() {
    const media = audio.current
    if (!active || playback.current !== 'playing' || !media?.ended || media.currentSrc !== media.src) return
    const index = source.current
    if (lesson && frames[index]?.practice) {
      setVisiblePosition(index)
      if (controls.current?.contains(document.activeElement)) focusNext.current = 'practice'
      updateStatus('waiting')
    } else if (index === frames.length - 1) finish()
    else move(index + 1, true)
  }

  function onMediaError() {
    const media = audio.current
    const running = playback.current === 'playing' || playback.current === 'paused'
    if (!active || !running || !media?.error || (media.currentSrc && media.currentSrc !== media.src)) return
    showAudioError()
  }

  function showAudioError() {
    playRequest.current += 1
    setVisiblePosition(source.current)
    if (controls.current?.contains(document.activeElement)) {
      focusNext.current = lesson && frames[source.current]?.practice ? 'practice' : 'advance'
    }
    updateStatus('error')
  }

  function solvePractice() {
    const currentStatus = playback.current
    if (!practice || (currentStatus !== 'waiting' && currentStatus !== 'silent' && currentStatus !== 'error')) return
    if (last) {
      setPositiveStep(position)
      finish(true)
      return
    }
    setPositiveStep(position + 1)
    focusNext.current = currentStatus !== 'waiting' && frames[position + 1]?.practice ? 'practice' : 'scene'
    move(position + 1, currentStatus === 'waiting')
  }

  function toggleExpanded() {
    const dialog = stage.current
    if (!dialog) return
    if (dialog.matches(':modal')) {
      dialog.close()
    } else {
      dialog.open = false
      dialog.showModal()
      setExpanded(true)
      expandButton.current?.focus()
    }
  }

  function restoreStage() {
    const dialog = stage.current
    if (!dialog || dialog.matches(':modal')) return
    dialog.open = true
    setExpanded(false)
    expandButton.current?.focus({ preventScroll: true })
  }

  const artwork = !dedicatedBoard && frame?.art
  const clock = !dedicatedBoard && frame?.clock
  const top = dedicatedBoard ? undefined : frame?.top
  const hasVisual = Boolean(artwork || clock || top !== undefined)
  const quiet = awaitingAnswer && repeatsInTask.has(clip)
  const note = top === undefined ? frame?.note : undefined
  const hasCopy = !quiet && Boolean(frame?.line || note || (!clock && frame?.digital))
  const topic = String(props.grade) + (props.index < 5 ? 'm' : 't')
  const showAdvance = reading && !practice
  const showRead = !reading
  const caption = !awaitingAnswer && !starting && (subtitles || reading) ? frame?.caption ?? frame?.say : undefined
  const questionPrompt = questionPrompts[clip]

  return (
    <dialog ref={stage} className="motion-stage" data-mode={lesson ? 'lesson' : 'question'}
      onClose={restoreStage}
      aria-label={lesson ? `${heading} konu anlatımı` : `${heading} etkileşimli soru`}>
      <div className="motion-player">
        {lesson ? (
          <header className="motion-header">
            <h2>{heading}</h2>
            <div className="motion-header-actions">
              {backToQuestion && <button type="button" className="motion-button motion-quiet" onClick={changeMode}>
                Sorulara dön
              </button>}
              <button type="button" ref={expandButton} className="motion-button" onClick={toggleExpanded}>
                <ControlIcon icon={expanded ? 'shrink' : 'expand'} /> {expanded ? 'Tam ekrandan çık' : 'Tam ekran'}
              </button>
            </div>
          </header>
        ) : (
          <div className="motion-question-actions">
            <button type="button" className="motion-button motion-quiet" onClick={changeMode}>Konu anlatımı</button>
          </div>
        )}

        <div className={`motion-scene${hasVisual && hasCopy && top === undefined ? ' has-visual-copy' : ''}`}
          ref={scene} tabIndex={-1}>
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
              {note && <p className="motion-note motion-pop" key={note}><Emphasis>{note}</Emphasis></p>}
              {!clock && frame.digital && <output className="motion-digital motion-pop" key={frame.digital}>{frame.digital}</output>}
            </div>
          )}
          {!hasVisual && !hasCopy && !awaitingAnswer && !practice && (status === 'ready'
            ? <Invite topic={topic} />
            : <span className="motion-blank">{status === 'paused' ? 'Dinlemeye devam etmek için “Devam et”e dokun.' : 'Ses hazırlanıyor…'}</span>)}
          {practice && <Practice exercise={practice} key={position} promptRef={practicePrompt} onCorrect={solvePractice} />}
          {lesson && <div className="motion-practice-success" role="status">
            {positiveStep === position && (status === 'done' ? 'Doğru seçim, eline sağlık!' : 'Doğru, şimdi çözümü birlikte görelim.')}
          </div>}
          {unlocked && !lesson && (
            <div className="motion-challenge" hidden={!awaitingAnswer} ref={response} tabIndex={-1}
              data-has-prompt={Boolean(questionPrompt) || undefined}>
              {questionPrompt && <p className="motion-question-prompt">{questionPrompt}</p>}
              <Interaction {...props} intro={false} />
            </div>
          )}
        </div>

        {caption && <p className="motion-caption">{caption}</p>}
        {status === 'error' && <p className="motion-audio-error" role="status">Ses açılmadı. Okuyarak devam edebilirsin.</p>}

        <div className="motion-progress" role="progressbar" aria-label="Sahne adımları"
          aria-valuenow={position + 1} aria-valuemin={1} aria-valuemax={frames.length}>
          {frames.map((_, index) => <span aria-hidden="true" key={index} className={index < position || status === 'done'
            ? 'motion-past' : index === position ? 'motion-current' : undefined} />)}
        </div>

        <div className="motion-controls" ref={controls}>
          <div className="motion-control-group">
            {status === 'done' ? (
              <>
                {lesson && <button type="button" className="motion-button motion-primary" ref={continueButton} onClick={onChangeMode}>Sorulara geç <span aria-hidden="true">→</span></button>}
                <button type="button" className="motion-button" onClick={() => restart(0, true)}>
                  <ControlIcon icon="repeat" /> Baştan dinle
                </button>
              </>
            ) : (
              <>
                {position > 0 && <button type="button" className="motion-button motion-icon" aria-label="Önceki adım" title="Önceki adım"
                  onClick={() => restart(position - 1, status === 'playing' || status === 'paused' || status === 'waiting')}><ControlIcon icon="previous" /></button>}
                <button type="button" className="motion-button motion-primary" ref={playButton} onClick={playOrPause}>
                  <ControlIcon icon={status === 'playing' ? 'pause' : 'play'} />
                  {status === 'playing' ? 'Duraklat' : status === 'paused' ? 'Devam et' : status === 'error' ? 'Sesi yeniden aç' : 'Dinle'}
                </button>
                {position > 0 && <button type="button" className="motion-button motion-icon" aria-label="Bu adımı tekrar dinle" title="Bu adımı tekrar dinle" onClick={() => restart(position, true)}>
                  <ControlIcon icon="repeat" />
                </button>}
                {showAdvance && <button type="button" className="motion-button" ref={advanceButton} onClick={nextWithoutAudio}>
                  {last ? lesson ? 'Anlatımı bitir' : 'Cevapla' : 'Sonraki adım'} <span aria-hidden="true">→</span>
                </button>}
              </>
            )}
          </div>
          {showRead && status !== 'done' && (
            <div className="motion-control-group">
              <button type="button" className="motion-button motion-quiet" onClick={readStep}>Okuyarak ilerle</button>
              <button type="button" className="motion-button motion-caption-toggle" aria-pressed={subtitles}
                onClick={() => setSubtitles(value => !value)}>Altyazı</button>
            </div>
          )}
        </div>
        <audio ref={audio} preload="none" onEnded={onEnded} onError={onMediaError} onPlaying={() => {
          const media = audio.current
          if (active && playback.current === 'playing' && media && !media.paused && media.currentSrc === media.src) {
            setVisiblePosition(source.current)
          }
        }} onPause={() => {
          const media = audio.current
          if (active && playback.current === 'playing' && media?.paused && !media.ended && !media.error && media.currentSrc === media.src) {
            updateStatus('paused')
          }
        }} />
      </div>
    </dialog>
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

function ControlIcon({ icon }: { icon: 'play' | 'pause' | 'repeat' | 'previous' | 'expand' | 'shrink' }) {
  const paths = {
    play: 'M9 5l11 7-11 7z',
    pause: 'M9 6v12m6-12v12',
    repeat: 'M4 11a8 8 0 1 1 2.3 6.7M4 5v6h6',
    previous: 'M6 6v12m11-12l-8 6 8 6z',
    expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
    shrink: 'M4 9h5V4m6 0v5h5M9 20v-5H4m16 0h-5v5',
  }
  return <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill={icon === 'play' ? 'currentColor' : 'none'}
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={paths[icon]} /></svg>
}
