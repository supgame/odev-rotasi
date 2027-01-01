import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { api } from '../data/api'
import type { CurrentCup } from '../data/types'
import { Icon } from '../ui/Icon'
import { canPlayWinter, watchCurrentCups, type CupReading } from './currentCupReader'
import './currentCups.css'

type CupView = Omit<CurrentCup, 'opensAt'>

const contestDate = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul',
})

function useCurrentCups(read: () => Promise<CurrentCup[]>) {
  const [reading, setReading] = useState<CupReading>({ status: 'loading' })
  const watcher = useRef<ReturnType<typeof watchCurrentCups>>(null)
  useEffect(() => {
    const current = watchCurrentCups(read, setReading)
    watcher.current = current
    return current.stop
  }, [read])

  return { reading, retry: () => void watcher.current?.refresh() }
}

function CupResults({ cup }: { cup: CupView }) {
  if (!cup.rows.length) return <p className="cup-note">Bu sınıfta henüz puan kaydedilmedi.</p>
  return (
    <table className="cup-results" aria-label={cup.grade + '. sınıf · ' + cup.title + ' sıralaması'}>
      <thead>
        <tr><th scope="col">Sıra</th><th scope="col">Oyuncu</th><th scope="col">Puan</th></tr>
      </thead>
      <tbody>
        {cup.rows.map((row, index) => (
          <tr key={index} className={row.mine ? 'cup-my-row' : undefined}>
            <td>{row.rank}.</td>
            <th scope="row">{row.display_name}{row.mine && <span className="cup-you">Sen</span>}</th>
            <td>{row.score} / {cup.maxScore}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function CupContent({ cup, preview, play, locked, needsHomework, headingId }: {
  cup: CupView
  preview?: boolean
  play?: () => void
  locked?: boolean
  needsHomework?: boolean
  headingId?: string
}) {
  return (
    <>
      <div className="cup-title-row">
        {headingId ? <h2 id={headingId} className="cup-heading"><Icon name="trophy" size={26} />{cup.title}</h2> : <h3>{cup.title}</h3>}
        <span className="cup-state" data-closed={!preview && !cup.open}>
          {preview ? 'Deneme' : cup.open ? 'Açık' : 'Kapandı'}
        </span>
      </div>
      {!preview && (
        <p className="cup-note">
          Kapanış <time dateTime={cup.closesAt}>{contestDate.format(new Date(cup.closesAt))}</time>
        </p>
      )}
      {(preview || cup.open) && play && (
        <>
          <p className="cup-note">Önce Kızak Postası, sonra Bilgi Kupası.</p>
          <button type="button" className="btn cup-play" disabled={locked} onClick={play}>
            <Icon name="play" size={20} />{preview ? 'Oyunu dene' : cup.rows.some(r => r.mine) ? 'Yeniden oyna' : 'Oyuna başla'}
          </button>
        </>
      )}
      {(preview || cup.open) && needsHomework && (
        <p className="cup-note">Kupaya katılmak için önce ortak ödevini bitir.</p>
      )}
      {headingId && cup.open && !preview && !play && !needsHomework && (
        <p className="cup-note">Şu an yalnızca sıralamayı görebilirsin.</p>
      )}
      {preview ? <p className="cup-note">Denemede puanın kaydedilmez.</p>
        : headingId && cup.rows.length > 0 ? (
          <details className="cup-details">
            <summary>Sınıf sıralaması</summary>
            <CupResults cup={cup} />
          </details>
        ) : <CupResults cup={cup} />}
    </>
  )
}

function CupStatus({ reading, retry }: { reading: CupReading; retry: () => void }) {
  if (reading.status === 'loading') return <p className="cup-note" role="status">Sıralama yükleniyor…</p>
  if (reading.status === 'ready') return null
  return <div className="cup-error">
    <p role="alert">Sıralama yüklenemedi.</p>
    <button type="button" className="link" onClick={retry}>Yeniden dene</button>
  </div>
}

function StudentCupPanel({ cup, reading, retry, preview, assignmentId, play, locked }: {
  cup?: CupView
  assignmentId?: string
  reading?: CupReading
  retry?: () => void
  preview?: boolean
  play?: (id: string) => void
  locked?: boolean
}) {
  const title = useId()
  return (
    <section className="cup-panel cup-student" aria-labelledby={title}>
      {cup ? <CupContent cup={cup} preview={preview} locked={locked}
        headingId={title}
        play={play && (preview || cup.entry === 'winter') ? () => play(cup.id) : undefined}
        needsHomework={preview ? !play : cup.entry === 'homework' && assignmentId === cup.id} />
        : <>
          <h2 className="cup-heading" id={title}><Icon name="trophy" size={26} />Sınıf kupası</h2>
          {reading?.status === 'ready' ? <p className="cup-note">Şu an sınıf kupası yok.</p>
            : reading && retry && <CupStatus reading={reading} retry={retry} />}
        </>}
    </section>
  )
}

export function StudentCurrentCup({ token, grade, refreshHome, ...props }: {
  token: string
  refreshHome: () => Promise<void>
  assignmentId?: string
  grade: number
  play?: (id: string) => void
  locked?: boolean
}) {
  const read = useCallback(async () => {
    const cup = await api.currentCup(token)
    return cup?.grade === grade ? [cup] : []
  }, [grade, token])
  const { reading, retry } = useCurrentCups(read)
  const cup = reading.status === 'ready' ? reading.cups[0] : undefined
  useEffect(() => {
    if (reading.status !== 'ready' || props.locked || document.hidden) return
    const latest = reading.cups[0]
    // Her yeni okumada bir kez dene. Ödev okuyucusu çakışan istekleri birleştirir.
    if (latest?.open && latest.entry === 'homework' && latest.id !== props.assignmentId) void refreshHome()
  }, [reading, props.assignmentId, props.locked, refreshHome])
  return <StudentCupPanel cup={cup} reading={reading} retry={retry} {...props} />
}

export function PreviewCurrentCup({ cup, play, locked }: {
  cup: CupView
  play?: (id: string) => void
  locked?: boolean
}) {
  return <StudentCupPanel cup={cup} preview play={play} locked={locked} />
}

// Sonuçlar açık kalırsa düğmeyi de ana kartla aynı sunucu saatine göre kapat.
export function CupReplay({ token, grade, assignmentId, play }: {
  token: string
  grade: number
  assignmentId: string
  play: () => void
}) {
  const read = useCallback(async () => {
    const cup = await api.currentCup(token)
    return cup && canPlayWinter(cup, assignmentId, grade) ? [cup] : []
  }, [token, grade, assignmentId])
  const { reading } = useCurrentCups(read)
  if (reading.status !== 'ready' || !reading.cups.length) return null
  return <button className="btn purple" onClick={play}><Icon name="play" size={24} />Oyunu tekrar oyna</button>
}

const teacherCups = () => api.tCurrentCups()

export function TeacherCurrentCups() {
  const { reading, retry } = useCurrentCups(teacherCups)
  return (
    <section className="cup-teacher" aria-labelledby="class-cup-rankings">
      <h2 id="class-cup-rankings" className="cup-heading"><Icon name="trophy" size={28} />Sıralama</h2>
      <CupStatus reading={reading} retry={retry} />
      {reading.status === 'ready' && (
        <div className="cup-class-grid">
          {([3, 4] as const).map(grade => {
            const cup = reading.cups.find(item => item.grade === grade)
            return (
              <section key={grade} className="cup-panel" aria-labelledby={`class-cup-grade-${grade}`}>
                <h3 className="cup-grade" id={`class-cup-grade-${grade}`}>{grade}. sınıf</h3>
                {cup ? <CupContent cup={cup} /> : <p className="cup-note">Şu an sınıf kupası yok.</p>}
              </section>
            )
          })}
        </div>
      )}
    </section>
  )
}
