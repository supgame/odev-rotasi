import { useEffect, useRef, useState } from 'react'
import { api } from '../data/api'
import { errText, type Task } from '../data/types'
import { Icon } from '../ui/Icon'
import { TaskRecorder } from './TaskRecorder'

export function IndividualTasks({ token, onSessionExpired }: {
  token: string
  onSessionExpired: () => void
}) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    let request = 0
    async function load() {
      const id = ++request
      try {
        const next = await api.studentTasks(token)
        if (id !== request) return
        setTasks(current => {
          const confirmed = new Map(current.map(task => [task.id, task.submitted_at]))
          return next.map(task => ({ ...task, submitted_at: task.submitted_at ?? confirmed.get(task.id) ?? null }))
        })
        setError('')
      } catch (e) {
        if (id !== request) return
        if (e instanceof Error && e.message === 'OTURUM_YOK') onSessionExpired()
        else setError('Bireysel ödevler şu an yüklenemedi.')
      }
    }
    void load()
    window.addEventListener('focus', load)
    return () => {
      mounted.current = false
      request++
      window.removeEventListener('focus', load)
    }
  }, [token, onSessionExpired, reload])

  async function submit(id: string, media: string) {
    try {
      await api.submitTask(token, id, media)
    } catch (e) {
      if (e instanceof Error && e.message === 'OTURUM_YOK' && mounted.current) onSessionExpired()
      if (!(e instanceof Error) || e.message !== 'ZATEN_GONDERILDI') throw e
    }
    const submitted_at = new Date().toISOString()
    setTasks(current => current.map(task => task.id === id ? { ...task, submitted_at } : task))
  }

  if (!tasks.length && !error) return null
  return <section className="panel student-individual-tasks" aria-labelledby="individual-title">
    <h2 id="individual-title"><Icon name="pencil" size={24} /> Sana özel ödevler</h2>
    {error && <p className="hint" role="status">{error} <button type="button" className="link" onClick={() => setReload(value => value + 1)}>Yenile</button></p>}
    {!!tasks.length && <p className="hint">Gönderdiğin fotoğraf ve ses kayıtları 7 gün sonra silinir.</p>}
    {tasks.map(task => <IndividualTask key={task.id} task={task} onSubmit={submit} />)}
  </section>
}

function IndividualTask({ task, onSubmit }: { task: Task; onSubmit: (id: string, media: string) => Promise<void> }) {
  const submitted = !!task.submitted_at
  const [recording, setRecording] = useState(false)
  const [media, setMedia] = useState('')
  const [busy, setBusy] = useState(false)
  const [closed, setClosed] = useState(false)
  const [error, setError] = useState('')
  const [decoding, setDecoding] = useState(false)
  async function choosePhoto(file?: File) {
    if (!file) return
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

  const deadline = new Date(task.closes_at).toLocaleString('tr-TR', {
    day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
  })
  return <article className="individual-task">
    <h3>{task.title}</h3>
    <p className="individual-instruction">{task.instruction}</p>
    {submitted ? <strong role="status">Ödevin öğretmenine ulaştı.</strong>
      : closed ? <strong role="status">Bu ödevin süresi bitti.</strong> : <>
      <small>Son teslim {deadline}</small>
      {task.kind === 'photo' ? <div className="task-photo-actions">
        {['Fotoğraf çek', 'Galeriden seç'].map((label, i) =>
          <label key={label} className="btn ghost task-upload">{label}
            <input type="file" accept="image/*" capture={i === 0 ? 'environment' : undefined}
              disabled={busy || decoding}
              onChange={e => { void choosePhoto(e.target.files?.[0]); e.target.value = '' }} />
          </label>)}
      </div> : <TaskRecorder audio={media || undefined} disabled={busy}
        onAudio={value => setMedia(value ?? '')} onRecording={setRecording} />}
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
    </>}
  </article>
}
