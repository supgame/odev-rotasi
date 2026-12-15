import { useEffect, useState } from 'react'
import { api } from '../data/api'
import {
  ACTIVITY_CATEGORY_LABELS, ACTIVITY_PAGE_SIZE, describeActivity, type ActivityEvent,
  type ActivityFilter, type ActivityStudent,
} from '../data/activity'
import { QUICK_NOTES, isQuickNote } from '../data/messages'
import { Icon } from '../ui/Icon'
import './Activity.css'

type Filters = { studentId: string; peerId: string; category: string; from: string; until: string }

const emptyFilters: Filters = { studentId: '', peerId: '', category: '', from: '', until: '' }
const timeZone = 'Europe/Istanbul'
const dayFormat = new Intl.DateTimeFormat('tr-TR', { timeZone, dateStyle: 'full' })
const timeFormat = new Intl.DateTimeFormat('tr-TR', { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit' })
const fullFormat = new Intl.DateTimeFormat('tr-TR', { timeZone, dateStyle: 'medium', timeStyle: 'medium' })
const categoryIcons = { login: 'lock', messages: 'users', homework: 'pencil', shop: 'bag', other: 'sparkle' } as const

function dayBoundary(input: string, addDay = false) {
  if (!input) return undefined
  // Geçmiş yalnız son 30 günü kapsar. Türkiye'de yerel gün UTC+03:00'te başlar.
  const date = new Date(input + 'T00:00:00+03:00')
  if (addDay) date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString()
}

export function TeacherActivity({ initialStudentId = '' }: { initialStudentId?: string }) {
  const [students, setStudents] = useState<ActivityStudent[]>([])
  const [rosterError, setRosterError] = useState(false)
  const [filters, setFilters] = useState({ ...emptyFilters, studentId: initialStudentId })
  const [version, setVersion] = useState(0)
  const { studentId, peerId, category, from, until } = filters
  const dateError = Boolean(from && until && until < from)

  useEffect(() => {
    let current = true
    api.tActivityStudents().then(result => {
      if (current) { setStudents(result); setRosterError(false) }
    }).catch(() => { if (current) setRosterError(true) })
    return () => { current = false }
  }, [version])

  function change(field: keyof Filters, value: string) {
    setFilters(previous => {
      const next = { ...previous, [field]: value }
      if (field === 'category' && value && !['correspondence', 'messages'].includes(value)) next.peerId = ''
      return next
    })
  }

  function options(exclude: string, selected: string) {
    return <>
      {selected && !students.some(student => student.id === selected) && <option value={selected}>Seçili hesap</option>}
      {students.filter(student => student.id !== exclude).map(student =>
        <option key={student.id} value={student.id}>{student.display_name} · {student.grade}. sınıf</option>)}
    </>
  }

  return (
    <section className="account-activity">
      <header className="activity-head">
        <div>
          <h2>Hesap hareketleri</h2>
          <p>Son 30 gün · Türkiye saati · En yeni hareketler üstte</p>
        </div>
        <button className="btn ghost small" type="button" onClick={() => setVersion(n => n + 1)}>Yenile</button>
      </header>
      <fieldset className="activity-filters">
        <legend>Filtreler</legend>
        <label>Öğrenci
          <select value={studentId} onChange={e => change('studentId', e.target.value)}>
            <option value="">Tüm öğrenciler</option>{options(peerId, studentId)}
          </select>
        </label>
        <label>Diğer taraf
          <select value={peerId} disabled={!!category && !['correspondence', 'messages'].includes(category)} onChange={e => change('peerId', e.target.value)}>
            <option value="">Tüm sınıf</option>{options(studentId, peerId)}
          </select>
        </label>
        <label>Hareket türü
          <select value={category} onChange={e => change('category', e.target.value)}>
            <option value="">Tüm hareketler</option>
            <option value="correspondence">Yalnız yazışmalar</option>
            <option value="failures">Hatalı ve kilitli girişler</option>
            {Object.entries(ACTIVITY_CATEGORY_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label>Başlangıç
          <input type="date" value={from} max={until || undefined} onChange={e => change('from', e.target.value)} />
        </label>
        <label>Bitiş
          <input type="date" value={until} min={from || undefined} onChange={e => change('until', e.target.value)} />
        </label>
        {Object.values(filters).some(Boolean) && <button className="link activity-clear" type="button" onClick={() => setFilters(emptyFilters)}>Filtreleri temizle</button>}
      </fieldset>
      {rosterError && <p className="err" role="alert">Öğrenci listesi yüklenemedi. Yenile düğmesiyle tekrar deneyebilirsin.</p>}
      {dateError ? <p className="err" role="alert">Bitiş tarihi başlangıçtan önce olamaz.</p> : (
        <ActivityFeed key={JSON.stringify([filters, version])} filter={{
          studentId: studentId || undefined, peerId: peerId || undefined, category: category || undefined,
          from: dayBoundary(from), until: dayBoundary(until, true),
        }} />
      )}
    </section>
  )
}

function ActivityFeed({ filter }: { filter: ActivityFilter }) {
  const [query, setQuery] = useState<{ before?: string; retry: number }>({ retry: 0 })
  const [events, setEvents] = useState<ActivityEvent[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [more, setMore] = useState(false)
  const { studentId, peerId, category, from, until } = filter

  useEffect(() => {
    let current = true
    api.tActivity({ studentId, peerId, category, from, until, before: query.before }).then(page => {
      if (!current) return
      setEvents(existing => [...existing, ...page])
      setMore(page.length === ACTIVITY_PAGE_SIZE)
      setState('ready')
    }).catch(() => { if (current) setState('error') })
    return () => { current = false }
  }, [studentId, peerId, category, from, until, query])

  const days: { name: string; events: ActivityEvent[] }[] = []
  for (const event of events) {
    const day = dayFormat.format(new Date(event.at))
    const last = days.at(-1)
    if (last?.name === day) last.events.push(event)
    else days.push({ name: day, events: [event] })
  }

  return (
    <div className="activity-feed" aria-busy={state === 'loading'}>
      {days.map(day => (
        <section key={day.name} className="activity-day">
          <h3>{day.name}</h3>
          <ol>{day.events.map(event => <ActivityRow key={event.id} event={event} />)}</ol>
        </section>
      ))}
      {state === 'loading' && <p role="status" className="activity-feedback">Hareketler yükleniyor…</p>}
      {state === 'ready' && events.length === 0 && <p role="status" className="activity-feedback">Bu aralıkta hareket kaydı yok.</p>}
      {state === 'error' && <div className="activity-feedback" role="alert">
        <p>Hareketler yüklenemedi.</p>
        <button className="btn ghost small" type="button" onClick={() => {
          setState('loading')
          setQuery(previous => ({ ...previous, retry: previous.retry + 1 }))
        }}>Tekrar dene</button>
      </div>}
      {state === 'ready' && more && <button className="btn ghost small activity-more" type="button" onClick={() => {
        setState('loading')
        const last = events.at(-1)
        setQuery({ before: last?.cursor ?? last?.id, retry: 0 })
      }}>Daha eski hareketleri göster</button>}
    </div>
  )
}

function ActivityRow({ event }: { event: ActivityEvent }) {
  const { category, label } = describeActivity(event.kind)
  const read = event.kind === 'message_read'
  const warning = event.kind === 'login_failed' || event.kind === 'login_locked'
  const note = isQuickNote(event.note) ? QUICK_NOTES[event.note] : event.note
  const body = event.text ?? note
  const message = event.kind === 'message_sent' || read
  const historical = event.kind === 'message_sent' && (event.detail === 'pending' || event.detail === 'rejected')
  const action = historical ? 'Mesaj yazdı' : label
  const detail = event.detail === 'KILITLI' ? 'Deneme sınırına ulaştı' : event.detail

  return (
    <li className="activity-row" data-category={category} data-warning={warning || undefined}>
      <time className="activity-time" dateTime={event.at}>{timeFormat.format(new Date(event.at))}</time>
      <span className="activity-icon"><Icon name={categoryIcons[category]} size={18} /></span>
      <div className="activity-row-content">
        <div className="activity-names">
          <strong>{event.student_name || 'Öğrenci'}{warning ? ' hesabı' : ''}</strong>
          {event.peer_id && <>
            <span aria-hidden="true">{read ? '←' : '→'}</span><span className="activity-sr">{read ? 'gönderen' : 'diğer taraf'}</span>
            <strong>{event.peer_name || 'Öğrenci'}</strong>
          </>}
        </div>
        <div className="activity-description">
          <span className="activity-action">{action}</span>
          <small className="activity-origin">{event.source === 'app' ? 'Öğrenci uygulaması' : 'Sistem kaydı'}</small>
        </div>
        {!message && detail && detail !== 'PIN_HATALI' && <p className="activity-detail">{detail}</p>}
        {message && <div className="activity-message">
          {body ? (read ? <details><summary>Okunan mesajı göster</summary><blockquote>{body}</blockquote></details> : <blockquote>{body}</blockquote>)
            : <small>Mesajın içeriği artık görünmüyor.</small>}
          {body && !read && <small>
            {historical ? event.detail === 'rejected' ? 'Geçmiş kayıt · İletilmedi' : 'Geçmiş kayıt · Beklemede'
              : event.read_at ? <>Okundu · <time dateTime={event.read_at}>{fullFormat.format(new Date(event.read_at))}</time></> : 'Henüz okunmadı'}
          </small>}
        </div>}
      </div>
    </li>
  )
}
