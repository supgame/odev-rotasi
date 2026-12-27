import { questionDisplay } from '../student/questionDisplay'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Avatar } from '../avatar/Avatar'
import { InitialsBadge } from '../ui/InitialsBadge'
import { api } from '../data/api'
import { errText, type TAssignment, type TProgress, type TStudent, type TSubmission, type TeacherTask } from '../data/types'
import { choiceCount, isOpenQuestion } from '../motion/IntegrationWeek'
import { OpenAnswers } from './WorkbookImport'
import {
  PROGRESS_ERR_TEXT, STATUS_TEXT, buildResult, classifyProgressError,
  makeLatest, rosterLine, summaryText, timeText,
  type ProgressErr, type StudentResult,
} from './resultsProgress'
import { AnswerReviewDialog } from './AnswerReview'
import { VERSION_LABEL, assignmentChoiceStats, questionVersion } from './assignmentVersions'
import { resultChoices } from './resultChoices'
import { IndividualResults } from './IndividualResults'
import { IndividualTaskForm, ManageTasks } from './IndividualTasks'
import './results.css'

const REFRESH_MS = 30000

interface Loaded {
  id: string
  subs: TSubmission[] | null // null: teslimler okunamadı
  subsErr: string
  prog: TProgress[] | null
  progErr: ProgressErr | null
  loadedAt: number
}

