import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Avatar } from '../avatar/Avatar'
import { InitialsBadge } from '../ui/InitialsBadge'
import { api } from '../data/api'
import { resetDemo } from '../data/mock'
import { errText, type Gender, type TAssignment, type TClass, type TStudent } from '../data/types'
import { WeekClock } from '../review/WeekClock'
import weekDigest from '../review/weekDigest.json'
import { reviewItems, reviewAssignment } from '../review/ReviewBank'
import { ReviewPreview } from '../review/ReviewPreview'
import type { Question } from '../data/types'
import { parseQuestions, questionsToText } from './questionText'
import { Icon, Logo } from '../ui/Icon'
import { TeacherActivity } from './Activity'
import { customReward } from '../student/reward'
import { whenOpen } from '../student/assignmentOpening'
import { assignmentSnapshot, assignmentStatus, nextAssignmentChange } from './assignmentPreview'
import { TeacherPlayer, TeacherStudentPreview, type PreviewData } from './StudentPreview'
import { MotionPreview } from '../motion/IntegrationPreview'
import { createMotionPreviewDrafts, isMotionWorkbook, isWorkbookRecord, motionPreviewLink } from '../motion/IntegrationWeek'
import { WorkbookImport } from './WorkbookImport'
import { ResultsPanel } from './ResultsPanel'
import { TeacherCurrentCups } from '../cup/CurrentCups'
import './teacher.css'

const rankingLink = '#/ogretmen/siralama'
type Tab = 'siralama' | 'odev' | 'hareket' | 'sonuc' | 'ogrenci' | 'sinif'

function tabFromHash(hash: string): Tab {
  if (hash === rankingLink || hash === '#/ogretmen/carpma') return 'siralama'
  return hash === '#/ogretmen/sonuclar' ? 'sonuc' : 'odev'
}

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
  if (hash === '#/ogretmen/oyuncu') return <TeacherPlayer />
  if (hash === '#/ogretmen/tekrar-22/3' || hash === '#/ogretmen/tekrar-22/4') {
    return <ReviewPreview key={hash} week grade={hash.endsWith('/3') ? 3 : 4} />
  }
  if (hash === '#/ogretmen/tekrar/3' || hash === '#/ogretmen/tekrar/4') {
    return <ReviewPreview key={hash} grade={hash.endsWith('/3') ? 3 : 4} />
  }
  const grade = hash === motionPreviewLink(3) ? 3 : hash === motionPreviewLink(4) ? 4 : null
  return grade ? <MotionPreview key={grade} grade={grade} drafts={drafts} /> : <Panel onOut={onOut} hash={hash} />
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
      {api.mode === 'demo' && <p className="hint">Demo modu: veriler yalnız bu tarayıcıda. Şifresiz girebilirsin. Demo öğrencilerinin şifreleri Öğrenciler sekmesinde “Şifreleri göster” ile görünür.</p>}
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

