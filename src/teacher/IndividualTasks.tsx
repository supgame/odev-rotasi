import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Avatar } from '../avatar/Avatar'
import { InitialsBadge } from '../ui/InitialsBadge'
import { api } from '../data/api'
import { errText, type TeacherTask, type TStudent } from '../data/types'

const defaults = {
  audio: { label: '🎙️ Okuma · ses kaydı', title: 'Okuma ödevi', instruction: 'Metni sesli oku ve kaydını gönder.' },
  photo: { label: '📷 Harf yazma · fotoğraf', title: 'Harf yazma ödevi', instruction: 'Verilen harfi defterine yaz, fotoğrafını yükle.' },
}

export function IndividualTasks({ formatDate, dateInput, onResults }: {
  onResults: (deadline: string) => void
  formatDate: (iso: string) => string
  dateInput: (iso: string) => string
}) {
  const [students, setStudents] = useState<TStudent[] | null>(null)
  const [tasks, setTasks] = useState<TeacherTask[] | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [kind, setKind] = useState<TeacherTask['kind']>('audio')
  const [title, setTitle] = useState(defaults.audio.title)
  const [instruction, setInstruction] = useState(defaults.audio.instruction)
  const [closes, setCloses] = useState(() => dateInput(new Date(Date.now() + 7 * 86400e3).toISOString()))
  const [err, setErr] = useState('')
  const [listError, setListError] = useState('')
  const [saving, setSaving] = useState(false)
  const [media, setMedia] = useState<{ key: string; url: string; expires: number } | null>(null)
  const [notice, setNotice] = useState('')
  const [loadingMedia, setLoadingMedia] = useState('')
  const [deleting, setDeleting] = useState('')
  const loadVersion = useRef(0)

  const load = useCallback(async () => {
    const version = ++loadVersion.current
    try {
      const [students, tasks] = await Promise.all([api.tStudents(), api.tTasks()])
      if (loadVersion.current !== version) return
      setStudents(students)
      setTasks(tasks)
      setSelected(current => current.filter(id => students.some(student => student.id === id)))
      setListError('')
    } catch (e) {
      if (loadVersion.current === version) setListError(errText(e))
    }
  }, [])
  useEffect(() => {
    let active = true
    queueMicrotask(() => { if (active) void load() })
    return () => { active = false }
  }, [load])
  useEffect(() => {
    if (!media) return
    const timeout = window.setTimeout(() => setMedia(null), Math.max(0, media.expires - Date.now()))
    return () => window.clearTimeout(timeout)
  }, [media])

  function chooseKind(next: TeacherTask['kind']) {
    if (kind === next) return
    setKind(next)
    setTitle(defaults[next].title)
    setInstruction(defaults[next].instruction)
  }

  async function create(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    if (!selected.length) { setErr('Ödev vereceğin öğrencileri seç.'); return }
    if (!title.trim() || !instruction.trim()) { setErr('Başlık ve yönergeyi doldur.'); return }
    const deadline = new Date(closes)
    if (!Number.isFinite(deadline.getTime()) || deadline <= new Date()) {
      setErr('Kapanış zamanı gelecekte olmalı.')
      return
    }
    setSaving(true)
    setErr('')
    setNotice('')
    try {
      await api.tCreateTask({
        title: title.trim(), instruction: instruction.trim(), kind,
        closes_at: deadline.toISOString(), student_ids: selected,
      })
      setNotice(`Ödev ${selected.length} öğrenciye verildi.`)
      setSelected([])
      await load()
    } catch (e) {
      setErr(errText(e))
    } finally {
      setSaving(false)
    }
  }

  async function showMedia(taskId: string, studentId: string, expires: number) {
    const key = `${taskId}:${studentId}`
    if (loadingMedia || deleting) return
    if (media?.key === key) { setMedia(null); return }
    setMedia(null)
    setLoadingMedia(key)
    setListError('')
    try {
      const url = await api.tTaskMedia(taskId, studentId)
      if (Date.now() < expires) setMedia({ key, url, expires })
      else setListError(errText(new Error('MEDYA_YOK')))
    } catch (e) {
      setListError(errText(e))
    } finally {
      setLoadingMedia('')
    }
  }

  async function remove(task: TeacherTask) {
    if (deleting || loadingMedia || !confirm(`“${task.title}” bireysel ödevi ve teslimleri silinsin mi?`)) return
    ++loadVersion.current
    setDeleting(task.id)
    setListError('')
    setNotice('')
    try {
      await api.tDeleteTask(task.id)
      setTasks(current => current?.filter(item => item.id !== task.id) ?? null)
      setMedia(null)
    } catch (e) {
      setListError(errText(e))
    } finally {
      setDeleting('')
    }
  }

  const names = new Map(students?.map(student => [student.id, student.display_name]))
  return (
    <section className="individual-tasks">
      <h2>Bireysel ödev ver</h2>
      <p className="hint">Ödevi yalnızca seçtiğin öğrenciler görür. Her öğrenci bir fotoğraf veya en fazla 60 saniyelik bir ses kaydı gönderebilir. Dosyalar teslimden 7 gün sonra silinir.</p>
      <form className="form individual-task-form" onSubmit={e => void create(e)}>
        <div className="individual-shortcuts">
          {(['audio', 'photo'] as const).map(option => (
            <button type="button" key={option} className={`btn ${kind === option ? 'purple' : 'ghost'}`}
              disabled={saving} aria-pressed={kind === option} onClick={() => chooseKind(option)}>
              {defaults[option].label}
            </button>
          ))}
        </div>
        <label>Ödev başlığı<input required maxLength={120} disabled={saving} value={title} onChange={e => setTitle(e.target.value)} /></label>
        <label>Çocuğa verilecek yönerge<textarea required rows={3} maxLength={4000} disabled={saving} value={instruction} aria-describedby="task-reading-hint" onChange={e => setInstruction(e.target.value)} /></label>
        <p className="hint" id="task-reading-hint">Okuma metninden önce bir satır boş bırak.</p>
        <label>Teslim zamanı<input required type="datetime-local" disabled={saving} value={closes} onChange={e => setCloses(e.target.value)} /></label>
        <fieldset className="individual-student-select" disabled={saving}>
          <legend>Öğrencileri seç</legend>
          {!students ? <span className="muted">{listError ? 'Öğrenci listesi yüklenemedi.' : 'Öğrenciler yükleniyor…'}</span>
            : !students.length ? <span className="muted">Önce Öğrenciler bölümünden öğrenci ekle.</span> : (
              <>
                <div className="individual-select-actions">
                  <button type="button" className="link" onClick={() => setSelected(students.map(student => student.id))}>Tümünü seç</button>
                  <button type="button" className="link" onClick={() => setSelected([])}>Temizle</button>
                  <span>{selected.length} seçildi</span>
                </div>
                <div className="individual-student-grid">
                  {students.map(student => (
                    <label className="individual-student" key={student.id}>
                      <input type="checkbox" checked={selected.includes(student.id)} onChange={e => {
                        const checked = e.target.checked
                        setSelected(current => checked ? [...current, student.id] : current.filter(id => id !== student.id))
                      }} />
                      {student.gender ? <Avatar animal={student.animal} seed={student.id} gender={student.gender} size={34} /> : <InitialsBadge name={student.display_name} size={34} />}
                      <span>{student.display_name}<small>{student.grade}. sınıf</small></span>
                    </label>
                  ))}
                </div>
              </>
            )}
        </fieldset>
        {err && <p role="alert" className="err">{err}</p>}
        <button className="btn purple" disabled={saving || !!deleting || !selected.length}>
          {saving ? 'Gönderiliyor…' : selected.length ? `Ödevi ${selected.length} öğrenciye ver` : 'Öğrenci seç'}
        </button>
      </form>
      {notice && <p role="status">{notice}</p>}
      <div className="individual-task-heading">
        <h2>Verdiğim ödevler</h2>
        <button className="link" disabled={saving || !!deleting || !!loadingMedia} onClick={() => { setMedia(null); void load() }}>Yenile</button>
      </div>
      {listError && <p role="alert" className="err">{listError}</p>}
      {!tasks ? !listError && <p className="muted">Ödevler yükleniyor…</p>
        : !tasks.length ? <p className="muted">Henüz bireysel ödev yok.</p> : (
          <div className="individual-task-list">
            {tasks.map(task => (
              <article className="individual-task-card" key={task.id}>
                <div className="individual-task-heading">
                  <div>
                    <h3>{task.title}</h3>
                    <p>{task.kind === 'audio' ? '🎙️ Ses kaydı' : '📷 Fotoğraf'} · Son teslim {formatDate(task.closes_at)}</p>
                    <button type="button" className="link" disabled={saving || !!deleting} onClick={() => onResults(task.closes_at)}>
                      Sonuçlarda incele
                    </button>
                    <p>{task.instruction}</p>
                  </div>
                  <button className="link danger" disabled={saving || !!deleting || !!loadingMedia} onClick={() => void remove(task)}>
                    {deleting === task.id ? 'Siliniyor…' : 'Sil'}
                  </button>
                </div>
                <div className="individual-recipient-list">
                  {task.recipients.map(recipient => {
                    const key = `${task.id}:${recipient.student_id}`
                    const name = names.get(recipient.student_id) ?? 'Öğrenci'
                    const expires = Date.parse(recipient.expires_at ?? '')
                    return (
                      <div className="individual-recipient" key={recipient.student_id}>
                        <b>{name}</b>
                        {recipient.submitted_at ? (
                          <>
                            <span className="status open">Gönderdi · {formatDate(recipient.submitted_at)}</span>
                            {expires > Date.now() ? (
                              <button className="link" disabled={!!loadingMedia || !!deleting}
                                onClick={() => void showMedia(task.id, recipient.student_id, expires)}>
                                {loadingMedia === key ? 'Açılıyor…' : media?.key === key ? 'Teslimi kapat' : 'Teslimi incele'}
                              </button>
                            ) : <span className="muted">Teslim saklama süresi doldu</span>}
                          </>
                        ) : <span className="status">{Date.parse(task.closes_at) > Date.now() ? 'Bekliyor' : 'Gönderilmedi'}</span>}
                        {media?.key === key && (
                          <div className="individual-media">
                            {task.kind === 'audio'
                              ? <audio controls src={media.url} aria-label={`${name} ses kaydı`} />
                              : <TaskPhoto url={media.url} name={name} />}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </article>
            ))}
          </div>
        )}
    </section>
  )
}

function TaskPhoto({ url, name }: { url: string; name: string }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <>
      <button type="button" className="link" onClick={() => setExpanded(value => !value)}>
        {expanded ? 'Fotoğrafı küçült' : 'Fotoğrafı büyüt'}
      </button>
      <img src={url} alt={`${name} ödev fotoğrafı`} className={expanded ? 'expanded' : undefined} />
    </>
  )
}
