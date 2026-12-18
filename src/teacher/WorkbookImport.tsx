import { useState } from 'react'
import { api } from '../data/api'
import { errText, type TAssignment, type TStudent, type TSubmission } from '../data/types'
import { isImportableMotionWeek, isMotionWorkbook, isOpenQuestion, openAnswerText, parseWorkbookPackage, type WorkbookPackage } from '../motion/IntegrationWeek'
import { packageHashes } from '../workbook/hashes'

type Plan = { record: TAssignment; pack: WorkbookPackage; bytes: number }

async function sha256(buffer: ArrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

async function planImport(file: File, list: TAssignment[]): Promise<Plan | string> {
  const buffer = await file.arrayBuffer()
  let data: unknown
  try { data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer)) }
  catch { return 'Dosya geçerli bir JSON değil.' }
  const pack = parseWorkbookPackage(data)
  if (typeof pack === 'string') return pack
  const expected = (packageHashes as Record<number, string | undefined>)[pack.grade]
  if (!expected || expected.toLowerCase() !== await sha256(buffer)) return 'Dosya beklenen defter paketiyle eşleşmiyor.'
  if (list.some(a => isMotionWorkbook(a, pack.grade))) return `${pack.grade}. sınıf defteri zaten yüklü.`
  const targets = list.filter(a => a.grade === pack.grade && isImportableMotionWeek(a))
  if (targets.length !== 1) return `${pack.grade}. sınıf için değiştirilecek tek bir planlı ödev bulunamadı.`
  return { record: targets[0], pack, bytes: file.size }
}

const sameTime = (a: string, b: string) => Date.parse(a) === Date.parse(b)

async function saveWorkbook({ record, pack }: Plan) {
  const fresh = (await api.tAssignments()).find(a => a.id === record.id)
  if (!fresh || !isImportableMotionWeek(fresh) || fresh.title !== record.title || fresh.grade !== pack.grade ||
    !sameTime(fresh.opens_at, record.opens_at) || !sameTime(fresh.closes_at, record.closes_at) ||
    JSON.stringify(fresh.questions) !== JSON.stringify(record.questions))
    throw new Error('Ödev bu arada değişmiş. Sayfayı yenileyip dosyayı yeniden seç.')
  if (Date.now() >= Date.parse(fresh.opens_at)) throw new Error('Ödev açıldığı için içeriği değiştirilemez.')
  if ((await api.tSubmissions(fresh.id)).length > 0) throw new Error('Bu ödeve teslim gelmiş, defter yüklenemez.')
  await api.tSaveAssignment({ id: fresh.id, grade: fresh.grade, title: pack.title, opens_at: fresh.opens_at, closes_at: fresh.closes_at, questions: pack.questions })
}

export function WorkbookImport({ list, onSaved }: { list: TAssignment[]; onSaved: () => void }) {
  const [plan, setPlan] = useState<Plan | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pick, setPick] = useState(0)

  async function choose(file: File | undefined) {
    setPlan(null); setConfirmed(false); setError(''); setNotice('')
    if (!file) return
    setBusy(true)
    try {
      const next = await planImport(file, list)
      if (typeof next === 'string') setError(next); else setPlan(next)
    } catch (e) { setError(errText(e)) }
    finally { setBusy(false) }
  }

  async function save() {
    if (!plan || !confirmed || busy) return
    setBusy(true); setError('')
    try {
      await saveWorkbook(plan)
      setNotice(`${plan.pack.grade}. sınıf defteri kaydedildi.`)
      setPlan(null); setConfirmed(false); setPick(n => n + 1)
      onSaved()
    } catch (e) { setError(e instanceof Error ? e.message : errText(e)) }
    finally { setBusy(false) }
  }

  if (!list.some(isImportableMotionWeek) && !notice) return null
  const when = (iso: string) => new Date(iso).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })
  return <div className="workbook-import">
    <label>Defter dosyası (.json)
      <input key={pick} type="file" accept=".json,application/json" disabled={busy} onChange={e => { void choose(e.target.files?.[0]) }} />
    </label>
    {busy && !plan && <p role="status">Dosya denetleniyor…</p>}
    {plan && <div className="panel" role="group" aria-label="Defter teyidi">
      <p><b>{plan.pack.grade}. sınıf</b> · {plan.pack.title}</p>
      <p>{plan.pack.questions.length} soru · {Math.round(plan.bytes / 1024)} KB · Açılış {when(plan.record.opens_at)} · Kapanış {when(plan.record.closes_at)}</p>
      <p className="hint">Mevcut {plan.record.questions.length} soruluk paket bu defterle değiştirilecek.</p>
      <label className="check"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> Sınıf, soru sayısı ve tarihler doğru</label>
      <div className="row"><button type="button" className="btn purple" disabled={!confirmed || busy} onClick={save}>{busy ? 'Kaydediliyor…' : 'Defteri kaydet'}</button></div>
    </div>}
    {error && <p role="alert" className="err">{error}</p>}
    {notice && <p role="status" className="toast">{notice}</p>}
  </div>
}

/** Açık yanıtlı sorular için öğrenci yanıtlarını öğretmene gösterir. */
export function OpenAnswers({ assignment, subs, students }: { assignment: TAssignment; subs: TSubmission[]; students: TStudent[] }) {
  const open = assignment.questions.filter(isOpenQuestion)
  const online = subs.filter(sub => sub.source === 'online')
  if (!open.length || !online.length) return null
  return <div className="open-answers">
    <h3>Açık yanıtlar</h3>
    {online.map(sub => {
      const name = students.find(s => s.id === sub.student_id)?.display_name ?? 'Öğrenci'
      const given = open.filter(q => openAnswerText(sub.answers[q.id]) !== '').length
      return <details key={sub.student_id}>
        <summary>{name} · {given} / {open.length} açık yanıt</summary>
        <ol>{open.map(q => <li key={q.id}>
          <p>{q.text}</p>
          <p className="open-answer">{openAnswerText(sub.answers[q.id]) || <span className="muted">Yanıt yok</span>}</p>
        </li>)}</ol>
      </details>
    })}
  </div>
}
