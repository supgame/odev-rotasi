import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { report } from './activity'
import { errText, type Task } from '../data/types'
import { useTaskRecorder } from './TaskRecorder'
import { TaskStepView } from './TaskSteps'
import { buildTaskSteps, MAX_TASK_RECORDINGS, nextInSeries, splitInstruction, visibleTasks } from './taskSequence'
import { hasUnopened, markOpened, taskKey } from './homework'
import { useStudentApi, useStudentPreview } from './previewContext'

// Öğretmen tek alana yazar: ilk paragraf yönerge, boş satırdan sonrası okuma metni.
export function TaskInstruction({ text }: { text: string }) {
  const { directions, reading } = splitInstruction(text)
  return <>
    <p className="individual-instruction">{directions}</p>
    {reading && <div className="individual-reading">{reading}</div>}
  </>
}

export function IndividualTasks({ token, studentId, drafts, onSessionExpired, onLock, children }: {
  token: string
  studentId: string
  drafts: Map<string, string> // görev id → gönderilmemiş kayıt/fotoğraf; sahibi StudentApp
  onSessionExpired: () => void
  onLock: (locked: boolean) => void
  children?: ReactNode
}) {
  const api = useStudentApi(token)
  const preview = useStudentPreview(token)
  const [tasks, setTasks] = useState<Task[]>([])
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [closed, setClosed] = useState<string[]>([])
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    let request = 0
    async function load() {
      const id = ++request
      try {
        const assigned = await api.studentTasks(token)
        const next = preview ? assigned : assigned.filter(task => Date.parse(task.closes_at) > Date.now())
        if (id !== request) return
        const usable = new Set(next.filter(task => !task.submitted_at).map(task => task.id))
        for (const key of drafts.keys()) if (!usable.has(key)) drafts.delete(key)
        setTasks(current => {
          const confirmed = new Map(current.map(task => [task.id, task.submitted_at]))
          return next.map(task => ({ ...task, submitted_at: task.submitted_at ?? confirmed.get(task.id) ?? null }))
        })
        setError('')
        setLoaded(true)
      } catch (e) {
        if (id !== request) return
        if (e instanceof Error && e.message === 'OTURUM_YOK') onSessionExpired()
        else { setError('Ödevlerin bir kısmı şu an yüklenemedi.'); setLoaded(true) }
      }
    }
    void load()
    window.addEventListener('focus', load)
    return () => {
      mounted.current = false
      request++
      window.removeEventListener('focus', load)
    }
  }, [api, token, drafts, onSessionExpired, reload, preview])

  async function submit(id: string, media: string | string[]) {
    try {
      await api.submitTask(token, id, media)
    } catch (e) {
      if (e instanceof Error && e.message === 'OTURUM_YOK' && mounted.current) onSessionExpired()
      if (e instanceof Error && e.message === 'SET_KAPALI') { drafts.delete(id); setClosed(current => [...current, id]) }
      if (!(e instanceof Error) || e.message !== 'ZATEN_GONDERILDI') throw e
    }
    drafts.delete(id)
    const submitted_at = new Date().toISOString()
    setTasks(current => current.map(task => task.id === id ? { ...task, submitted_at } : task))
  }

  function openTask(task: Task) {
    report(token, ['task_open', task.id])
    const key = taskKey(task.id)
    if (preview) preview.opened.add(key)
    else markOpened(studentId, key)
    setSelected(task.id)
  }

  const open = tasks.some(task => task.id === selected) ? selected : null
  const pending = tasks.filter(task => !task.submitted_at && !closed.includes(task.id))
  // Aynı teslim saatli "1.", "2." ödevler sırayla tek tek görünür; ilgisiz ödevler aynen kalır.
  const visible = visibleTasks(pending)
  const keys = visible.map(task => taskKey(task.id))
  const fresh = preview ? keys.some(key => !preview.opened.has(key)) : hasUnopened(studentId, keys)
  // Görev bileşenleri listede ve ayrıntıda aynı yerde kalır; taslak, adım ve kilit durumu kaybolmaz.
  return <div className="student-homework">
    <section className={open ? 'hw-detail' : 'hw-group hw-own'} aria-label={open ? 'Ödev ayrıntısı' : 'Bireysel ödevlerim'}>
      {!open && <h2>Bireysel ödevlerim{fresh && <span className="hw-alert" role="img" aria-label="Açılmamış ödev var">! Yeni</span>}</h2>}
      {tasks.map(task => {
        const next = open === task.id && task.submitted_at ? nextInSeries(pending, task) : null
        return <IndividualTask key={task.id} token={token} task={task} drafts={drafts}
          view={open === task.id ? 'detail' : !open && visible.includes(task) ? 'row' : 'none'}
          onOpen={() => openTask(task)}
          onNext={next ? () => openTask(next) : undefined}
          onBack={() => setSelected(null)} onSubmit={submit} onLock={onLock} />
      })}
      {!open && !pending.length && !error && <p className="hw-empty" role="status">{loaded ? 'Şu an bekleyen bireysel ödevin yok.' : 'Yükleniyor…'}</p>}
      {error && <p className="hw-problem" role="alert">{error} <button type="button" className="link hw-retry" onClick={() => { setError(''); setLoaded(false); setReload(value => value + 1) }}>Yeniden dene</button></p>}
    </section>
    {!open && children}
  </div>
}

