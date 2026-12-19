import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Avatar } from '../avatar/Avatar'
import { InitialsBadge } from '../ui/InitialsBadge'
import { api } from '../data/api'
import { errText, type TAssignment, type TProgress, type TStudent, type TSubmission } from '../data/types'
import { choiceCount, isChoiceCorrect, isOpenQuestion } from '../motion/IntegrationWeek'
import { OpenAnswers } from './WorkbookImport'
import {
  FILTER_ORDER, FILTER_TEXT, PROGRESS_ERR_TEXT, STATUS_TEXT, VERDICT_TEXT, buildResult, classifyProgressError,
  countRows, filterRows, makeLatest, rosterLine, summaryText, timeText,
  type FilterMode, type ProgressErr, type StudentResult,
} from './resultsProgress'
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

function ReviewDialog({ student, result, onClose }: { student: TStudent; result: StudentResult; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const closeRef = useRef(onClose)
  const [mode, setMode] = useState<FilterMode>('all')
  useEffect(() => { closeRef.current = onClose }, [onClose])
  useEffect(() => {
    const d = ref.current
    if (!d) return
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // Önceki açılışın gecikmiş close olayı yeniden açılan pencereyi kapatmasın.
    const done = () => { if (!d.open) closeRef.current() }
    d.addEventListener('close', done)
    if (!d.open) d.showModal()
    return () => {
      d.removeEventListener('close', done)
      if (d.open) d.close()
      back?.focus()
    }
  }, [])

  const counts = useMemo(() => countRows(result.rows), [result.rows])
  const shown = filterRows(result.rows, mode)
  const titleId = `res-title-${student.id}`
  return (
    <dialog ref={ref} className="res-dialog" aria-labelledby={titleId}
      onClick={(e) => { if (e.target === ref.current) ref.current?.close() }}>
      <div className="res-dlg-in">
        <header className="res-dlg-head">
          <h2 id={titleId}>{student.display_name}</h2>
          <span className="res-dlg-status">{STATUS_TEXT[result.status]}</span>
          <button type="button" className="btn small res-close" onClick={() => ref.current?.close()}>Kapat</button>
        </header>
        <dl className="res-tiles">
          <div><dt>Yanıtlanan</dt><dd>{result.answered}/{result.total}</dd></div>
          {result.choiceTotal > 0 && <div><dt>Seçenekli doğru</dt><dd className="ok">{result.correct}</dd></div>}
          {result.choiceTotal > 0 && <div><dt>Seçenekli yanlış</dt><dd className="no">{result.wrong}</dd></div>}
          {result.openTotal > 0 && <div><dt>Açık yanıt</dt><dd>{result.openGiven}</dd></div>}
          {result.stars !== null && <div><dt>Yıldız</dt><dd>+{result.stars}</dd></div>}
        </dl>
        <p className="res-sum">{summaryText(result)}</p>
        {result.keyMissing && <p className="res-note">Bazı soruların doğru cevabı kayıtlı değil. Onlar doğru ya da yanlış sayılmadı.</p>}
        {result.rows.length > 0 && (
          <div className="res-filters" role="group" aria-label="Soru süzgeci">
            {FILTER_ORDER.map((m) => (
              <button key={m} type="button" className="res-chip" aria-pressed={mode === m} onClick={() => setMode(m)}>
                {FILTER_TEXT[m]} <b>{counts[m]}</b>
              </button>
            ))}
          </div>
        )}
        <div key={mode} className="res-scroll" tabIndex={0} role="region" aria-label="Cevaplar">
          {result.rows.length === 0 ? <p className="res-empty">Bu kayıtta soru soru ayrıntı yok.</p> : (
            <ol className="res-q">
              {shown.map((q) => (
                <li key={q.id} className={'v-' + q.verdict}>
                  <p className="res-qtext"><b>{q.no}.</b> {q.text}</p>
                  <p className="res-given"><span>Verdiği cevap</span> {q.givenLabel || (q.partial ? <>Yarım: <q>{q.partial}</q></> : <i className="muted">Boş</i>)}</p>
                  {q.correctLabel && <p className="res-key"><span>Doğru cevap</span> {q.correctLabel}</p>}
                  <span className={'pill ' + q.verdict}>{VERDICT_TEXT[q.verdict]}</span>
                </li>
              ))}
              {!shown.length && <li className="res-empty">Bu süzgeçte soru yok.</li>}
            </ol>
          )}
        </div>
      </div>
    </dialog>
  )
}

export function ResultsPanel() {
  const [list, setList] = useState<TAssignment[]>([])
  const [listErr, setListErr] = useState('')
  const [sel, setSel] = useState('')
  const [students, setStudents] = useState<TStudent[]>([])
  const [data, setData] = useState<Loaded | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [paper, setPaper] = useState<Record<string, string>>({})
  const [paperFor, setPaperFor] = useState('')
  const [paperAsk, setPaperAsk] = useState('')
  const [paperBusy, setPaperBusy] = useState(false)
  const [err, setErr] = useState('')
  const [openId, setOpenId] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const latest = useRef(makeLatest())
  const selRef = useRef('')

  useEffect(() => {
    api.tAssignments().then((l) => { setList(l); if (l[0]) { selRef.current = l[0].id; setSel(l[0].id) } }).catch((e) => setListErr(errText(e)))
    api.tStudents().then(setStudents).catch((e) => setListErr(errText(e)))
  }, [])

  function pick(id: string) {
    selRef.current = id
    setSel(id); setPaper({}); setPaperFor(''); setPaperAsk(''); setPaperBusy(false); setErr(''); setOpenId('')
  }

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
    setNow(t)
    setRefreshing(false)
  }, [])
  const load = useCallback((id: string, quiet: boolean) => {
    if (!quiet) setRefreshing(true)
    return run(id)
  }, [run])

  // Ödev değişince yenisini getir. Eski ödevin verisi `data.id` farkıyla zaten kullanılmaz.
  useEffect(() => {
    void run(sel)
    const l = latest.current
    return () => { l.next() }
  }, [sel, run])

  // Sekme görünürken kendiliğinden yenile.
  useEffect(() => {
    if (!sel) return
    const tick = () => { if (document.visibilityState === 'visible') void load(sel, true) }
    const t = window.setInterval(tick, REFRESH_MS)
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', tick) }
  }, [sel, load])

  const a = list.find((x) => x.id === sel)
  const cur = data && data.id === sel ? data : null
  const subs = cur?.subs ?? null
  const prog = cur?.prog ?? null
  const progErr = cur?.progErr ?? null
  const rows = useMemo(() => students.filter((s) => s.grade === a?.grade), [students, a?.grade])
  const results = useMemo(() => {
    const m = new Map<string, StudentResult>()
    if (!a || !subs) return m
    for (const s of rows) {
      m.set(s.id, buildResult(a.questions, s.id, subs.find((x) => x.student_id === s.id), prog?.find((x) => x.student_id === s.id)))
    }
    return m
  }, [a, rows, subs, prog])

  if (listErr && !list.length) return <p role="alert" className="err">{listErr}</p>
  if (!list.length) return <p className="muted">Henüz ödev yok.</p>

  const hasOpen = !!a?.questions.some(isOpenQuestion)
  const choices = a ? choiceCount(a.questions) : 0
  const totalOf = (sub: TSubmission) => hasOpen ? choices : sub.total
  const online = (subs ?? []).filter((s) => s.source === 'online')
  const done = subs ? rows.filter((s) => subs.some((x) => x.student_id === s.id)).length : 0
  const inProgress = [...results.values()].filter((r) => r.status === 'devam' || r.status === 'gonderilmedi').length
  const closed = !!a && Date.parse(a.closes_at) < now
  const progressUnknown = progErr !== null
  const subsReady = !!cur && !cur.subsErr && !!subs // kâğıt eklemek için teslimler okunmuş olmalı
  const loading = refreshing || !cur
  const openStudent = openId ? rows.find((s) => s.id === openId) : undefined
  const openResult = openId ? results.get(openId) : undefined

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
      if (selRef.current !== id) return // ödev değişti, bu sonuç artık ilgisiz
      setPaperAsk(''); setPaperFor(''); void load(id, true)
    } catch (e) {
      if (selRef.current === id) setErr(errText(e))
    } finally {
      if (selRef.current === id) setPaperBusy(false)
    }
  }

  const label = (r: StudentResult | undefined) => {
    if (!cur) return 'Yükleniyor'
    if (!r) return 'Teslim bilgisi okunamadı'
    if (r.status === 'yok' && progressUnknown) return 'Taslak bilinmiyor'
    return STATUS_TEXT[r.status]
  }

  return (
    <section className="results">
      <label>Ödev
        <select value={sel} onChange={(e) => pick(e.target.value)}>
          {list.map((x) => <option key={x.id} value={x.id}>{x.grade}. sınıf · {x.title}</option>)}
        </select>
      </label>
      {a && (
        <>
          <div className="t-stat">
            <div><b>{done} / {rows.length}</b><span>öğrenci teslim etti</span></div>
            {inProgress > 0 && <div><b>{inProgress}</b><span>öğrencinin taslağı var</span></div>}
            {online.length > 0 && <div><b>%{Math.round((online.reduce((x, y) => x + y.correct, 0) / Math.max(1, online.reduce((x, y) => x + totalOf(y), 0))) * 100)}</b><span>{hasOpen ? 'seçenekli sorularda ortalama doğru' : 'ortalama doğru (online)'}</span></div>}
          </div>

          <div className="res-bar">
            <button type="button" className="btn small" disabled={loading} onClick={() => void load(a.id, false)}>
              {loading ? 'Yenileniyor…' : 'Yenile'}
            </button>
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
          {openStudent && openResult && <ReviewDialog key={openStudent.id} student={openStudent} result={openResult} onClose={() => setOpenId('')} />}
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
          {subs && <OpenAnswers assignment={a} subs={subs} students={students} />}
        </>
      )}
    </section>
  )
}
