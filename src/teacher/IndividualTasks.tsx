import { useState, type FormEvent } from 'react'
import { Avatar } from '../avatar/Avatar'
import { InitialsBadge } from '../ui/InitialsBadge'
import type { api } from '../data/api'
import type { TeacherTask, TStudent } from '../data/types'
import { MAX_TASK_RECORDINGS } from '../student/taskSequence'
import { recordingCount } from '../data/taskMedia'

const defaults = {
  audio: { label: '🎙️ Okuma · ses kaydı', title: 'Okuma ödevi', instruction: 'Metni sesli oku ve kaydını gönder.' },
  photo: { label: '📷 Harf yazma · fotoğraf', title: 'Harf yazma ödevi', instruction: 'Verilen harfi defterine yaz, fotoğrafını yükle.' },
}

export function IndividualTaskForm({ students, due, dateInput, saving, onCreate }: {
  students: TStudent[]
  due?: number
  dateInput: (iso: string) => string
  saving: boolean
  onCreate: (input: Parameters<typeof api.tCreateTask>[0]) => Promise<void>
}) {
  const [checkedIds, setSelected] = useState<string[]>([])
  const selected = checkedIds.filter(id => students.some(student => student.id === id))
  const [kind, setKind] = useState<TeacherTask['kind']>('audio')
  const [title, setTitle] = useState(defaults.audio.title)
  const [instruction, setInstruction] = useState(defaults.audio.instruction)
  const [originalDue] = useState(() => due && due > Date.now() ? due : undefined)
  const [closes, setCloses] = useState(() => dateInput(new Date(originalDue ?? Date.now() + 7 * 86400e3).toISOString()))
  const [err, setErr] = useState('')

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
    if (kind === 'audio' && recordingCount({ kind, instruction }) > MAX_TASK_RECORDINGS) {
      setErr(`Bir ödevde en fazla ${MAX_TASK_RECORDINGS} sesli adım olabilir. Yönergeyi birkaç göreve böl.`)
      return
    }
    // The input shows minutes. Keep the exact group timestamp when it hasn't been edited.
    const deadline = originalDue && dateInput(new Date(originalDue).toISOString()) === closes
      ? new Date(originalDue) : new Date(closes)
    if (!Number.isFinite(deadline.getTime()) || deadline <= new Date()) {
      setErr('Kapanış zamanı gelecekte olmalı.')
      return
    }
    setErr('')
    await onCreate({
      title: title.trim(), instruction: instruction.trim(), kind,
      closes_at: deadline.toISOString(), student_ids: selected,
    })
  }

  return (
    <section className="individual-tasks">
      <p className="hint">Yalnızca seçtiğin öğrenciler görür. Her sesli adımda en fazla 60 saniyelik ayrı bir kayıt alınır. Çocuk bütün adımları tamamlayıp tek seferde gönderir. Dosyalar teslimden 7 gün sonra silinir.</p>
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
        <p className="hint" id="task-reading-hint">Okuma metninden önce bir satır boş bırak. {kind === 'audio' && `Okuma, soru ve şekil grupları için ayrı ses kaydı alınır (en fazla ${MAX_TASK_RECORDINGS} adım).`}</p>
        <label>Teslim zamanı<input required type="datetime-local" disabled={saving} value={closes} onChange={e => setCloses(e.target.value)} /></label>
        <p className="hint">Teslim tarihi ve saati aynı olan görevler sonuçlarda birlikte görünür.</p>
        <fieldset className="individual-student-select" disabled={saving}>
          <legend>Öğrencileri seç</legend>
          {!students.length ? <span className="muted">Önce Öğrenciler bölümünden öğrenci ekle.</span> : (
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
        <button className="btn purple" disabled={saving || !selected.length}>
          {saving ? 'Gönderiliyor…' : selected.length ? `Ödevi ${selected.length} öğrenciye ver` : 'Öğrenci seç'}
        </button>
      </form>
    </section>
  )
}

export function ManageTasks({ tasks, students, disabled, onDelete }: {
  tasks: TeacherTask[]
  students: TStudent[]
  disabled: boolean
  onDelete: (id: string) => void
}) {
  const names = new Map(students.map(student => [student.id, student.display_name]))
  return (
    <ul className="individual-task-list" aria-label="Seçili ödevin görevleri">
      {[...tasks].sort((a, b) => a.title.localeCompare(b.title, 'tr-TR', { numeric: true })).map(task => {
        const recipients = task.recipients.map(r => names.get(r.student_id) ?? 'Öğrenci').join(', ')
        const remove = () => {
          if (confirm(`“${task.title}” görevi ve bu göreve ait tüm teslimler silinsin mi?\nÖğrenciler: ${recipients}`)) onDelete(task.id)
        }
        return (
          <li className="individual-task-heading" key={task.id}>
            <div>
              <b>{task.title}</b>
              <p>{task.kind === 'audio' ? 'Ses kaydı' : 'Fotoğraf'} · {recipients}</p>
              <details><summary>Yönerge</summary><p>{task.instruction}</p></details>
            </div>
            <button type="button" className="link danger" aria-label={task.title + ' görevini sil'}
              disabled={disabled} onClick={remove}>Sil</button>
          </li>
        )
      })}
    </ul>
  )
}
