import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Avatar } from '../avatar/Avatar'
import { InitialsBadge } from '../ui/InitialsBadge'
import { api } from '../data/api'
import { resetDemo } from '../data/mock'
import { errText, type Gender, type TAssignment, type TClass, type TStudent, type TSubmission } from '../data/types'
import { parseQuestions, questionsToText } from './questionText'
import { Icon, Logo } from '../ui/Icon'
import { IndividualTasks } from './IndividualTasks'
import { TeacherActivity } from './Activity'
import { customReward } from '../student/reward'
import { TeacherStudentPreview, type PreviewData } from './StudentPreview'
import { MotionPreview } from '../motion/IntegrationPreview'
import { choiceCount, createMotionPreviewDrafts, isChoiceCorrect, isMotionWorkbook, isOpenQuestion, isWorkbookRecord, motionPreviewLink } from '../motion/IntegrationWeek'
import { OpenAnswers, WorkbookImport } from './WorkbookImport'
import './teacher.css'

type Tab = 'odev' | 'bireysel' | 'hareket' | 'sonuc' | 'ogrenci' | 'sinif'

function subscribeToHash(notify: () => void) {
  window.addEventListener('hashchange', notify)
  return () => window.removeEventListener('hashchange', notify)
}
const currentHash = () => window.location.hash

export function TeacherApp() {
  const [teacher, setTeacher] = useState<string | null>()
  useEffect(() => api.onTeacherSessionChange(setTeacher), [])
  if (teacher === undefined) return <div className="center"><span className="loading">Yükleniyor…</span></div>
  if (teacher === null) return <TeacherLogin />
  return <SignedInTeacher key={teacher} onOut={async () => {
    await api.teacherLogout()
    setTeacher(current => current === teacher ? null : current)
  }} />
}

function SignedInTeacher({ onOut }: { onOut: () => Promise<void> }) {
  const hash = useSyncExternalStore(subscribeToHash, currentHash)
  const [drafts] = useState(createMotionPreviewDrafts)
  const grade = hash === motionPreviewLink(3) ? 3 : hash === motionPreviewLink(4) ? 4 : null
  return grade ? <MotionPreview key={grade} grade={grade} drafts={drafts} /> : <Panel onOut={onOut} />
}

function TeacherLogin() {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  return (
    <div className="page narrow t">
      <div className="title-screen"><Logo /></div>
      <section className="panel login-card">
      <span className="ribbon"><Icon name="pencil" size={22} />Öğretmen</span>
      <h1>Öğretmen girişi</h1>
      {api.mode === 'demo' && <p className="hint">Demo modu: veriler yalnız bu tarayıcıda. Şifresiz girebilirsin.</p>}
      <form onSubmit={async (e) => { e.preventDefault(); try { await api.teacherLogin(email, pw) } catch (x) { setErr(errText(x)) } }}>
        {api.mode === 'canli' && (
          <>
            <label>E-posta<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
            <label>Şifre<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
          </>
        )}
        <div className="row"><button className="btn purple">Giriş</button></div>
        {err && <p className="err">{err}</p>}
      </form>
      <p><a href="#/" className="btn ghost small">Öğrenci sayfası</a></p>
      </section>
    </div>
  )
}

