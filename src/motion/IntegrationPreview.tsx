import { useEffect, useMemo, useState } from 'react'
import { api } from '../data/api'
import { gradeAssignment, publicAssignment } from '../data/studentRules'
import type { SubmitResult, TAssignment } from '../data/types'
import { Quiz, loadDraft } from '../student/Quiz'
import type { DraftStore } from '../student/previewContext'
import { topicsFor } from '../student/topics'
import { Icon } from '../ui/Icon'
import { Workbook } from '../workbook/Workbook'
import { isMotionWorkbook, isPlannedMotionWeek, matchMotionWeek, scoreWorkbook, type MotionGrade } from './IntegrationWeek'

const draftOwner = 'teacher-motion-preview'

type FetchState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; assignment: TAssignment; workbook: boolean }

function findAssignment(assignments: TAssignment[], grade: MotionGrade): FetchState {
  const planned = assignments.filter(assignment => isPlannedMotionWeek(assignment, grade))
  if (planned.length === 0) return { status: 'error', message: `${grade}. sınıf için 18–21 Aralık 2026 tarihli planlı ödev bulunamadı.` }
  if (planned.length > 1) return { status: 'error', message: 'Bu sınıfta aynı tarihlerde birden fazla planlı ödev var.' }
  const assignment = planned[0]
  if (isMotionWorkbook(assignment, grade)) return { status: 'ready', assignment, workbook: true }
  if (matchMotionWeek(assignment)?.grade !== grade || assignment.questions.some(question =>
    !Number.isInteger(question.answer) || question.options[question.answer!] === undefined || !question.explanation?.trim()
  )) return { status: 'error', message: 'Planlı ödevin başlığı, soruları veya değerlendirme bilgileri sesli denemeyle eşleşmiyor.' }
  return { status: 'ready', assignment, workbook: false }
}

export function MotionPreview({ grade, drafts }: { grade: MotionGrade; drafts: DraftStore }) {
  const [state, setState] = useState<FetchState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    api.tAssignments().then(rows => {
      if (active) setState(findAssignment(rows, grade))
    }).catch(() => {
      if (active) setState({ status: 'error', message: 'Planlı ödevler yüklenemedi. Bağlantınızı kontrol edip yeniden deneyin.' })
    })
    return () => { active = false }
  }, [grade, attempt])

  return <div className="teacher-student-preview">
    <header className="teacher-preview-bar" aria-label="Öğretmen denemesi">
      <div className="teacher-preview-note">
        <strong>{state.status === 'ready' && state.workbook ? 'Defter denemesi' : 'Sesli ödev denemesi'} · {grade}. sınıf</strong>
        <span>18–21 Aralık 2026</span>
      </div>
      <a className="teacher-preview-back" href="#/ogretmen"><Icon name="back" size={18} />Ödevler</a>
    </header>
    {state.status === 'ready' ? state.workbook ? <WorkbookPreview record={state.assignment} />
      : <MotionPreviewSession record={state.assignment} drafts={drafts} />
      : <div className="page narrow t">
        <section className="panel">
          {state.status === 'loading' ? <p role="status">Planlı ödev yükleniyor…</p> : <>
            <p role="alert">{state.message}</p>
            <button type="button" className="btn purple" onClick={() => {
              setState({ status: 'loading' })
              setAttempt(value => value + 1)
            }}>Yeniden dene</button>
          </>}
        </section>
      </div>}
  </div>
}

type WorkbookScore = ReturnType<typeof scoreWorkbook>

