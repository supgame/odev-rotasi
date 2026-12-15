import { useEffect, useRef, useState, type ReactNode } from 'react'
import { report } from './activity'
import { errText, type Task } from '../data/types'
import { TaskRecorder } from './TaskRecorder'
import { hasUnopened, markOpened, taskKey } from './homework'
import { useStudentApi, useStudentPreview } from './previewContext'

// Öğretmen tek alana yazar: ilk paragraf yönerge, boş satırdan sonrası okuma metni.
export function TaskInstruction({ text }: { text: string }) {
  const clean = text.replace(/\r\n?/g, '\n').replace(/^(?:[^\S\n]*\n)+/, '').trimEnd()
  const gap = /\n(?:[^\S\n]*\n)+/.exec(clean)
  return <>
    <p className="individual-instruction">{gap ? clean.slice(0, gap.index) : clean}</p>
    {gap && <div className="individual-reading">{clean.slice(gap.index + gap[0].length)}</div>}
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

  async function submit(id: string, media: string) {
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

  const open = tasks.some(task => task.id === selected) ? selected : null
  const pending = tasks.filter(task => !task.submitted_at && !closed.includes(task.id))
  const keys = pending.map(task => taskKey(task.id))
  const fresh = preview ? keys.some(key => !preview.opened.has(key)) : hasUnopened(studentId, keys)
  // Görev bileşenleri listede ve ayrıntıda aynı yerde kalır; taslak ve kilit durumu kaybolmaz.
  return <div className="student-homework">
    <section className={open ? 'hw-detail' : 'hw-group hw-own'} aria-label={open ? 'Ödev ayrıntısı' : 'Bireysel ödevlerim'}>
      {!open && <h2>Bireysel ödevlerim{fresh && <span className="hw-alert" role="img" aria-label="Açılmamış ödev var">! Yeni</span>}</h2>}
      {tasks.map(task => <IndividualTask key={task.id} token={token} task={task} drafts={drafts}
        view={open === task.id ? 'detail' : !open && pending.includes(task) ? 'row' : 'none'}
        onOpen={() => {
          report(token, ['task_open', task.id])
          const key = taskKey(task.id)
          if (preview) preview.opened.add(key)
          else markOpened(studentId, key)
          setSelected(task.id)
        }}
        onBack={() => setSelected(null)} onSubmit={submit} onLock={onLock} />)}
      {!open && !pending.length && !error && <p className="hw-empty" role="status">{loaded ? 'Şu an bekleyen bireysel ödevin yok.' : 'Yükleniyor…'}</p>}
      {error && <p className="hw-problem" role="alert">{error} <button type="button" className="link hw-retry" onClick={() => { setError(''); setLoaded(false); setReload(value => value + 1) }}>Yeniden dene</button></p>}
    </section>
    {!open && children}
  </div>
}

function IndividualTask({ token, task, drafts, view, onOpen, onBack, onSubmit, onLock }: {
  token: string
  task: Task; drafts: Map<string, string>; view: 'row' | 'detail' | 'none'
  onOpen: () => void; onBack: () => void
  onSubmit: (id: string, media: string) => Promise<void>; onLock: (locked: boolean) => void
}) {
  const preview = useStudentPreview(token)
  const submitted = !!task.submitted_at
  const [recording, setRecording] = useState(false)
  const [media, setMedia] = useState(() => drafts.get(task.id) ?? '')
  const [busy, setBusy] = useState(false)
  const [closed, setClosed] = useState(false)
  const [error, setError] = useState('')
  const [decoding, setDecoding] = useState(false)
  const locked = recording || decoding || busy
  useEffect(() => {
    if (media) drafts.set(task.id, media); else drafts.delete(task.id)
  }, [drafts, task.id, media])
  useEffect(() => {
    if (!locked) return
    onLock(true)
    return () => onLock(false)
  }, [locked, onLock])
  async function choosePhoto(file?: File) {
    if (!file) return
    report(token, ['task_file', task.id])
    setMedia('')
    if (!file.type.startsWith('image/')) { setError('Bir fotoğraf seç.'); return }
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
      setError('Fotoğraf küçültülemedi. Daha küçük bir fotoğraf çek.')
    } catch { setError('Fotoğraf açılamadı. Başka bir fotoğraf dene.') }
    finally { if (objectUrl) URL.revokeObjectURL(objectUrl); setDecoding(false) }
  }
  async function submit() {
    if (!media || recording || busy || decoding) return
    setBusy(true)
    setError('')
    try {
      await onSubmit(task.id, media)
      setMedia('')
    } catch (e) {
      if (e instanceof Error && e.message === 'SET_KAPALI') {
        setMedia('')
        setClosed(true)
      } else setError(errText(e))
    } finally { setBusy(false) }
  }

  const titleId = 'hw-task-' + task.id
  if (view === 'none') return null
  if (view === 'row') return <div className="hw-row">
    <span id={titleId}>{task.title}</span>
    <button type="button" className="btn" aria-describedby={titleId} onClick={onOpen}>Başla</button>
  </div>
  return <article className="individual-task">
    <button type="button" className="btn ghost hw-back" disabled={locked} onClick={onBack}>Listeye dön</button>
    <h3>{task.title}</h3>
    <TaskInstruction text={task.instruction} />
    <div className="task-answer" onPlayCapture={() => report(token, ['task_play', task.id])}>
      {submitted ? <strong role="status">{preview ? 'Deneme tamamlandı. Dosya gönderilmedi.' : 'Ödevin öğretmenine ulaştı.'}</strong>
        : closed ? <strong role="status">Bu ödevin süresi bitti.</strong> : <>
        <h4>{task.kind === 'photo' ? 'Fotoğrafın' : 'Ses kaydın'}</h4>
        {task.kind === 'photo' ? <div className="task-photo-actions">
          {['Fotoğraf çek', 'Galeriden seç'].map((label, i) =>
            <label key={label} className="btn ghost task-upload">{label}
              <input type="file" accept="image/*" capture={i === 0 ? 'environment' : undefined}
                disabled={busy || decoding}
                onChange={e => { void choosePhoto(e.target.files?.[0]); e.target.value = '' }} />
            </label>)}
        </div> : <TaskRecorder audio={media || undefined} disabled={busy}
          onAudio={value => { if (value) report(token, ['task_record', task.id]); setMedia(value ?? '') }} onRecording={setRecording} />}
        {decoding && <p role="status">Fotoğraf hazırlanıyor…</p>}
        {media && !recording && <div className="task-preview">
          {task.kind === 'photo' && <>
            <img src={media} alt="Ödev fotoğrafının ön izlemesi" />
            <button type="button" className="btn ghost" disabled={busy || decoding} onClick={() => setMedia('')}>Fotoğrafı sil</button>
          </>}
          <button type="button" className="btn purple" disabled={busy || decoding} onClick={() => void submit()}>
            {busy ? 'Gönderiliyor…' : 'Öğretmenime gönder'}
          </button>
        </div>}
        {error && <p className="err" role="alert">{error}</p>}
        <p className="task-note">{preview ? 'Dosyan ve gönderimin bu denemede kalır.' : `Gönderdiğin ${task.kind === 'photo' ? 'fotoğraf' : 'ses kaydı'} 7 gün sonra silinir.`}</p>
      </>}
    </div>
  </article>
}