function Panel({ onOut }: { onOut: () => Promise<void> }) {
  const [tab, setTab] = useState<Tab>('odev')
  const [activityStudent, setActivityStudent] = useState('')
  const [exit, setExit] = useState<'idle' | 'waiting' | 'error'>('idle')
  const [preview, setPreview] = useState<PreviewData | null>(null)
  const [openingPreview, setOpeningPreview] = useState<string | null>(null)
  const [previewError, setPreviewError] = useState('')
  const selectedPreview = useRef<symbol | null>(null)
  const [triedStudent, setTriedStudent] = useState('')
  useEffect(() => () => { selectedPreview.current = null }, [])

  function cancelPreviewLoad() {
    selectedPreview.current = null
    setOpeningPreview(null)
    setPreviewError('')
  }

  function changeTab(next: Tab, student = '') {
    if (next !== tab) {
      cancelPreviewLoad()
      setTriedStudent('')
    }
    setActivityStudent(student)
    setTab(next)
  }

  async function openPreview(student: TStudent) {
    if (selectedPreview.current) return
    const { id, display_name: name } = student
    const request = Symbol()
    selectedPreview.current = request
    setOpeningPreview(name)
    setPreviewError('')
    try {
      const [snapshot, catalog] = await Promise.all([api.tPreview(id), api.shop()])
      if (selectedPreview.current !== request) return
      if (snapshot.home.me.id !== id) throw new Error('Öğrenci denemesi eşleşmedi.')
      setTriedStudent(id)
      setPreview({ snapshot, catalog })
    } catch {
      if (selectedPreview.current === request) setPreviewError(`${name} için deneme açılamadı. Yeniden dene.`)
    } finally {
      if (selectedPreview.current === request) {
        selectedPreview.current = null
        setOpeningPreview(null)
      }
    }
  }

  const closePreview = useCallback(() => { setPreview(null) }, [])

  async function signOut() {
    cancelPreviewLoad()
    setExit('waiting')
    try { await onOut() }
    catch { setExit('error') }
  }
  // Oturum kapanırken ve bağlantı hatasında özel bilgiler ekranda kalmasın.
  if (exit !== 'idle') return <div className="page narrow t">
    <section className="panel">
      {exit === 'waiting' ? <p role="status">Oturum kapatılıyor…</p> : <>
        <p role="alert">Çıkış tamamlanamadı. Öğretmen oturumu açık olabilir. Bağlantını kontrol edip yeniden dene.</p>
        <button type="button" className="btn purple" onClick={signOut}>Çıkışı yeniden dene</button>
      </>}
    </section>
  </div>
  if (preview) return <TeacherStudentPreview {...preview} onExit={closePreview} />
  return (
    <div className="page wide t">
      <div className="t-head">
        <Logo small />
        <span className="t-tag">Öğretmen</span>
        {api.mode === 'demo' && <span className="badge">DEMO</span>}
        <span className="grow" />
        <span className="t-links">
          <button type="button" className="link" onClick={() => changeTab('ogrenci')}>Öğrenci olarak dene</button>
          <button className="link" onClick={signOut}>Çıkış</button>
        </span>
      </div>
      <div className="tabs">
        {([['odev', 'Ödevler', 'pencil'], ['bireysel', 'Bireysel ödevler', 'pencil'], ['hareket', 'Hareketler', 'clock'], ['sonuc', 'Sonuçlar', 'chart'], ['ogrenci', 'Öğrenciler', 'users'], ['sinif', 'Sınıf hedefi', 'chest']] as const).map(([k, l, ic]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => changeTab(k)}><Icon name={ic} size={26} />{l}</button>
        ))}
      </div>
      <div className="panel">
        {tab === 'odev' && <Assignments />}
        {tab === 'bireysel' && <IndividualTasks formatDate={shortDate} dateInput={toLocalInput} />}
        {tab === 'hareket' && <TeacherActivity key={activityStudent} initialStudentId={activityStudent} />}
        {tab === 'sonuc' && <Results />}
        {tab === 'ogrenci' && <Students onActivity={id => changeTab('hareket', id)} onPreview={openPreview}
          opening={openingPreview} onCancelPreview={cancelPreviewLoad} previewError={previewError} triedStudent={triedStudent} />}
        {tab === 'sinif' && <ClassGoal />}
      </div>
    </div>
  )
}

// ---------- Ödevler ----------
function toLocalInput(iso: string) {
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
function nextFriday15() {
  const d = new Date()
  d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7))
  d.setHours(15, 0, 0, 0)
  return d
}
function status(a: TAssignment) {
  const n = Date.now()
  if (n < Date.parse(a.opens_at)) return <span className="status wait">Bekliyor</span>
  if (n >= Date.parse(a.closes_at)) return <span className="status">Kapandı</span>
  return <span className="status open">Açık</span>
}