// Önizleme bellek içidir; yanıtlar kaydedilmez, yazılı cevaplar sonuçta gösterilmez.
function WorkbookPreview({ record }: { record: TAssignment }) {
  const [score, setScore] = useState<WorkbookScore | null>(null)
  const [round, setRound] = useState(0)
  useEffect(() => { window.scrollTo(0, 0) }, [score])

  if (score) return <div className="page narrow t">
    <section className="panel motion-preview-result">
      <h1>Deneme sonucu</h1>
      <p className="display">{score.correct} / {score.total} çoktan seçmeli doğru</p>
      <p>{score.openTotal ? `${score.openGiven} / ${score.openTotal} açık cevap verildi.` : 'Açık cevaplı soru yok.'}</p>
      <button type="button" className="btn purple" onClick={() => { setScore(null); setRound(value => value + 1) }}>Yeniden dene</button>
    </section>
  </div>

  return <Workbook key={round} grade={record.grade} loadHtml={() => Promise.resolve(record.questions[0].defterHtml!)}
    studentId="teacher" assignmentId={record.id} preview={true} onCancel={() => { window.location.hash = '/ogretmen' }}
    onSubmit={async answers => { setScore(scoreWorkbook(record.questions, answers)) }} />
}

function MotionPreviewSession({ record, drafts }: { record: TAssignment; drafts: DraftStore }) {
  const assignment = useMemo(() => publicAssignment(record), [record])
  const [launch, setLaunch] = useState<{ start?: number } | null>(null)
  const [result, setResult] = useState<SubmitResult | null>(null)

  useEffect(() => { window.scrollTo(0, 0) }, [launch, result])

  if (result) return <div className="page narrow t">
    <section className="panel motion-preview-result">
      <h1>Deneme sonucu</h1>
      <p className="display">{result.correct} / {result.total} doğru</p>
      <button type="button" className="btn purple" onClick={() => setResult(null)}>Tekrar dene</button>
    </section>
    <section className="panel answer-review" aria-label="Cevaplar ve çözümler">
      <h2>Cevaplar ve çözümler</h2>
      <div className="review-list">
        {result.items.map((item, index) => {
          const question = assignment.questions[index]
          return <article key={item.id} className={'review ' + (item.ok ? 'ok' : 'no')}>
            <span className="mark"><Icon name={item.ok ? 'check' : 'x'} size={20} /></span>
            <div>
              <p className="q-no">{index + 1}. soru · {item.ok ? 'doğru' : 'yanlış'}</p>
              <p className="q-text">{question.text}</p>
              {!item.ok && <p>Verilen cevap <s>{question.options[item.given!]}</s></p>}
              <p>Doğru cevap <strong className="correct-answer">{question.options[item.answer]}</strong></p>
              <p className="explain">{item.explanation}</p>
            </div>
          </article>
        })}
      </div>
    </section>
  </div>

  if (launch) return <Quiz token={null} trialDrafts={drafts} assignment={assignment} startIndex={launch.start}
    animal="none" equipped={{}} seed={draftOwner} onCancel={() => setLaunch(null)}
    onSubmit={async answers => {
      if (record.questions.some(question => {
        const answer = answers[question.id]
        return !Number.isInteger(answer) || question.options[answer] === undefined
      })) throw new Error('Göndermeden önce tüm soruları cevaplayın.')
      setResult(gradeAssignment(record, answers))
      setLaunch(null)
    }} />

  const topics = topicsFor(assignment)
  const draft = loadDraft(draftOwner, assignment, drafts)
  return <div className="page narrow t">
    <section className="panel motion-preview-topics">
      <h1>{record.grade}. sınıf ortak ödevi</h1>
      <p>Denemek istediğiniz konuyu açın. İki konunun cevaplarını birlikte gönderebilirsiniz.</p>
      {draft && <button type="button" className="btn purple" onClick={() => setLaunch({})}>Kaldığın yerden devam et</button>}
      <ul>
        {topics.map((topic, index) => {
          const questions = assignment.questions.slice(topic.start, topics[index + 1]?.start)
          const answered = questions.filter(question => draft?.answers[question.id] !== undefined).length
          return <li key={topic.start}>
            <div>
              <strong>{topic.title}</strong>
              <span>{draft ? `${answered} / ${questions.length} cevaplandı` : `${questions.length} soru`}</span>
            </div>
            <button type="button" className="btn blue" aria-label={`${topic.title} konusunu aç`} onClick={() => setLaunch({ start: topic.start })}>
              {answered ? 'Aç' : 'Başla'}
            </button>
          </li>
        })}
      </ul>
    </section>
  </div>
}
