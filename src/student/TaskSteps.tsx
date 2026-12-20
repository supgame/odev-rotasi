import { useEffect, useRef, useState } from 'react'
import { report } from './activity'
import type { Task } from '../data/types'
import { MAX_SECONDS, clock, type useTaskRecorder } from './TaskRecorder'
import { stepDisplayTitle, type TaskStep } from './taskSequence'
import { useStudentPreview } from './previewContext'
import { TaskArt } from './TaskArt'
import './TaskSteps.css'

type Recorder = ReturnType<typeof useTaskRecorder>

/** Ödevin tek adımı: o anda yapılacak tek iş, gerekiyorsa metni ve büyük ileri düğmesi. */
export function TaskStepView({ token, task, steps, step: rawStep, setStep, media, busy, decoding, closed, error, recorder, locked, onBack, onNext, onPhoto, onClear, onSubmit }: {
  token: string
  task: Task
  steps: TaskStep[]
  step: number
  setStep: (step: number) => void
  media: string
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
  const recordAt = Math.max(0, steps.findIndex(s => s.record))
  const submitted = !!task.submitted_at
  const recording = recorder.state === 'recording'
  const audio = task.kind === 'audio'
  const looking = !submitted && !closed && !media && !recorder.busy && !current.record
    && (current.kind === 'question' || current.kind === 'count')

  // Yeni adımda sayfa adımın başına gelir, ekran okuyucu yeni başlığı okur.
  const first = useRef(true)
  useEffect(() => {
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    top.current?.scrollIntoView?.({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
    if (!first.current) heading.current?.focus?.({ preventScroll: true })
    first.current = false
  }, [step, submitted, closed])

  const go = (to: number) => setStep(Math.min(Math.max(to, 0), last))
  const startRecording = () => { go(recordAt); void recorder.start() }

  const status = recorder.state !== 'idle' && <div className="step-rec" role="status" aria-live="polite">
    <span className="step-rec-dot" aria-hidden="true" />
    <span className="step-rec-text">{recorder.state === 'starting' ? 'Mikrofon açılıyor…'
      : recorder.state === 'finishing' ? 'Kaydın hazırlanıyor…'
      : <>Kayıt alınıyor <b>{clock(recorder.seconds)}</b><small> / {clock(MAX_SECONDS)}</small></>}</span>
  </div>

  const displayTitle = stepDisplayTitle(current)
  const shape = shapeGuide(current)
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
  } else {
    body = <StepContent key={step + '-' + recording} step={current} recording={recording}
      start={!!current.record && !media && !recorder.busy && recorder.supported && !recorder.error} />
    actions = stepActions()
  }

  function primary(label: string, onClick: () => void, disabled = false, icon?: IconName) {
    return <button type="button" className="btn big step-primary" disabled={disabled} onClick={onClick}>{icon && <Icon name={icon} />}{label}</button>
  }

  function stepActions() {
    const locking = busy || decoding || recorder.state === 'starting' || recorder.state === 'finishing'
    // Kayıt sürerken hazırlığa dönülmez; yalnız önceki içerik adımına geri gidilir.
    const canBack = step > 0 && !(recording && steps[step - 1].kind === 'prep')
    const back = canBack && <button type="button" className="btn ghost step-link step-back" disabled={locking} onClick={() => go(step - 1)}><Icon name="back" />Geri</button>
    if (current.kind === 'prep') return primary('Hazırım', () => go(1), false, 'next')
    if (current.kind === 'think') return <>{primary('Okudum, yazmaya geç', () => go(step + 1), false, 'next')}{back}</>
    if (current.kind === 'write') return <>{primary(current.title === 'Yap' ? 'Yaptım' : 'Yazdım', () => go(step + 1), false, 'check')}{back}</>
    if (current.kind === 'check') return <>{primary('Kontrol ettim', () => go(step + 1), false, 'check')}{back}</>
    if (current.kind === 'photo') return <>{photoActions()}{back}</>
    if (current.kind === 'send') return <>{sendActions()}{back}</>
    // Ses adımları: okuma, sayma, soru
    const next = steps[step + 1]
    const lastContent = next?.kind === 'send'
    if (recording) {
      if (lastContent) return <>{primary('Kaydı bitir', recorder.stop, false, 'check')}{back}</>
      const label = shape && next.kind === 'count' ? shapeGuide(next)?.next ?? 'Sonraki şekle geç'
        : next.kind === 'question' ? 'Okudum, soruya geç'
        : next.kind === 'count' ? (current.kind === 'count' ? 'Saydım, sıradakine geç' : 'Okudum, saymaya geç') : 'İleri'
      return <>{primary(label, () => go(step + 1), false, 'next')}
        <button type="button" className="btn ghost step-link" onClick={recorder.stop}>Kaydı bitir</button>{back}</>
    }
    if (recorder.busy) return <>{primary(recorder.state === 'starting' ? 'Mikrofon açılıyor…' : 'Kaydın hazırlanıyor…', () => {}, true)}{back}</>
    const peekLabel = next.kind === 'question' ? 'Önce soruya bak' : 'Sonraki şekillere bak'
    if (current.record && !media && recorder.supported) return <>
      {primary('Kaydı başlat', startRecording, false, 'mic')}
      {!lastContent && <button type="button" className="btn ghost step-link step-look" onClick={() => go(step + 1)}>{peekLabel}</button>}
      {back}
    </>
    if (!media && lastContent) {
      if (current.record) return back
      const label = steps[recordAt].kind === 'count' ? shapeGuide(steps[recordAt])?.back ?? 'İlk gruba dön' : 'Metne dön'
      return <>{primary(label, () => go(recordAt), false, 'back')}{step - 1 !== recordAt && back}</>
    }
    if (current.record && media) return <>{primary('İleri', () => go(step + 1), false, 'next')}
      {recorder.supported && <button type="button" className="btn ghost step-link step-look" onClick={startRecording}>Baştan kaydet</button>}{back}</>
    return <>{primary(media ? 'İleri' : peekLabel, () => go(step + 1), false, 'next')}{back}</>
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
    if (media && !recorder.busy) return <>
      <button type="button" className="btn big step-primary" disabled={busy} onClick={onSubmit}><Icon name="send" />{busy ? 'Gönderiliyor…' : 'Öğretmenime gönder'}</button>
      {recorder.supported && <button type="button" className="btn ghost step-link" disabled={busy} onClick={startRecording}>Yeniden kaydet</button>}
      <button type="button" className="btn ghost step-link" disabled={busy} onClick={onClear}>Kaydı sil</button>
    </>
    if (recorder.busy) return null
    return recorder.supported ? primary('Kaydı başlat', startRecording, false, 'mic') : null
  }

  const sendBody = !submitted && !closed && (current.kind === 'send' || current.kind === 'photo') && <>
    {current.kind === 'send' && (media && !recorder.busy
      ? <><p className="step-line">Kaydını dinle. Beğendiysen öğretmenine gönder.</p><audio controls preload="metadata" src={media} aria-label="Ses kaydın" /></>
      : !recorder.busy && <p className="step-line">{recorder.supported ? 'Henüz ses kaydın yok. Kaydı başlatıp ödevini sesli yap.' : 'Bu cihazda ses kaydı açılmıyor. Bir büyüğüne haber ver.'}</p>)}
    {current.kind === 'photo' && decoding && <p className="step-line" role="status">Fotoğraf hazırlanıyor…</p>}
    {current.kind === 'photo' && media && <img className="step-photo" src={media} alt="Ödev fotoğrafının ön izlemesi" />}
    <p className="task-note">{preview ? 'Dosyan ve gönderimin bu denemede kalır.' : `Gönderdiğin ${audio ? 'ses kaydı' : 'fotoğraf'} 7 gün sonra silinir.`}</p>
  </>

  // Kayıt başlamadan, kaydın önce başlatılması gerektiği anlaşılsın.
  const needStart = !submitted && !closed && !!current.record && !media && !recorder.busy && recorder.supported && !recording
  const title = submitted ? 'Bitti!' : closed ? 'Süre bitti'
    : current.kind === 'prep' ? 'Hazır mısın?'
    : looking && current.kind === 'question' ? 'Soruya göz at' : displayTitle
  const lockBack = locked || recorder.busy || recording

  return <article ref={top} className="individual-task task-steps" onPlayCapture={() => report(token, ['task_play', task.id])}>
    <div className="step-top">
      {(!submitted && !closed || onNext) && <button type="button" className="btn ghost step-link hw-back" disabled={lockBack} onClick={onBack}><Icon name="back" />Listeye dön</button>}
      {!submitted && !closed && <span className="step-count" role="img" aria-label={`Adım ${step + 1} / ${steps.length}`}>
        <span className="step-bar" aria-hidden="true"><i style={{ width: `${((step + 1) / steps.length) * 100}%` }} /></span>
        <b aria-hidden="true">{step + 1}/{steps.length}</b>
      </span>}
      <span className="step-task-title">{task.title}</span>
    </div>
    {status}
    {recorder.error && <p className="err step-err" role="alert">{recorder.error}</p>}
    {art && <TaskArt kind={art} className="step-art" />}
    <h3 ref={heading} tabIndex={-1} className="step-title">{title}</h3>
    {body}
    {sendBody}
    {looking && <p className="step-cue">Şu an sesin kaydedilmiyor. {steps[recordAt].kind === 'count'
      ? shapeGuide(steps[recordAt])?.restart ?? 'Kaydı ilk grupta başlat.'
      : 'Metne dönüp kaydı başlat. Önce oku, sonra cevabını söyle.'}</p>}
    {!submitted && !closed && audio && !recorder.supported && current.record && !media && <p className="step-cue">Ses kaydı için bir büyüğünden yardım iste.</p>}
    {needStart && !shape && !recorder.error && <p className="step-cue">{current.kind === 'count' ? 'Önce kaydı başlat, sonra say.' : current.text ? 'Önce kaydı başlat, sonra oku.' : 'Önce kaydı başlat.'}</p>}
    {error && !submitted && <p className="err step-err" role="alert">{error}</p>}
    <div className="step-actions">{actions}</div>
  </article>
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
const ASK_ECHO = /^(?:sonra |şimdi )?(?:aynı kayıtta )?bu soruyu (?:cevapla|yanıtla)[.!]?$/u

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
    {lines.map((line, i) => <p key={i} className="step-line">{line}</p>)}
    {step.text && <div className="individual-reading step-reading">{step.text}</div>}
    {step.question && <p className="step-question">{step.question}</p>}
    {step.options && <ul className="step-options">{step.options.map((o, i) => <li key={i}>{o}</li>)}</ul>}
    {step.material && <div className="step-material">{step.material}</div>}
    {step.shapes && <div className="step-shapes" role="img" aria-label="Sayılacak şekiller">
      {step.shapes.map((row, r) => <div key={r} className="step-shape-row">
        {row.map((shape, i) => <span key={i}>{shape}</span>)}
      </div>)}
    </div>}
  </div>
}

const guides = [
  { match: /^[★☆⭐]$/u, name: 'yıldız', touch: 'yıldıza', next: 'Yıldızlara geç', back: 'Yıldızlara dön', restart: 'Kaydı yıldızlarda başlat.' },
  { match: /^[■□]$/u, name: 'kare', touch: 'kareye', next: 'Karelere geç', back: 'Karelere dön', restart: 'Kaydı karelerde başlat.' },
  { match: /^[▲△]$/u, name: 'üçgen', touch: 'üçgene', next: 'Üçgenlere geç', back: 'Üçgenlere dön', restart: 'Kaydı üçgenlerde başlat.' },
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