function shortDate(iso: string) {
  return new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function Assignments() {
  const [list, setList] = useState<TAssignment[]>([])
  const [edit, setEdit] = useState<(Partial<TAssignment> & { text: string }) | null>(null)
  const load = useCallback(() => { api.tAssignments().then(setList) }, [])
  useEffect(load, [load])

  function newOne(grade: 3 | 4) {
    const o = nextFriday15()
    const c = new Date(o); c.setDate(c.getDate() + 3); c.setHours(9, 0, 0, 0)
    const sat = new Date(o); sat.setDate(sat.getDate() + 1)
    const sun = new Date(o); sun.setDate(sun.getDate() + 2)
    const m = (d: Date) => d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
    const title = `${sat.getDate()}-${m(sun)} Tekrar Ödevi`
    setEdit({ grade, title, opens_at: o.toISOString(), closes_at: c.toISOString(), text: '' })
  }

  const editRecord = (a: TAssignment) => setEdit({ ...a, text: isWorkbookRecord(a.questions) ? '' : questionsToText(a.questions) })
  const previewLabel = (grade: 3 | 4) => `${grade}. sınıf ${list.some(a => isMotionWorkbook(a, grade)) ? 'defter' : 'sesli ödev'} denemesi`

  if (edit) return <AssignmentForm init={edit} onDone={() => { setEdit(null); load() }} />
  return (
    <section>
      <div className="row motion-preview-actions" aria-label="18–21 Aralık ödev denemeleri">
        <a className="btn ghost" href={motionPreviewLink(3)}>{previewLabel(3)}</a>
        <a className="btn ghost" href={motionPreviewLink(4)}>{previewLabel(4)}</a>
      </div>
      <WorkbookImport list={list} onSaved={load} />
      <div className="row">
        <button className="btn blue" onClick={() => newOne(3)}>+ 3. sınıf ödevi</button>
        <button className="btn red" onClick={() => newOne(4)}>+ 4. sınıf ödevi</button>
      </div>
      {list.length === 0 ? <p className="muted">Henüz ödev yok. Yukarıdan ekle.</p> : <>
        <div className="teacher-assignment-cards" aria-label="Ödevler">
          {list.map((a) => <article className="teacher-assignment-card" key={a.id}>
            <div className="teacher-assignment-main">
              <span className={'grade-pill g' + a.grade}>{a.grade}</span>
              <div><b>{a.title}</b><span>{a.grade}. sınıf · Kapanış {shortDate(a.closes_at)}</span></div>
            </div>
            <div className="teacher-assignment-meta">{status(a)}<span>{a.questions.length} soru</span></div>
            <div className="teacher-assignment-actions">
              <button className="link" onClick={() => editRecord(a)}>Düzenle</button>
              <button className="link danger" onClick={async () => { if (confirm('Bu ödev ve sonuçları silinsin mi?')) { await api.tDeleteAssignment(a.id); load() } }}>Sil</button>
            </div>
          </article>)}
        </div>
        <div className="tbl-wrap teacher-assignment-table"><table className="tbl">
        <thead><tr><th>Sınıf</th><th>Başlık</th><th>Açılış</th><th>Kapanış</th><th>Soru</th><th>Durum</th><th /></tr></thead>
        <tbody>
          {list.map((a) => (
            <tr key={a.id}>
              <td><span className={'grade-pill g' + a.grade}>{a.grade}</span></td><td><b>{a.title}</b></td>
              <td>{new Date(a.opens_at).toLocaleString('tr-TR')}</td>
              <td>{new Date(a.closes_at).toLocaleString('tr-TR')}</td>
              <td>{a.questions.length}</td><td>{status(a)}</td>
              <td className="nowrap">
                <button className="link" onClick={() => editRecord(a)}>Düzenle</button>
                <button className="link danger" onClick={async () => { if (confirm('Bu ödev ve sonuçları silinsin mi?')) { await api.tDeleteAssignment(a.id); load() } }}>Sil</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
      </>}
    </section>
  )
}

function AssignmentForm({ init, onDone }: { init: Partial<TAssignment> & { text: string }; onDone: () => void }) {
  const [f, setF] = useState(init)
  const [err, setErr] = useState('')
  // Teslim gelmiş ödevin soruları kilitli: şık sırası değişirse eski cevaplar ve sınıf istatistiği yanlış okunur.
  const [sent, setSent] = useState(0)
  useEffect(() => {
    if (init.id) api.tSubmissions(init.id).then((l) => setSent(l.filter((x) => x.source === 'online').length)).catch(() => {})
  }, [init.id])
  // Yüklenmiş defterin soruları metne çevrilip geri ayrıştırılmaz.
  const workbook = isWorkbookRecord(init.questions ?? [])
  const locked = workbook || (!!f.id && sent > 0)
  const parsed = workbook ? { questions: [], errors: [] } : parseQuestions(f.text)
  async function save() {
    if (!locked && (parsed.errors.length || !parsed.questions.length)) { setErr('Soruları düzelt.'); return }
    try {
      await api.tSaveAssignment({
        id: f.id, grade: f.grade as 3 | 4, title: f.title!, opens_at: f.opens_at!, closes_at: f.closes_at!,
        questions: locked ? init.questions! : parsed.questions,
      })
      onDone()
    } catch (e) { setErr(errText(e)) }
  }
  return (
    <section className="form">
      <h2>{f.id ? 'Ödevi düzenle' : 'Yeni ödev'} · {f.grade}. sınıf</h2>
      {workbook && <div className="panel lock-note"><p><b>Bu ödev yüklenmiş bir defter, sorular kilitli.</b> Başlığı ve tarihleri değiştirebilirsin.</p></div>}
      {locked && !workbook && (
        <div className="panel lock-note">
          <p><b>{sent} öğrenci bu ödevi gönderdi, sorular kilitli.</b> Başlığı ve tarihleri değiştirebilirsin. Soruları değiştirirsen eski cevaplar yanlış sayılır.</p>
          <button className="btn blue" onClick={() => setF({ ...f, id: undefined, title: f.title + ' (kopya)' })}>Kopyasını yeni ödev yap</button>
        </div>
      )}
      <label>Başlık<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      <div className="row">
        <label>Açılış<input type="datetime-local" value={toLocalInput(f.opens_at!)} onChange={(e) => setF({ ...f, opens_at: new Date(e.target.value).toISOString() })} /></label>
        <label>Kapanış<input type="datetime-local" value={toLocalInput(f.closes_at!)} onChange={(e) => setF({ ...f, closes_at: new Date(e.target.value).toISOString() })} /></label>
      </div>
      <p className="teacher-date-preview">Kapanış tarihi · {new Date(f.closes_at!).toLocaleString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>
      {workbook ? <p className="hint">{init.questions!.length} soruluk defter değişmeden korunur.</p> : <div className="two">
        <label>Sorular
          <textarea rows={18} value={f.text} readOnly={locked} onChange={(e) => setF({ ...f, text: e.target.value })}
            placeholder={'345 + 128 kaçtır?\n- 463\n* 473\n- 483\n! Birlerden 5+8=13, 3 yaz 1 elde.\n\nMıknatıs tahtayı çeker.\n- Doğru\n* Yanlış'} />
          <span className="hint">Sorular arasında boş satır. Doğru şıkkın başına *, diğerlerine -, açıklamaya ! koy.</span>
        </label>
        <div className="preview-box">
          <p><b>Önizleme:</b> {parsed.questions.length} soru</p>
          {parsed.errors.map((e) => <p key={e} className="err">{e}</p>)}
          <ol className="preview">
            {parsed.questions.map((q) => (
              <li key={q.id}>{q.text}<ul>{q.options.map((o, k) => <li key={k} className={k === q.answer ? 'right' : ''}>{o}</li>)}</ul></li>
            ))}
          </ol>
        </div>
      </div>}
      {err && <p className="err">{err}</p>}
      <div className="row">
        <button className="btn purple" onClick={save}>Kaydet</button>
        <button className="btn ghost" onClick={onDone}>Vazgeç</button>
      </div>
    </section>
  )
}

// ---------- Sonuçlar ----------
function Results() {
  const [list, setList] = useState<TAssignment[]>([])
  const [sel, setSel] = useState('')
  const [students, setStudents] = useState<TStudent[]>([])
  const [subs, setSubs] = useState<TSubmission[]>([])
  const [paper, setPaper] = useState<Record<string, string>>({})
  const [err, setErr] = useState('')
  useEffect(() => {
    api.tAssignments().then((l) => { setList(l); if (l[0]) setSel(l[0].id) })
    api.tStudents().then(setStudents)
  }, [])
  const loadSubs = useCallback(() => { if (sel) api.tSubmissions(sel).then(setSubs) }, [sel])
  useEffect(loadSubs, [loadSubs])
  const a = list.find((x) => x.id === sel)
  if (!list.length) return <p className="muted">Henüz ödev yok.</p>
  const rows = students.filter((s) => s.grade === a?.grade)
  const hasOpen = !!a?.questions.some(isOpenQuestion)
  const choices = a ? choiceCount(a.questions) : 0
  const totalOf = (sub: TSubmission) => hasOpen ? choices : sub.total
  const done = rows.filter((s) => subs.some((x) => x.student_id === s.id)).length

  // soru bazında doğru oranı (yalnız online)
  const online = subs.filter((s) => s.source === 'online')
  return (
    <section>
      <label>Ödev
        <select value={sel} onChange={(e) => setSel(e.target.value)}>
          {list.map((x) => <option key={x.id} value={x.id}>{x.grade}. sınıf · {x.title}</option>)}
        </select>
      </label>
      {a && (
        <>
          <div className="t-stat">
            <div><b>{done} / {rows.length}</b><span>öğrenci yaptı</span></div>
            {online.length > 0 && <div><b>%{Math.round((online.reduce((x, y) => x + y.correct, 0) / Math.max(1, online.reduce((x, y) => x + totalOf(y), 0))) * 100)}</b><span>{hasOpen ? 'seçenekli sorularda ortalama doğru' : 'ortalama doğru (online)'}</span></div>}
          </div>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Öğrenci</th><th>Durum</th><th>Doğru</th><th>Yıldız</th><th /></tr></thead>
            <tbody>
              {rows.map((s) => {
                const sub = subs.find((x) => x.student_id === s.id)
                return (
                  <tr key={s.id}>
                    <td><span className="t-who">{s.gender ? <Avatar animal={s.animal} seed={s.id} gender={s.gender} size={34} /> : <InitialsBadge name={s.display_name} size={34} />} {s.display_name}</span></td>
                    <td>{sub ? (sub.source === 'kagit' ? <span className="status paper">Kâğıttan</span> : <span className="status open">Online</span>) : <span className="status">Yapmadı</span>}</td>
                    <td>{sub ? `${sub.correct}/${totalOf(sub)}` : ''}</td>
                    <td>{sub ? `+${sub.stars_earned}` : ''}</td>
                    <td className="nowrap">
                      {!sub && (
                        <>
                          <input className="mini" type="number" min={0} max={choices} placeholder="doğru" value={paper[s.id] ?? ''} onChange={(e) => setPaper({ ...paper, [s.id]: e.target.value })} />
                          <button className="link" onClick={async () => {
                            setErr('')
                            const correct = Number(paper[s.id] || 0)
                            if (!Number.isInteger(correct) || correct < 0 || correct > choices) {
                              setErr(`Doğru sayısını 0 ile ${choices} arasında yaz.`)
                              return
                            }
                            try { await api.tAddPaper(a.id, s.id, correct); loadSubs() } catch (e) { setErr(errText(e)) }
                          }}>Kâğıttan ekle</button>
                        </>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
          {err && <p className="err">{err}</p>}
          {online.length > 0 && (
            <>
              <h3>Soru soru doğru oranı (online)</h3>
              <ol className="qstats">
                {a.questions.filter((q) => !isOpenQuestion(q)).map((q) => {
                  const ok = online.filter((s) => isChoiceCorrect(q, s.answers[q.id])).length
                  const pct = Math.round((ok / online.length) * 100)
                  return (
                    <li key={q.id} className={pct < 50 ? 'low' : ''}>
                      <span>{q.text}{pct < 50 && <b> · tekrar et</b>}</span>
                      <span className="meter green"><div style={{ width: Math.max(4, pct) + '%' }} /></span>
                      <b>%{pct}</b>
                    </li>
                  )
                })}
              </ol>
            </>
          )}
          <OpenAnswers assignment={a} subs={subs} students={students} />
        </>
      )}
    </section>
  )
}

// ---------- Öğrenciler ----------
function Students({ onActivity, onPreview, opening, onCancelPreview, previewError, triedStudent }: {
  onActivity: (id: string) => void; onPreview: (student: TStudent) => void; opening: string | null;
  onCancelPreview: () => void; previewError: string; triedStudent: string
}) {
  const [list, setList] = useState<TStudent[]>([])
  const [show, setShow] = useState(false)
  const [resetting, setResetting] = useState('')
  const [resetNotice, setResetNotice] = useState('')
  const [n, setN] = useState({ display_name: '', grade: 3 as 3 | 4, gender: null as Gender | null })
  const [err, setErr] = useState('')
  const load = useCallback(() => { api.tStudents().then(setList) }, [])
  useEffect(load, [load])
  const previewButton = useRef<HTMLButtonElement>(null)
  useEffect(() => { previewButton.current?.focus?.() }, [list, triedStudent])
  return (
    <section>
      <p className="hint">Öğrencinin ekranını denemek için adının yanındaki Dene’ye bas.</p>
      <p className="hint">Gerçek soyadı ve fotoğraf yazma. Ad ya da takma ad yeter.</p>
      <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Şifreleri göster</label>
      {resetNotice && <p role="status">{resetNotice}</p>}
      {opening !== null && <div className="teacher-preview-status">
        <span role="status">{opening} için deneme açılıyor…</span>
        <button type="button" className="link" onClick={onCancelPreview}>Vazgeç</button>
      </div>}
      {previewError && <p role="alert" className="err">{previewError}</p>}
      <div className="tbl-wrap teacher-students-wrap"><table className="tbl teacher-students" role="table" aria-label="Öğrenciler">
        <thead role="rowgroup"><tr role="row">
          <th scope="col" role="columnheader">Öğrenci</th><th scope="col" role="columnheader">Sınıf</th>
          <th scope="col" role="columnheader">Cinsiyet</th><th scope="col" role="columnheader">Şifre</th>
          <th scope="col" role="columnheader">Yıldız</th><th scope="col" role="columnheader">İşlemler</th>
        </tr></thead>
        <tbody role="rowgroup">
          {list.map((s) => (
            <tr key={s.id} role="row">
              <td className="teacher-student-identity" role="cell"><div className="teacher-student-name">
                <button type="button" className="btn blue small teacher-try-student" aria-label={`Dene (${s.display_name})`}
                  ref={triedStudent === s.id ? previewButton : undefined}
                  disabled={opening !== null} onClick={() => onPreview(s)}>Dene</button>
                <span className="t-who">
                  {s.gender ? <Avatar animal={s.animal} seed={s.id} gender={s.gender} size={34} /> : <InitialsBadge name={s.display_name} size={34} />}
                  <span>{s.display_name}</span>
                </span>
              </div></td>
              <td className="teacher-student-field" role="cell">
                <span className="teacher-mobile-label" aria-hidden="true">Sınıf</span>
                <span className={'grade-pill g' + s.grade}>{s.grade}</span>
              </td>
              <td className="teacher-student-field" role="cell">
                <span className="teacher-mobile-label" aria-hidden="true">Cinsiyet</span>
                <select className="mini-select" aria-label={`${s.display_name} cinsiyeti`} value={s.gender ?? ''} onChange={async (e) => {
                  const g = (e.target.value || null) as Gender | null
                  setErr('')
                  try { await api.tSetGender(s.id, g); load() } catch (x) { setErr(errText(x)) }
                }}>
                  <option value="">Seçilmedi</option><option value="kiz">Kız</option><option value="erkek">Erkek</option>
                </select>
              </td>
              <td className="teacher-student-field" role="cell">
                <span className="teacher-mobile-label" aria-hidden="true">Şifre</span>
                <span>{s.pin === null ? <span className="muted">Yok</span> : show ? s.pin : '••••'}</span>
              </td>
              <td className="teacher-student-field" role="cell">
                <span className="teacher-mobile-label" aria-hidden="true">Yıldız</span>
                <span>{s.stars}</span>
              </td>
              <td className="teacher-student-actions" role="cell"><div className="teacher-student-action-row">
                <button className="link activity-shortcut" aria-label={`${s.display_name} hesap hareketleri`} onClick={() => onActivity(s.id)}>Hareketler</button>
                <button className="link" disabled={!!resetting} onClick={async () => {
                  if (!confirm(`${s.display_name} için şifre sıfırlansın mı? Tüm oturumları kapanır. Kayıtlı mesajı varsa yeni şifreyi sen iletirsin. Yoksa ilk girişte kendisi seçer.`)) return
                  setResetting(s.id); setResetNotice(''); setErr(''); setShow(false)
                  try {
                    await api.tResetPin(s.id)
                    const students = await api.tStudents()
                    setList(students)
                    const current = students.find((student) => student.id === s.id)
                    if (current) setResetNotice(current.pin
                      ? `${s.display_name} için yeni şifre hazır. “Şifreleri göster” ile bakıp yalnız kendisine ilet.`
                      : `${s.display_name} ilk girişte yeni şifresini seçecek.`)
                  } catch (e) { setErr(errText(e)) }
                  finally { setResetting('') }
                }}>Şifre sıfırla</button>
                <button className="link danger teacher-student-delete" onClick={async () => { if (confirm(`${s.display_name} hesabı silinsin mi? Ödevleri ve tüm yazışmaları iki taraftan da silinir. Mesaj dışındaki hareketler en fazla 30 gün görünür.`)) { await api.tDeleteStudent(s.id); load() } }}>Sil</button>
              </div></td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {err && <p className="err">{err}</p>}
      <p className="hint">Herkes aynı görünümle başlar. Cinsiyet dükkândaki önerileri belirler. Tüm ürünlere erişilebilir. Değiştirince aldığı ve taktığı eşyalar aynen kalır. Boş bırakırsan çocuk ilk girişte kendisi seçer.</p>
      <h3>Öğrenci ekle</h3>
      <div className="row">
        <input placeholder="Ad" value={n.display_name} onChange={(e) => setN({ ...n, display_name: e.target.value })} />
        <select value={n.grade} onChange={(e) => setN({ ...n, grade: Number(e.target.value) as 3 | 4 })}><option value={3}>3. sınıf</option><option value={4}>4. sınıf</option></select>
        <select title="Cinsiyet" value={n.gender ?? ''} onChange={(e) => setN({ ...n, gender: (e.target.value || null) as Gender | null })}><option value="">Cinsiyet: çocuk seçsin</option><option value="kiz">Kız</option><option value="erkek">Erkek</option></select>
        <button className="btn purple" disabled={!n.display_name.trim()} onClick={async () => { setErr(''); try { await api.tAddStudent({ ...n, display_name: n.display_name.trim() }); setN({ ...n, display_name: '', gender: null }); load() } catch (x) { setErr(errText(x)) } }}>Ekle</button>
      </div>
    </section>
  )
}

// ---------- Sınıf hedefi ----------
function ClassGoal() {
  const [c, setC] = useState<TClass | null>(null)
  const [msg, setMsg] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    api.tClass().then((next) => {
      if (active) setC({ ...next, goal_reward: customReward(next.goal_reward) })
    }).catch((e) => { if (active) setError(errText(e)) })
    return () => { active = false }
  }, [attempt])
  if (!c) return error ? <p role="alert">{error} <button className="link" onClick={() => { setError(''); setAttempt(n => n + 1) }}>Yeniden dene</button></p> : <p role="status">Sınıf sandığı yükleniyor…</p>
  const valid = Number.isInteger(c.goal_target) && c.goal_target > 0 && c.goal_target <= 2147483647
  const change = (next: TClass) => { setMsg(''); setError(''); setC(next) }
  const save = async () => {
    if (!valid || saving) return
    setSaving(true); setError(''); setMsg('')
    try {
      const goal_reward = customReward(c.goal_reward)
      await api.tSaveClass({ goal_target: c.goal_target, goal_reward })
      setC({ ...c, goal_reward })
      setMsg('Kaydedildi.')
    } catch (e) { setError(errText(e)) }
    finally { setSaving(false) }
  }
  return (
    <section className="form">
      <label>Hedef yıldız<input type="number" min="1" step="1" disabled={saving} aria-invalid={!valid} value={c.goal_target || ''} onChange={(e) => change({ ...c, goal_target: Number(e.target.value) })} /></label>
      {!valid && <p className="err" role="alert">Hedefe 1 veya daha büyük bir tam sayı yaz.</p>}
      <label>Ödül (isteğe bağlı)<input value={c.goal_reward} disabled={saving} placeholder="Sınıfça film izleyelim" onChange={(e) => change({ ...c, goal_reward: e.target.value })} /></label>
      <p className="hint">Ödülü boş bırakırsan yalnız sınıf sandığı görünür.</p>
      {error && <p role="alert" className="err">{error}</p>}
      <div className="row">
        <button className="btn purple" disabled={saving || !valid} onClick={save}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</button>
        {c.goal_reward.trim() && <button className="link" disabled={saving} onClick={() => change({ ...c, goal_reward: '' })}>Ödülü temizle</button>}
        {msg && <span className="toast" role="status">{msg}</span>}
      </div>
      {api.mode === 'demo' && (
        <p><button className="link danger" onClick={() => { if (confirm('Demo verisi sıfırlansın mı?')) { resetDemo(); location.reload() } }}>Demo verisini sıfırla</button></p>
      )}
    </section>
  )
}