function IndividualTask({ token, task, drafts, view, onOpen, onNext, onBack, onSubmit, onLock }: {
  token: string
  task: Task; drafts: Map<string, string>; view: 'row' | 'detail' | 'none'
  onOpen: () => void; onNext?: () => void; onBack: () => void
  onSubmit: (id: string, media: string | string[]) => Promise<void>; onLock: (locked: boolean) => void
}) {
  const steps = useMemo(() => buildTaskSteps(task), [task])
  const recordSteps = steps.flatMap((item, index) => item.record ? [index] : [])
  const tooMany = recordSteps.length > MAX_TASK_RECORDINGS
  const [media, setMedia] = useState(() => task.kind === 'photo' ? drafts.get(task.id) ?? '' : '')
  const [clips, setClips] = useState<string[]>(() => {
    const draft = drafts.get(task.id)
    if (!draft || task.kind !== 'audio') return []
    if (draft.startsWith('data:audio/')) return [draft]
    try {
      const values: unknown = JSON.parse(draft)
      return Array.isArray(values) && values.every(value => typeof value === 'string') ? values : []
    } catch { return [] }
  })
  // Taslak tamamlanmışsa dinleme ekranına, eksikse ilk eksik kayda dön.
  const [step, setStep] = useState(() => {
    if (media) return steps.length - 1
    if (!clips.some(Boolean)) return 0
    return recordSteps.find((_, index) => !clips[index]) ?? steps.length - 1
  })
  const [busy, setBusy] = useState(false)
  const [closed, setClosed] = useState(false)
  const [error, setError] = useState('')
  const [decoding, setDecoding] = useState(false)
  const recordIndex = recordSteps.indexOf(step)
  const recordingIndex = useRef(-1)
  const recorder = useTaskRecorder({
    onAudio: value => {
      const index = recordingIndex.current
      if (index < 0) return
      report(token, ['task_record', task.id])
      setClips(previous => recordSteps.map((_, i) => i === index ? value : previous[i] ?? ''))
      setError('')
    },
  })
  function startRecording() {
    if (recordIndex < 0 || recorder.busy || busy || tooMany) return
    recordingIndex.current = recordIndex
    void recorder.start()
  }
  function clearClip() {
    if (recordIndex < 0 || recorder.busy || busy) return
    setClips(previous => recordSteps.map((_, i) => i === recordIndex ? '' : previous[i] ?? ''))
    recorder.clearError()
    setError('')
  }
  function changeStep(next: number) {
    if (recorder.busy || busy || decoding) return
    recorder.clearError()
    setError('')
    setStep(next)
  }
  const locked = recorder.busy || decoding || busy
  useEffect(() => {
    const draft = task.kind === 'audio'
      ? clips.some(Boolean) ? JSON.stringify(clips) : ''
      : media
    if (draft) drafts.set(task.id, draft); else drafts.delete(task.id)
  }, [drafts, task.id, task.kind, media, clips])
  useEffect(() => {
    if (!locked) return
    onLock(true)
    return () => onLock(false)
  }, [locked, onLock])
  async function choosePhoto(file?: File) {
    if (!file) return
    report(token, ['task_file', task.id])
    setMedia('')
    if (!file.type.startsWith('image/')) { setError('Bu bir fotoğraf değil. Bir fotoğraf seç.'); return }
    setDecoding(true)
    let objectUrl = ''
    try {
      const img = new Image()
      objectUrl = URL.createObjectURL(file)
      img.src = objectUrl
      await img.decode()
      const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error()
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      const jpegPrefix = 'data:image/jpeg;base64,'
      for (const quality of [.82, .72, .62, .52, .42]) {
        const preview = canvas.toDataURL('image/jpeg', quality)
        const padding = preview.endsWith('==') ? 2 : preview.endsWith('=') ? 1 : 0
        const bytes = (preview.length - jpegPrefix.length) * 3 / 4 - padding
        if (preview.startsWith(jpegPrefix) && bytes <= 1024 * 1024) {
          report(token, ['task_photo', task.id])
          setMedia(preview)
          setError('')
          return
        }
      }
      setError('Bu fotoğraf olmadı. Defterine biraz yaklaşıp bir daha çek.')
    } catch { setError('Fotoğraf açılmadı. Bir daha dene.') }
    finally { if (objectUrl) URL.revokeObjectURL(objectUrl); setDecoding(false) }
  }
  const submitting = useRef(false)
  async function submit() {
    if (recorder.busy || submitting.current || decoding || tooMany) return
    const complete = recordSteps.length > 0 && recordSteps.every((_, index) => !!clips[index])
    if (task.kind === 'audio' ? !complete : !media) return
    const payload = task.kind === 'photo' ? media : recordSteps.length === 1 ? clips[0] : recordSteps.map((_, index) => clips[index])
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      await onSubmit(task.id, payload)
      setMedia('')
      setClips([])
    } catch (e) {
      if (e instanceof Error && e.message === 'SET_KAPALI') {
        setMedia('')
        setClips([])
        setClosed(true)
      } else setError(errText(e))
    } finally { submitting.current = false; setBusy(false) }
  }

  const titleId = 'hw-task-' + task.id
  if (view === 'none') return null
  if (view === 'row') return <div className="hw-row">
    <span id={titleId}>{task.title}</span>
    <button type="button" className="btn" aria-describedby={titleId} onClick={onOpen}>Başla</button>
  </div>
  return <TaskStepView token={token} task={task} steps={steps} step={step} setStep={changeStep}
    media={media} clips={clips} onRecord={startRecording} onClearClip={clearClip} busy={busy} decoding={decoding} closed={closed} error={error} recorder={recorder}
    locked={locked} onBack={onBack} onNext={onNext} onPhoto={file => void choosePhoto(file)}
    onClear={() => { setMedia(''); setError('') }} onSubmit={() => void submit()} />
}