export function ResultsPanel({ dateInput }: { dateInput: (iso: string) => string }) {
  const [list, setList] = useState<TAssignment[] | null>(null)
  const [tasks, setTasks] = useState<TeacherTask[] | null>(null)
  const [students, setStudents] = useState<TStudent[] | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [sel, setSel] = useState('')
  const [editor, setEditor] = useState<'new' | 'manage' | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [tasksUpdatedAt, setTasksUpdatedAt] = useState<number | null>(null)
  const panel = useRef<HTMLElement>(null)
  const request = useRef(0)
  const manualPending = useRef(false)
  const refresh = useCallback(async (deadline?: number) => {
    const ticket = ++request.current
    manualPending.current = true
    setBusy(true)
    const current = () => ticket === request.current
    const fetchSource = async <T,>(source: string, fetch: () => Promise<T>, save: (value: T) => void) => {
      try {
        const value = await fetch()
        if (!current()) return
        save(value)
        setErrors(prev => ({ ...prev, [source]: '' }))
      } catch (e) {
        if (current()) setErrors(prev => ({ ...prev, [source]: errText(e) }))
      }
    }
    await Promise.all([
      fetchSource('assignments', () => api.tAssignments(), setList),
      fetchSource('tasks', () => api.tTasks(), value => {
        setTasks([...value])
        setTasksUpdatedAt(Date.now())
        if (deadline !== undefined && value.some(task => Date.parse(task.closes_at) === deadline)) {
          setSel('individual:' + deadline)
        }
      }),
      fetchSource('students', () => api.tStudents(), setStudents),
    ])
    if (!current()) return
    setNow(Date.now())
    manualPending.current = false
    setBusy(false)
  }, [])
  useEffect(() => {
    void refresh()
    const counter = request
    return () => { ++counter.current }
  }, [refresh])
  const choices = useMemo(() => resultChoices(list ?? [], tasks ?? []), [list, tasks])
  const resolving = (list === null && !errors.assignments) || (tasks === null && !errors.tasks)
  const awaitingInitial = !sel && resolving
  const selected = choices.find(c => c.key === sel) ?? (awaitingInitial ? undefined : choices[0])
  const selectedKey = selected?.key ?? ''
  useEffect(() => {
    const ready = (list !== null || !!errors.assignments) && (tasks !== null || !!errors.tasks)
    if (ready && selectedKey !== sel) {
      setSel(selectedKey)
      setEditor(current => current === 'manage' ? null : current)
    }
  }, [list, tasks, errors.assignments, errors.tasks, selectedKey, sel])
  const individual = !!selected?.tasks
  useEffect(() => {
    const tick = async () => {
      if (document.visibilityState !== 'visible' || manualPending.current) return
      if (!individual) { setNow(Date.now()); return }
      const ticket = ++request.current
      try {
        const value = await api.tTasks()
        if (ticket !== request.current) return
        setTasks([...value])
        setTasksUpdatedAt(Date.now())
        setErrors(prev => ({ ...prev, tasks: '' }))
        setNow(Date.now())
      } catch (e) {
        if (ticket === request.current) setErrors(prev => ({ ...prev, tasks: errText(e) }))
      }
    }
    const timer = window.setInterval(() => void tick(), REFRESH_MS)
    const visible = () => { void tick() }
    document.addEventListener('visibilitychange', visible)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', visible) }
  }, [individual])

  function showEditor(next: typeof editor) {
    setEditor(next)
    setNotice('')
    setActionError('')
  }

  async function changeTask(input: Parameters<typeof api.tCreateTask>[0] | string) {
    if (busy || saving) return
    setSaving(true)
    setNotice('')
    setActionError('')
    // Discard any poll that started before the teacher's change.
    ++request.current
    manualPending.current = true
    try {
      if (typeof input === 'string') {
        await api.tDeleteTask(input)
        setTasks(current => current?.filter(task => task.id !== input) ?? null)
        setNotice('Görev silindi.')
      } else {
        await api.tCreateTask(input)
        setNotice(`Ödev ${input.student_ids.length} öğrenciye verildi.`)
      }
      setEditor(null)
      panel.current?.scrollIntoView?.({ block: 'start' })
      await refresh(typeof input === 'string' ? undefined : Date.parse(input.closes_at))
    } catch (e) {
      setActionError(errText(e))
    } finally {
      manualPending.current = false
      setSaving(false)
    }
  }

  return <section ref={panel} className="results">
    <label>Ödev
      <span className={selected ? 'res-picker' : undefined}>
        {selected && <span className="res-selection" aria-hidden="true">{selected.label}</span>}
        <select value={selectedKey} onChange={e => { showEditor(null); setSel(e.target.value) }}
          disabled={!choices.length || awaitingInitial || saving || editor === 'new'}>
          {(!choices.length || awaitingInitial) && <option value="">{busy || resolving ? 'Yükleniyor…' : 'Ödev yok'}</option>}
          {choices.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
      </span>
    </label>
    <div className="res-bar res-tools">
      <button type="button" className="btn small" disabled={!students || busy || saving} aria-expanded={editor === 'new'}
        onClick={() => showEditor(editor === 'new' ? null : 'new')}>
        {editor === 'new' ? 'Formu kapat' : 'Bireysel ödev ver'}
      </button>
      {individual && editor !== 'new' && <button type="button" className="btn small ghost" disabled={!students || saving}
        aria-expanded={editor === 'manage'} onClick={() => showEditor(editor === 'manage' ? null : 'manage')}>
        {editor === 'manage' ? 'Yönetimi kapat' : 'Görevleri yönet'}
      </button>}
      <button type="button" className="link" disabled={busy || saving} onClick={() => void refresh()}>{busy ? 'Yenileniyor…' : 'Yenile'}</button>
      {individual && tasksUpdatedAt !== null && <span className="hint" role="status">Son güncelleme: {new Date(tasksUpdatedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</span>}
    </div>
    {students && editor === 'new' && <IndividualTaskForm students={students} saving={saving || busy}
      due={selected?.tasks ? selected.due : undefined} dateInput={dateInput}
      onCreate={changeTask} />}
    {students && editor === 'manage' && selected?.tasks && <ManageTasks tasks={selected.tasks} students={students}
      disabled={saving || busy} onDelete={id => void changeTask(id)} />}
    {notice && <p role="status" className="res-note">{notice}</p>}
    {actionError && <p role="alert" className="err">{actionError}</p>}
    {Object.entries(errors).map(([source, error]) => error && <p key={source} role="alert" className="err">{source === 'assignments' ? 'Ortak ödevler' : source === 'tasks' ? 'Bireysel ödevler' : 'Öğrenciler'} okunamadı: {error}</p>)}
    {!busy && list && tasks && !choices.length && <p className="muted">Henüz ödev yok.</p>}
    {selected && students && (selected.assignment
      ? <CommonResults key={selected.key} a={selected.assignment} students={students} now={now} />
      : selected.tasks && <IndividualResults key={selected.key} tasks={selected.tasks} students={students} now={now} />)}
  </section>
}

function CommonResults({ a, students, now }: { a: TAssignment; students: TStudent[]; now: number }) {
  const sel = a.id
  const [data, setData] = useState<Loaded | null>(null)
  const [paper, setPaper] = useState<Record<string, string>>({})
  const [paperFor, setPaperFor] = useState('')
  const [paperAsk, setPaperAsk] = useState('')
  const [paperBusy, setPaperBusy] = useState(false)
  const [err, setErr] = useState('')
  const [openId, setOpenId] = useState('')
  const latest = useRef(makeLatest())
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const run = useCallback(async (id: string) => {
    if (!id) return
    const mine = latest.current.next()
    const [s, p] = await Promise.allSettled([api.tSubmissions(id), api.tProgress(id)])
    if (!latest.current.isCurrent(mine)) return // eski yanıt: ödev değişmiş ya da yeni istek var
    const t = Date.now()
    setData((prev) => ({
      id,
      subs: s.status === 'fulfilled' ? s.value : prev?.id === id ? prev.subs : null,
      subsErr: s.status === 'fulfilled' ? '' : errText(s.reason),
      prog: p.status === 'fulfilled' ? p.value : null,
      progErr: p.status === 'fulfilled' ? null : classifyProgressError(p.reason),
      loadedAt: t,
    }))
  }, [])

  // Üst panelin yenilemesi seçili ödevin sonuçlarını da getirir.
  useEffect(() => {
    void run(sel)
    const l = latest.current
    return () => { l.next() }
  }, [sel, run, now])

  const cur = data && data.id === sel ? data : null
  const subs = cur?.subs ?? null
  const prog = cur?.prog ?? null
  const progErr = cur?.progErr ?? null
  const rows = useMemo(() => students.filter((s) => s.grade === a.grade), [students, a.grade])
  const results = useMemo(() => {
    const m = new Map<string, StudentResult & { version: ReturnType<typeof questionVersion> }>()
    if (!subs) return m
    for (const s of rows) {
      const sub = subs.find(x => x.student_id === s.id)
      const draft = prog?.find(x => x.student_id === s.id)
      const version = questionVersion(a, sub, draft)
      const questions = version === 'previous' ? a.previous_questions ?? a.questions : a.questions
      m.set(s.id, { ...buildResult(questions, s.id, sub, draft), version })
    }
    return m
  }, [a, rows, subs, prog])

  const versioned = !!a.previous_questions?.length
  const hasOpen = a.questions.some(isOpenQuestion)
  const choices = a ? choiceCount(a.questions) : 0
  const totalOf = (sub: TSubmission) => hasOpen ? choices : sub.total
  const online = useMemo(() => (subs ?? []).filter(s => s.source === 'online'), [subs])
  const questionStats = useMemo(() => assignmentChoiceStats(a, online, results), [a, online, results])
  const done = subs ? rows.filter((s) => subs.some((x) => x.student_id === s.id)).length : 0
  const inProgress = [...results.values()].filter((r) => r.status === 'devam' || r.status === 'gonderilmedi').length
  const closed = !!a && Date.parse(a.closes_at) < now
  const progressUnknown = progErr !== null
  const subsReady = !!cur && !cur.subsErr && !!subs // kâğıt eklemek için teslimler okunmuş olmalı
  const loading = !cur
  const openStudent = openId ? rows.find((s) => s.id === openId) : undefined
  const openResult = openId ? results.get(openId) : undefined
  const previousQuestions = openResult?.version === 'previous' ? a.previous_questions : null
  const reviewAssignment = previousQuestions ? { ...a, questions: previousQuestions } : a

  async function addPaper(s: TStudent) {
    if (!a || !subsReady || paperBusy) return
    const id = a.id
    setErr('')
    if (!paper[s.id]?.trim()) { setErr('Doğru sayısını yaz.'); return }
    const correct = Number(paper[s.id])
    if (!Number.isInteger(correct) || correct < 0 || correct > choices) {
      setErr(`Doğru sayısını 0 ile ${choices} arasında yaz.`)
      return
    }
    const r = results.get(s.id)
    const risky = r?.status === 'devam' || r?.status === 'gonderilmedi' || progressUnknown
    if (risky && paperAsk !== s.id) { setPaperAsk(s.id); return }
    setPaperBusy(true)
    try {
      await api.tAddPaper(id, s.id, correct)
      if (!mounted.current) return // ödev değişti, bu sonuç artık ilgisiz
      setPaperAsk(''); setPaperFor(''); void run(id)
    } catch (e) {
      if (mounted.current) setErr(errText(e))
    } finally {
      if (mounted.current) setPaperBusy(false)
    }
  }

  const label = (r: StudentResult | undefined) => {
    if (!cur) return 'Yükleniyor'
    if (!r) return 'Teslim bilgisi okunamadı'
    if (r.status === 'yok' && progressUnknown) return 'Taslak bilinmiyor'
    return STATUS_TEXT[r.status]
  }

  return (
    <>
      {a && (
        <>
          <div className="t-stat">
            <div><b>{done} / {rows.length}</b><span>öğrenci teslim etti</span></div>
            {inProgress > 0 && <div><b>{inProgress}</b><span>öğrencinin taslağı var</span></div>}
            {online.length > 0 && <div><b>%{Math.round((online.reduce((x, y) => x + y.correct, 0) / Math.max(1, online.reduce((x, y) => x + totalOf(y), 0))) * 100)}</b><span>{hasOpen ? 'seçenekli sorularda ortalama doğru' : 'ortalama doğru (online)'}</span></div>}
          </div>

          <div className="res-bar">
            <span className="hint" role="status" aria-live="polite">
              {loading ? 'Sonuçlar getiriliyor…' : `Son güncelleme: ${new Date(cur.loadedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}. Sekme açıkken kendiliğinden yenilenir.`}
            </span>
          </div>
          <progress className="res-progress" aria-label="Sonuçlar yenileniyor" hidden={!loading} />

          {closed && <p className="res-note">Bu ödevin süresi bitti. Gönderilmemiş taslaklar teslim sayılmaz.</p>}
          {cur?.subsErr && <p role="alert" className="err">Teslimler okunamadı: {cur.subsErr}</p>}
          {progErr && <p role="alert" className="res-warn">{PROGRESS_ERR_TEXT[progErr]}</p>}

          <ul className="res-list" aria-label="Öğrenci sonuçları" aria-busy={loading}>
            {rows.map((s) => {
              const r = results.get(s.id)
              const canReview = !!r && r.status !== 'yok' && r.status !== 'kagit' && r.rows.length > 0
              const canPaper = subsReady && !!r && r.status !== 'kagit' && r.status !== 'teslim'
              const asking = paperAsk === s.id
              return (
                <li key={s.id} className={'res-card st-' + (r?.status ?? 'bilinmiyor')}>
                  <div className="res-head">
                    <span className="t-who">
                      {s.gender ? <Avatar animal={s.animal} seed={s.id} gender={s.gender} size={34} /> : <InitialsBadge name={s.display_name} size={34} />}
                      <span className="res-name">{s.display_name}</span>
                    </span>
                    <span className={'status res-status ' + (r?.status === 'teslim' ? 'open' : r?.status === 'kagit' ? 'paper' : !r || r.status === 'yok' ? '' : 'wait')}>{label(r)}</span>
                  </div>

                  {r && r.status !== 'yok' && <p className="res-line">{rosterLine(r)}{r.stars !== null && r.status !== 'kagit' ? ` · +${r.stars} yıldız` : ''}</p>}
                  {versioned && r?.version && r.status !== 'yok' && <p className="hint">{VERSION_LABEL[r.version]}</p>}
                  {r?.draftAt && <p className="hint res-time">Son taslak: {timeText(r.draftAt, now)}</p>}
                  {r?.status === 'gonderilmedi' && <p className="hint">Tüm sorular yanıtlı ama henüz gönderilmedi.</p>}
                  {r?.status === 'yok' && progressUnknown && <p className="hint">Taslak durumu okunamadı, çalışmış olabilir.</p>}
                  {r?.status === 'teslim' && r.noDetail && <p className="hint">{summaryText(r)}</p>}

                  <div className="res-actions">
                    {canReview && (
                      <button type="button" className="btn small res-toggle" aria-haspopup="dialog" onClick={() => setOpenId(s.id)}>
                        Cevapları incele
                      </button>
                    )}
                    {canPaper && paperFor !== s.id && (
                      <button type="button" className="link" onClick={() => { setPaperFor(s.id); setPaperAsk(''); setErr('') }}>Kâğıttan ekle</button>
                    )}
                  </div>

                  {canPaper && paperFor === s.id && (
                    <div className="res-paper">
                      <input className="mini" type="number" min={0} max={choices} placeholder="doğru" aria-label={`${s.display_name} kâğıttan doğru sayısı`} value={paper[s.id] ?? ''} onChange={(e) => { setPaper({ ...paper, [s.id]: e.target.value }); setPaperAsk('') }} />
                      <button type="button" className="link" disabled={paperBusy} onClick={() => void addPaper(s)}>{asking ? 'Yine de ekle' : 'Ekle'}</button>
                      <button type="button" className="link" onClick={() => { setPaperFor(''); setPaperAsk('') }}>Vazgeç</button>
                      {asking && (
                        <p role="alert" className="res-warn">
                          {progressUnknown ? 'Taslaklar okunamadığı için bu öğrencinin çalışıp çalışmadığı bilinmiyor.' : 'Bu öğrencinin kaydedilmiş yanıtları var.'} Kâğıttan eklersen taslak silinir ve öğrenci bu ödevi çevrim içi gönderemez. Emin değilsen vazgeç.
                        </p>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          {err && <p role="alert" className="err">{err}</p>}
          {openStudent && openResult && <AnswerReviewDialog key={openStudent.id} student={openStudent} result={openResult}
            assignment={reviewAssignment} versionLabel={versioned && openResult.version ? VERSION_LABEL[openResult.version] : undefined}
            onClose={() => setOpenId('')} />}
          {questionStats.length > 0 && (
            <>
              <h3>Soru soru doğru oranı (online)</h3>
              {versioned && <p className="hint">Her sürümün doğru oranı, o sürümü teslim eden öğrenciler üzerinden hesaplanır.</p>}
              <ol className="qstats">
                {questionStats.map(({ no, version, question, correct, total }) => {
                  const pct = Math.round((correct / total) * 100)
                  return (
                    <li key={question.id} className={pct < 50 ? 'low' : ''}>
                      <span>
                        {versioned && <b>{no}. soru · {VERSION_LABEL[version]} ({correct}/{total}) · </b>}
                        {questionDisplay(question.text, no - 1).text}
                        {pct < 50 && <b> · tekrar et</b>}
                      </span>
                      <span className="meter green"><div style={{ width: pct + '%' }} /></span>
                      <b>%{pct}</b>
                    </li>
                  )
                })}
              </ol>
            </>
          )}
          {subs && <OpenAnswers assignment={a} subs={subs} students={students} />}
        </>
      )}
    </>
  )
}