function Panel({ onOut, hash }: { onOut: () => Promise<void>; hash: string }) {
  const [selectedTab, setSelectedTab] = useState<{ tab: Tab; hash: string }>()
  const routeTab = tabFromHash(hash)
  const tab = selectedTab?.hash === hash ? selectedTab.tab : routeTab
  const [previousRoute, setPreviousRoute] = useState(routeTab)
  const [activityStudent, setActivityStudent] = useState('')
  const [exit, setExit] = useState<'idle' | 'waiting' | 'error'>('idle')
  const [preview, setPreview] = useState<PreviewData | null>(null)
  const [openingPreview, setOpeningPreview] = useState<string | null>(null)
  const [previewError, setPreviewError] = useState('')
  const selectedPreview = useRef<symbol | null>(null)
  const [triedAssignment, setTriedAssignment] = useState<{ id: string; list: TAssignment[] } | null>(null)
  const [triedStudent, setTriedStudent] = useState('')
  useEffect(() => () => { selectedPreview.current = null }, [routeTab])

  function cancelPreviewLoad() {
    selectedPreview.current = null
    setOpeningPreview(null)
    setPreviewError('')
  }
  if (previousRoute !== routeTab) {
    setPreviousRoute(routeTab)
    setPreview(null)
    setOpeningPreview(null)
    setPreviewError('')
    setTriedStudent('')
    setTriedAssignment(null)
  }

  function changeTab(next: Tab, student = '') {
    if (next !== tab) {
      cancelPreviewLoad()
      setTriedStudent('')
      setTriedAssignment(null)
    }
    setActivityStudent(student)
    const nextHash = next === 'siralama' ? rankingLink : routeTab === 'siralama' ? '#/ogretmen' : hash
    setSelectedTab({ tab: next, hash: nextHash })
    if (nextHash !== hash) window.location.hash = nextHash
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
          {api.mode === 'canli' && <a className="link" href="#/ogretmen/oyuncu">Oyuncu girişi</a>}
          <button type="button" className="link" onClick={() => changeTab('ogrenci')}>Öğrenci olarak dene</button>
          <button className="link" onClick={signOut}>Çıkış</button>
        </span>
      </div>
      <div className="tabs">
        {([['odev', 'Ödevler', 'pencil'], ['sonuc', 'Sonuçlar', 'chart'], ['siralama', 'Sıralama', 'trophy'], ['hareket', 'Hareketler', 'clock'], ['ogrenci', 'Öğrenciler', 'users'], ['sinif', 'Sınıf hedefi', 'chest']] as const).map(([k, l, ic]) => (
          <button key={k} type="button" className={tab === k ? 'on' : ''} aria-pressed={tab === k} onClick={() => changeTab(k)}><Icon name={ic} size={22} />{l}</button>
        ))}
      </div>
      <div className="panel">
        {tab === 'odev' && <Assignments tried={triedAssignment} onTry={(a, list) => {
          setTriedAssignment({ id: a.id, list })
          setPreview({ snapshot: assignmentSnapshot(a), catalog: [], assignmentOnly: true })
        }} />}
        {tab === 'siralama' && <TeacherCurrentCups />}
        {tab === 'hareket' && <TeacherActivity key={activityStudent} initialStudentId={activityStudent} />}
        {tab === 'sonuc' && <ResultsPanel dateInput={toLocalInput} />}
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
function status(label: ReturnType<typeof assignmentStatus>) {
  return <span className={'status' + (label === 'Açık' ? ' open' : label === 'Bekliyor' ? ' wait' : '')}>{label}</span>
}

function shortDate(iso: string) {
  return new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function Assignments({ onTry, tried }: {
  onTry: (a: TAssignment, list: TAssignment[]) => void
  tried: { id: string; list: TAssignment[] } | null
}) {
  const [list, setList] = useState<TAssignment[]>(tried?.list ?? [])
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const pending = loadState !== 'ready'
  const request = useRef(0)
  const [edit, setEdit] = useState<(Partial<TAssignment> & { text: string }) | null>(null)
  const [now, setNow] = useState(Date.now)
  const fetchList = useCallback(() => {
    const id = ++request.current
    api.tAssignments().then(records => {
      if (id !== request.current) return
      setList(records); setNow(Date.now()); setLoadState('ready')
    }).catch(() => { if (id === request.current) setLoadState('error') })
  }, [])
  useEffect(fetchList, [fetchList])
  function load() {
    setLoadState('loading')
    fetchList()
  }
  const next = nextAssignmentChange(list, now)
  useEffect(() => {
    if (Number.isFinite(next)) return whenOpen(next, () => true, () => setNow(Date.now()), true)
  }, [next])
  const rows = list.map(a => ({ a, label: assignmentStatus(a, now) } as const))
  const restoreFocus = useCallback((button: HTMLButtonElement | null) => {
    if (button?.offsetWidth) button.focus()
  }, [])

  function actions(a: TAssignment, label: ReturnType<typeof assignmentStatus>) {
    return <>
      {label === 'Açık' && <button type="button" className="btn blue small teacher-try-assignment"
        aria-label={`Dene (${a.grade}. sınıf · ${a.title})`} disabled={pending}
        ref={!pending && a.id === tried?.id ? restoreFocus : undefined}
        onClick={() => {
          if (assignmentStatus(a, Date.now()) === 'Açık') onTry(a, list)
          else setNow(Date.now())
        }}>Dene</button>}
      <button className="link" disabled={pending} onClick={() => editRecord(a)}>Düzenle</button>
      <button className="link danger" disabled={pending} onClick={async () => {
        if (confirm('Bu ödev ve sonuçları silinsin mi?')) { await api.tDeleteAssignment(a.id); load() }
      }}>Sil</button>
    </>
  }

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
      <div className="row motion-preview-actions" aria-label="22 Aralık tekrar denemeleri">
        <a className="btn purple" href="#/ogretmen/tekrar-22/3">3. sınıf · 22 Aralık tekrarı</a>
        <a className="btn purple" href="#/ogretmen/tekrar-22/4">4. sınıf · 22 Aralık tekrarı</a>
      </div>
      <div className="row motion-preview-actions" aria-label="19–21 Aralık tekrar denemeleri">
        <a className="btn blue" href="#/ogretmen/tekrar/3">3. sınıf Türkçe denemesi</a>
        <a className="btn blue" href="#/ogretmen/tekrar/4">4. sınıf Matematik denemesi</a>
      </div>
      <div className="row motion-preview-actions" aria-label="18–21 Aralık ödev denemeleri">
        <a className="btn ghost" href={motionPreviewLink(3)}>{previewLabel(3)}</a>
        <a className="btn ghost" href={motionPreviewLink(4)}>{previewLabel(4)}</a>
      </div>
      <WorkbookImport list={pending ? [] : list} onSaved={load} />
      <div className="row">
        <button className="btn blue" onClick={() => newOne(3)}>+ 3. sınıf ödevi</button>
        <button className="btn red" onClick={() => newOne(4)}>+ 4. sınıf ödevi</button>
      </div>
      {loadState === 'error' && <p role="alert">Ödev listesi güncellenemedi. <button type="button" className="link" onClick={load}>Yeniden dene</button></p>}
      {loadState === 'loading' && <p role="status">Ödevler yükleniyor…</p>}
      {list.length === 0 ? loadState === 'ready' && <p className="muted">Henüz ödev yok. Yukarıdan ekle.</p> : <>
        <div className="teacher-assignment-cards" aria-label="Ödevler">
          {rows.map(({ a, label }) => <article className="teacher-assignment-card" key={a.id}>
            <div className="teacher-assignment-main">
              <span className={'grade-pill g' + a.grade}>{a.grade}</span>
              <div><b>{a.title}</b><span>{a.grade}. sınıf · Kapanış {shortDate(a.closes_at)}</span></div>
            </div>
            <div className="teacher-assignment-meta">{status(label)}<span>{a.questions.length} soru</span></div>
            <div className="teacher-assignment-actions">{actions(a, label)}</div>
          </article>)}
        </div>
        <div className="tbl-wrap teacher-assignment-table"><table className="tbl">
        <thead><tr><th>Sınıf</th><th>Başlık</th><th>Açılış</th><th>Kapanış</th><th>Soru</th><th>Durum</th><th /></tr></thead>
        <tbody>
          {rows.map(({ a, label }) => (
            <tr key={a.id}>
              <td><span className={'grade-pill g' + a.grade}>{a.grade}</span></td><td><b>{a.title}</b></td>
              <td>{new Date(a.opens_at).toLocaleString('tr-TR')}</td>
              <td>{new Date(a.closes_at).toLocaleString('tr-TR')}</td>
              <td>{a.questions.length}</td><td>{status(label)}</td>
              <td className="nowrap">{actions(a, label)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      </>}
    </section>
  )
}

// Kilitli öğretmen paketinin yanıt ve açıklamalarını da doğrula. Ödev anahtarını istemciye ekleme.
const REVIEW_DIGEST = {
  3: '0a2e0ce50cbf6863562a37d0a6e19aab364bcc71dcbd0a4266404108beef30eb',
  4: 'd506532be8ecbe937d98ce0df8bbca7dae569ec674c358557514d74c8f64d67e',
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
  const [loadingFile, setLoadingFile] = useState(false)
  const [imported, setImported] = useState<Question[] | null>(null)
  const review = imported ?? (init.grade && init.questions && reviewItems(init.grade, init.questions) ? init.questions : null)
  const locked = workbook || !!review || (!!f.id && (!!init.previous_questions?.length || sent > 0))
  const parsed = workbook || review ? { questions: [], errors: [] } : parseQuestions(f.text)
  // Normal soru metnine dönüştürmek eşleştirmeleri ve özgün kimlikleri kaybettirir.
  async function readReview(file: File) {
    if (!init.grade || init.id || loadingFile) return
    const grade = init.grade
    setLoadingFile(true)
    setErr('')
    try {
      if (file.size > 128 * 1024) throw new Error()
      const raw: unknown = JSON.parse(await file.text())
      if (!Array.isArray(raw) || !raw.every(q => q && Array.isArray(q.options)
        && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length
        && typeof q.explanation === 'string' && q.explanation.trim())) throw new Error()
      const bank = reviewItems(grade, raw)
      if (!bank) throw new Error()
      const teacherData = JSON.stringify(raw.map(q => [q.id, q.answer, q.explanation]))
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(teacherData))
      const hex = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('')
      const week = bank[0].id.startsWith('sunu2-')
      if (hex !== (week ? weekDigest : REVIEW_DIGEST)[grade]) throw new Error()
      setImported(bank.map(({ id, type, text, options }, i) => ({ id, type, text, options,
        answer: raw[i].answer, explanation: raw[i].explanation })))
      setF(cur => ({ ...cur, title: cur.title === init.title ? reviewAssignment(grade, week)?.title ?? cur.title : cur.title }))
    } catch {
      setErr(`Bu dosya ${grade}. sınıf tekrarına uymuyor. Öğretmen klasöründeki ${grade}-sorular.json dosyasını seç.`)
    } finally { setLoadingFile(false) }
  }
  async function save() {
    if (!locked && (parsed.errors.length || !parsed.questions.length)) { setErr('Soruları düzelt.'); return }
    try {
      await api.tSaveAssignment({
        id: f.id, grade: f.grade as 3 | 4, title: f.title!, opens_at: f.opens_at!, closes_at: f.closes_at!,
        questions: review ?? (locked ? init.questions! : parsed.questions),
      })
      onDone()
    } catch (e) { setErr(errText(e)) }
  }
  return (
    <section className="form">
      <h2>{f.id ? 'Ödevi düzenle' : 'Yeni ödev'} · {f.grade}. sınıf</h2>
      {workbook && <div className="panel lock-note"><p><b>Bu ödev yüklenmiş bir defter, sorular kilitli.</b> Başlığı ve tarihleri değiştirebilirsin.</p></div>}
      {!init.id && !review && !f.text.trim() && <label>Hazır tekrar dosyası
        <input type="file" accept=".json,application/json" disabled={loadingFile}
          onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (file) void readReview(file) }} />
        <span className="hint">{init.grade}-sorular.json seçebilirsin. Dosya seçimi ödevi kaydetmez.</span>
      </label>}
      {review && <div className="panel lock-note">
        <p><b>Sunum tekrarı · {review.length} soru ve oyun</b></p>
        <p>Eşleştirmeler ve kutular korunur. Başlığı ve tarihleri düzenleyebilirsin.</p>
        {imported && <button type="button" className="btn ghost" onClick={() => { setImported(null); setF({ ...f, title: init.title }) }}>Dosyayı çıkar</button>}
      </div>}
      {locked && !workbook && !review && (
        <div className="panel lock-note">
          <p><b>{init.previous_questions?.length ? 'İki sürümdeki yanıtları korumak için sorular kilitli.' : `${sent} öğrenci bu ödevi gönderdi, sorular kilitli.`}</b> Başlığı ve tarihleri değiştirebilirsin.</p>
          <button className="btn blue" onClick={() => setF({ ...f, id: undefined, title: f.title + ' (kopya)' })}>Kopyasını yeni ödev yap</button>
        </div>
      )}
      <label>Başlık<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      <div className="row">
        <label>Açılış<input type="datetime-local" value={toLocalInput(f.opens_at!)} onChange={(e) => setF({ ...f, opens_at: new Date(e.target.value).toISOString() })} /></label>
        <label>Kapanış<input type="datetime-local" value={toLocalInput(f.closes_at!)} onChange={(e) => setF({ ...f, closes_at: new Date(e.target.value).toISOString() })} /></label>
      </div>
      <p className="teacher-date-preview">Kapanış tarihi · {new Date(f.closes_at!).toLocaleString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>
      {review ? <details className="preview-box"><summary>Soruları ve doğru yanıtları gör</summary>
        <ol className="preview">{reviewItems(init.grade!, review)!.map((q, i) => <li key={q.id}>
          <b>{q.text}</b> {q.clock && <WeekClock time={q.clock} />} {q.scene && <span className="rv-result-scene">{q.scene}</span>}
          <p>{q.options[review[i].answer!]}</p>
        </li>)}</ol>
      </details> : workbook ? <p className="hint">{init.questions!.length} soruluk defter değişmeden korunur.</p> : <div className="two">
        <label>Sorular
          <textarea rows={18} value={f.text} readOnly={locked || loadingFile} onChange={(e) => setF({ ...f, text: e.target.value })}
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
        <button className="btn purple" disabled={loadingFile} onClick={save}>Kaydet</button>
        <button className="btn ghost" onClick={onDone}>Vazgeç</button>
      </div>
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
  const [pinNotice, setPinNotice] = useState('')
  const [n, setN] = useState({ display_name: '', grade: 3 as 3 | 4, gender: null as Gender | null })
  const [err, setErr] = useState('')
  const load = useCallback(() => { api.tStudents().then(setList).catch(e => setErr(errText(e))) }, [])
  useEffect(load, [load])
  const previewButton = useRef<HTMLButtonElement>(null)
  useEffect(() => { previewButton.current?.focus?.() }, [list, triedStudent])
  return (
    <section>
      <p className="hint">Öğrencinin ekranını denemek için adının yanındaki Dene’ye bas.</p>
      <p className="hint">Gerçek soyadı ve fotoğraf yazma. Ad ya da takma ad yeter.</p>
      <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Şifreleri göster</label>
      {pinNotice && <p role="status">{pinNotice}</p>}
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
                <span>{s.pin === null ? <span className="muted">Yok</span> : show ? s.pin : '•••••'}</span>
              </td>
              <td className="teacher-student-field" role="cell">
                <span className="teacher-mobile-label" aria-hidden="true">Yıldız</span>
                <span>{s.stars}</span>
              </td>
              <td className="teacher-student-actions" role="cell"><div className="teacher-student-action-row">
                <button className="link activity-shortcut" aria-label={`${s.display_name} hesap hareketleri`} onClick={() => onActivity(s.id)}>Hareketler</button>
                <button className="link" disabled={!!resetting} onClick={async () => {
                  if (!confirm(`${s.display_name} için şifre sıfırlansın mı? Tüm oturumları kapanır. 5 haneli yeni şifresi otomatik oluşur, kendisine sen iletirsin.`)) return
                  setResetting(s.id); setPinNotice(''); setErr(''); setShow(false)
                  try {
                    await api.tResetPin(s.id)
                    setList(await api.tStudents())
                    setPinNotice(`${s.display_name} için yeni şifre hazır. “Şifreleri göster” ile bakıp yalnız kendisine ilet.`)
                  } catch (e) { setErr(errText(e)) }
                  finally { setResetting('') }
                }}>Şifre sıfırla</button>
                <button className="link danger teacher-student-delete" onClick={async () => { if (confirm(`${s.display_name} hesabı silinsin mi? Ödevleri de silinir. Hareketleri en fazla 30 gün görünür.`)) { await api.tDeleteStudent(s.id); load() } }}>Sil</button>
              </div></td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {err && <p className="err">{err}</p>}
      <p className="hint">Herkes aynı görünümle başlar. Cinsiyet dükkândaki önerileri belirler. Tüm ürünlere erişilebilir. Değiştirince aldığı ve taktığı eşyalar aynen kalır. Boş bırakırsan çocuk ilk girişte kendisi seçer.</p>
      <h3>Öğrenci ekle</h3>
      <p className="hint">5 haneli şifresi otomatik oluşur.</p>
      <div className="row">
        <input placeholder="Ad" value={n.display_name} onChange={(e) => setN({ ...n, display_name: e.target.value })} />
        <select value={n.grade} onChange={(e) => setN({ ...n, grade: Number(e.target.value) as 3 | 4 })}><option value={3}>3. sınıf</option><option value={4}>4. sınıf</option></select>
        <select title="Cinsiyet" value={n.gender ?? ''} onChange={(e) => setN({ ...n, gender: (e.target.value || null) as Gender | null })}><option value="">Cinsiyet: çocuk seçsin</option><option value="kiz">Kız</option><option value="erkek">Erkek</option></select>
        <button className="btn purple" disabled={!n.display_name.trim()} onClick={async () => { const name = n.display_name.trim(); setErr(''); setPinNotice(''); try { await api.tAddStudent({ ...n, display_name: name }); setPinNotice(`${name} eklendi. Şifresine “Şifreleri göster” ile bakıp yalnız kendisine ilet.`); setN({ ...n, display_name: '', gender: null }); load() } catch (x) { setErr(errText(x)) } }}>Ekle</button>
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
