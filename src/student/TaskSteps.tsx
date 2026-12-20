import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { report } from './activity'
import type { Task } from '../data/types'
import { MAX_SECONDS, clock, type useTaskRecorder } from './TaskRecorder'
import { MAX_TASK_RECORDINGS, stepDisplayTitle, type TaskStep } from './taskSequence'
import { useStudentPreview } from './previewContext'
import { TaskArt } from './TaskArt'
import './TaskSteps.css'

type Recorder = ReturnType<typeof useTaskRecorder>

/** Ödevin tek adımı: o anda yapılacak tek iş, gerekiyorsa metni ve büyük ileri düğmesi. */
export function TaskStepView({ token, task, steps, step: rawStep, setStep, media, clips, onRecord, onClearClip, busy, decoding, closed, error, recorder, locked, onBack, onNext, onPhoto, onClear, onSubmit }: {
  token: string
  task: Task
  steps: TaskStep[]
  step: number
  setStep: (step: number) => void
  media: string
  clips: string[]
  onRecord: () => void
  onClearClip: () => void
  busy: boolean
  decoding: boolean
  closed: boolean
  error: string
  recorder: Recorder
  locked: boolean
  onBack: () => void
  onNext?: () => void
  onPhoto: (file?: File) => void
  onClear: () => void
  onSubmit: () => void
}) {
  const preview = useStudentPreview(token)
  const top = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const step = Math.min(Math.max(rawStep, 0), steps.length - 1)
  const current = steps[step]
  const last = steps.length - 1
  const recordSteps = steps.flatMap((item, index) => item.record ? [index] : [])
  const recordIndex = recordSteps.indexOf(step)
  const clip = recordIndex < 0 ? '' : clips[recordIndex] ?? ''
  const missing = recordSteps.find((_, index) => !clips[index])
  const tooMany = recordSteps.length > MAX_TASK_RECORDINGS
  const submitted = !!task.submitted_at
  const recording = recorder.state === 'recording'
  const audio = task.kind === 'audio'
  const returnToText = current.kind === 'question' && steps[step - 1]?.kind === 'read' && !!steps[step - 1].text

  // Yeni adımda sayfa adımın başına gelir, ekran okuyucu yeni başlığı okur.
  const first = useRef(true)
  useEffect(() => {
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    top.current?.scrollIntoView?.({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
    if (!first.current) heading.current?.focus?.({ preventScroll: true })
    first.current = false
  }, [step, submitted, closed])

  const go = (to: number) => setStep(Math.min(Math.max(to, 0), last))

  const status = recorder.state !== 'idle' && <div className="step-rec" role="status" aria-live="polite">
    <span className="step-rec-dot" aria-hidden="true" />
    <span className="step-rec-text">{recorder.state === 'starting' ? 'Mikrofon açılıyor…'
      : recorder.state === 'finishing' ? 'Kaydın hazırlanıyor…'
      : <>Kayıt alınıyor <b>{clock(recorder.seconds)}</b><small> / {clock(MAX_SECONDS)}</small></>}</span>
  </div>

  const displayTitle = stepDisplayTitle(current)
  const counting = steps.some(s => s.kind === 'count')
  const art: 'prepare' | 'listen' | 'done' | null = submitted || closed ? (submitted ? 'done' : null)
    : current.kind === 'prep' ? (counting ? 'listen' : 'prepare')
    : current.kind === 'send' ? 'listen' : null

  let body
  let actions
  if (submitted || closed) {
    body = <div className="step-done" role="status">
      <p>{closed ? 'Bu ödevin süresi bitti.' : preview ? 'Deneme tamamlandı. Dosya gönderilmedi.' : 'Ödevin öğretmenine ulaştı.'}</p>
    </div>
    actions = onNext && submitted
      ? primary('Sıradaki ödev', onNext, false, 'next')
      : primary('Listeye dön', onBack, false, 'next')
  } else if (tooMany) {
    body = <p className="step-line" role="alert">Bu ödevde çok fazla ses kaydı var. Öğretmeninden ödevi bölmesini iste. Bir ödevde en fazla {MAX_TASK_RECORDINGS} ses kaydı olabilir.</p>
    actions = primary('Listeye dön', onBack, false, 'back')
  } else {
    body = <StepContent key={step + '-' + recording} step={current} recording={recording}
      start={!!current.record && !clip && !recorder.busy && recorder.supported && !recorder.error} />
    actions = stepActions()
  }

  function primary(label: string, onClick: () => void, disabled = false, icon?: IconName) {
    return <button type="button" className="btn big step-primary" disabled={disabled} onClick={onClick}>{icon && <Icon name={icon} />}{label}</button>
  }

  function stepActions() {
    const canBack = step > 0 && !recorder.busy && !returnToText
    const back = canBack && <button type="button" className="btn ghost step-link step-back" disabled={locked} onClick={() => go(step - 1)}><Icon name="back" />Geri</button>
    if (current.kind === 'prep') return primary('Hazırım', () => go(1), false, 'next')
    if (current.kind === 'think') return <>{primary('Okudum, yazmaya geç', () => go(step + 1), false, 'next')}{back}</>
    if (current.kind === 'write') return <>{primary(current.title === 'Yap' ? 'Yaptım' : 'Yazdım', () => go(step + 1), false, 'check')}{back}</>
    if (current.kind === 'check') return <>{primary('Kontrol ettim', () => go(step + 1), false, 'check')}{back}</>
    if (current.kind === 'photo') return <>{photoActions()}{back}</>
    if (current.kind === 'send') return <>{sendActions()}{back}</>
    if (recording) return primary('Kaydı bitir', recorder.stop, false, 'check')
    if (recorder.busy) return primary(recorder.state === 'starting' ? 'Mikrofon açılıyor…' : 'Kaydın hazırlanıyor…', () => {}, true)
    if (!clip) return <>
      {recorder.supported
        ? primary('Kaydı başlat', onRecord, false, 'mic')
        : primary('Sonraki adıma bak', () => go(step + 1), false, 'next')}
      {recorder.supported && recorder.error && <button type="button" className="btn ghost step-link" onClick={() => go(step + 1)}>Sonraki adıma bak</button>}
      {back}
    </>
    const next = steps[step + 1]
    const label = next?.kind === 'send' ? 'Kayıtlarımı gör' : next?.kind === 'question' ? 'Soruya geç' : 'Sonraki adıma geç'
    return <>{primary(label, () => go(step + 1), false, 'next')}
      {recorder.supported && <button type="button" className="btn ghost step-link" onClick={onRecord}>Yeniden kaydet</button>}
      <button type="button" className="btn ghost step-link" onClick={onClearClip}>Kaydı sil</button>{back}</>
  }

  function photoActions() {
    const picker = (label: string, camera: boolean, main: boolean) =>
      <label key={label} className={`btn ${main ? 'big step-primary' : 'ghost step-link'} task-upload`}>{main && <Icon name="camera" />}{label}
        <input type="file" accept="image/*" capture={camera ? 'environment' : undefined} disabled={busy || decoding}
          onChange={e => { onPhoto(e.target.files?.[0]); e.target.value = '' }} />
      </label>
    if (media) return <>
      <button type="button" className="btn big step-primary" disabled={busy || decoding} onClick={onSubmit}><Icon name="send" />{busy ? 'Gönderiliyor…' : 'Öğretmenime gönder'}</button>
      {picker('Başka fotoğraf çek', true, false)}
      <button type="button" className="btn ghost step-link" disabled={busy || decoding} onClick={onClear}>Fotoğrafı sil</button>
    </>
    return <>{picker('Fotoğraf çek', true, true)}{picker('Galeriden seç', false, false)}</>
  }

  function sendActions() {
    if (recorder.busy) return null
    if (missing !== undefined) return primary('Eksik kayda dön', () => go(missing), false, 'back')
    return primary(busy ? 'Gönderiliyor…' : preview ? 'Denemeyi bitir' : 'Öğretmenime gönder', onSubmit, busy, 'send')
  }

  const sendBody = !submitted && !closed && !tooMany && (current.kind === 'send' || current.kind === 'photo') && <>
    {current.kind === 'send' && <div className="step-clip-list">
      <p className="step-line">{missing !== undefined ? 'Henüz tamamlanmamış kaydın var.'
        : preview ? 'Kayıtlarını dinle. Hazırsan denemeyi bitir.' : 'Kayıtlarını dinle. Hazırsan öğretmenine gönder.'}</p>
      {recordSteps.map((index, i) => <section key={index} className="step-clip">
        <h4>{i + 1}. {clipTitle(steps[index])}</h4>
        {clips[i] && <ClipPlayer src={clips[i]} label={`${i + 1}. ${clipTitle(steps[index])} kaydın`} />}
        <button type="button" className="btn ghost step-link" disabled={locked} aria-label={`${i + 1}. kaydı ${clips[i] ? 'değiştir' : 'tamamla'}`} onClick={() => go(index)}>{clips[i] ? 'Kaydı değiştir' : 'Kaydı tamamla'}</button>
      </section>)}
    </div>}
    {current.kind === 'photo' && decoding && <p className="step-line" role="status">Fotoğraf hazırlanıyor…</p>}
    {current.kind === 'photo' && media && <img className="step-photo" src={media} alt="Ödev fotoğrafının ön izlemesi" />}
    <p className="task-note">{preview ? 'Dosyan ve gönderimin bu denemede kalır.' : `Gönderdiğin ${audio ? 'ses kayıtları' : 'fotoğraf'} 7 gün sonra silinir.`}</p>
  </>

  const needStart = !submitted && !closed && !tooMany && !!current.record && !clip && !recorder.busy && recorder.supported
  const title = submitted ? 'Bitti!' : closed ? 'Süre bitti'
    : tooMany ? 'Ödev çok uzun' : current.kind === 'prep' ? 'Hazır mısın?'
    : current.kind === 'send' && preview ? 'Dinle ve denemeyi bitir' : displayTitle
  const lockBack = locked || recorder.busy || recording

  return <article ref={top} className="individual-task task-steps" onPlayCapture={event => {
    top.current?.querySelectorAll('audio').forEach(player => { if (player !== event.target) player.pause() })
    report(token, ['task_play', task.id])
  }}>
    <div className="step-top">
      {!tooMany && !recorder.busy && (!submitted && !closed || onNext) && <button type="button" className="btn ghost step-link hw-back" disabled={lockBack} onClick={onBack}><Icon name="back" />Listeye dön</button>}
      {!submitted && !closed && !tooMany && <span className="step-count" role="img" aria-label={`Adım ${step + 1} / ${steps.length}`}>
        <span className="step-bar" aria-hidden="true"><i style={{ width: `${((step + 1) / steps.length) * 100}%` }} /></span>
        <b aria-hidden="true">{step + 1}/{steps.length}</b>
      </span>}
      <span className="step-task-title">{task.title}</span>
    </div>
    {status}
    {recorder.error && <p className="err step-err" role="alert">{recorder.error}</p>}
    {art && !tooMany && <TaskArt kind={art} className="step-art" />}
    {returnToText && !submitted && !closed && !tooMany && !recorder.busy &&
      <button type="button" className="btn ghost step-link step-back step-to-text" disabled={locked} onClick={() => go(step - 1)}><Icon name="back" />Metne dön</button>}
    <h3 ref={heading} tabIndex={-1} className="step-title">{title}</h3>
    {body}
    {sendBody}
    {!submitted && !closed && !tooMany && current.record && clip && !recorder.busy && <div className="step-clip" key={step}>
      <p className="step-line">Kaydın hazır. Dinleyebilirsin.</p>
      <ClipPlayer src={clip} label={`${displayTitle} kaydın`} />
    </div>}
    {!submitted && !closed && !tooMany && audio && !recorder.supported && current.record && !clip && <p className="step-cue">Ses kaydı için bir büyüğünden yardım iste.</p>}
    {needStart && !shapeGuide(current) && !recorder.error && <p className="step-cue">{current.kind === 'count' ? 'Önce kaydı başlat, sonra say.'
      : current.options ? 'Önce kaydı başlat.'
      : current.kind === 'question' ? 'Önce kaydı başlat, sonra cevabını söyle.'
      : current.text ? 'Önce kaydı başlat, sonra oku.' : 'Önce kaydı başlat.'}</p>}
    {error && !submitted && <p className="err step-err" role="alert">{error}</p>}
    <div className="step-actions">{actions}</div>
  </article>
}

function clipTitle(step: TaskStep) {
  return step.kind === 'question' ? step.question ?? step.lines[0] ?? stepDisplayTitle(step) : stepDisplayTitle(step)
}

function ClipPlayer({ src, label }: { src: string; label: string }) {
  const player = useRef<HTMLAudioElement>(null)
  useLayoutEffect(() => {
    const audio = player.current
    return () => audio?.pause()
  }, [src])
  return <audio ref={player} controls preload="metadata" src={src} aria-label={label} />
}

type IconName = 'next' | 'back' | 'check' | 'mic' | 'send' | 'camera'
const ICONS: Record<IconName, string> = {
  next: 'M5 12h14M13 6l6 6-6 6',
  back: 'M15 5l-7 7 7 7',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM6 11a6 6 0 0 0 12 0M12 17v4',
  send: 'M4 12 20 4l-5 16-3-7-8-1Z',
  camera: 'M4 8h4l2-3h4l2 3h4v11H4ZM12 11a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
}
function Icon({ name }: { name: IconName }) {
  return <svg className="step-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={ICONS[name]} /></svg>
}

const norm = (s: string) => s.toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const ASK_ECHO = /^(?:sonra |şimdi )?bu soruyu (?:cevapla|yanıtla)[.!]?$/u

/** Öğrencinin gördüğü içerik gövdesi. readOnly: şekiller işaretlenemez, kayıt sırasındaki yönerge gösterilir. */
export function StepContent({ step, recording = false, start = false, readOnly = false }: {
  step: TaskStep; recording?: boolean; start?: boolean; readOnly?: boolean
}) {
  const shape = shapeGuide(step)
  return shape && step.shapes
    ? <CountAlong rows={step.shapes} shape={shape} recording={recording} start={start} readOnly={readOnly} />
    : <StepBody step={step} hideTitleEcho={stepDisplayTitle(step)} />
}

function StepBody({ step, hideTitleEcho }: { step: TaskStep; hideTitleEcho: string }) {
  // Başlıkla aynı olan ya da görünen soruyu yeniden söyleyen yönerge gösterilmez; metin ve soru olduğu gibi kalır.
  const lines = step.lines.filter(l => norm(l) !== norm(hideTitleEcho) && !(step.question && ASK_ECHO.test(l.trim().toLocaleLowerCase('tr'))))
  return <div className="step-body">
    {!step.options && lines.map((line, i) => <p key={i} className="step-line">{line}</p>)}
    {step.text && <div className="individual-reading step-reading">{step.text}</div>}
    {step.question && <p className="step-question">{step.question}</p>}
    {step.options && <ul className="step-options">{step.options.map((o, i) => <li key={i}>{o}</li>)}</ul>}
    {step.options && lines.map((line, i) => <p key={i} className="step-line">{line}</p>)}
    {step.material && <div className="step-material">{step.material}</div>}
    {step.shapes && <div className="step-shapes" role="img" aria-label="Sayılacak şekiller">
      {step.shapes.map((row, r) => <div key={r} className="step-shape-row">
        {row.map((shape, i) => <span key={i}>{shape}</span>)}
      </div>)}
    </div>}
  </div>
}

const guides = [
  { match: /^[★☆⭐]$/u, name: 'yıldız', touch: 'yıldıza' },
  { match: /^[■□]$/u, name: 'kare', touch: 'kareye' },
  { match: /^[▲△]$/u, name: 'üçgen', touch: 'üçgene' },
]

// Özel bir sayma kuralı varsa öğretmenin kendi yönergesini koru.
function shapeGuide(step: TaskStep) {
  if (!step.shapes || !step.lines.length || !step.lines.every(line =>
    /^(?:her şekli bir kez göstererek sesli say|her grubun sonunda kaç tane olduğunu söyle|şekilleri tek tek say|sonunda kaç tane bulduğunu söyle)[.!]?$/u.test(line.toLocaleLowerCase('tr'))
  )) return
  const cells = step.shapes.flat()
  return guides.find(g => cells.length && cells.every(c => g.match.test(c)))
}

function CountAlong({ rows, shape, recording, start, readOnly = false }: {
  rows: string[][]; shape: typeof guides[number]; recording: boolean; start: boolean; readOnly?: boolean
}) {
  const [marked, setMarked] = useState<Record<string, boolean>>({})
  return <div className="step-body">
    {start && <p className="step-cue">Önce “Kaydı başlat” düğmesine bas.</p>}
    <p className="step-line">Her {shape.touch} bir kez dokun. Dokunurken sesli say.</p>
    {rows.length > 1 && <p className="step-line">Üst sıradan başla. Alt sırada kaldığın sayıdan devam et.</p>}
    <div className="step-shapes count-along">
      {rows.map((row, r) => <div key={r} className="step-shape-row">
        {row.map((symbol, i) => {
          const id = r + '-' + i
          if (readOnly) return <span key={id}>{symbol}</span>
          return <button type="button" key={id} aria-label={shape.name} aria-pressed={!!marked[id]}
            onClick={() => setMarked(m => ({ ...m, [id]: !m[id] }))}>{symbol}</button>
        })}
      </div>)}
    </div>
    <p className="step-line">{rows.length === 2 ? 'İki sırada toplam kaç' : 'Kaç'} {shape.name} var? {recording ? 'Cevabını sesli söyle.' : 'Sayınca cevabını söyle.'}</p>
  </div>
}
