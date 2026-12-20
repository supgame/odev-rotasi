import { useMemo, useState } from 'react'
import { Avatar } from '../avatar/Avatar'
import { InitialsBadge } from '../ui/InitialsBadge'
import type { TeacherTask, TStudent } from '../data/types'
import { IndividualReviewDialog } from './IndividualReviewDialog'
import { buildIndividualResults, type Item, type Filter, type PupilResult } from './individualSummary'
import './individualResults.css'

const filters: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Tümü' },
  { key: 'complete', label: 'Tamamladı' },
  { key: 'partial', label: 'Eksik teslim' },
  { key: 'waiting', label: 'Hiç göndermedi' },
]

function deliveredTime(iso: string) {
  return new Date(iso).toLocaleString('tr-TR', {
    timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

function ItemStatus({ item, now }: { item: Item; now: number }) {
  const { task, recipient } = item
  if (!recipient.submitted_at) {
    const closed = Date.parse(task.closes_at) <= now
    return <span className={`ir-task-status ${closed ? 'ir-overdue' : 'ir-waiting'}`}>{closed ? 'Gönderilmedi · Süre doldu' : 'Bekliyor'}</span>
  }
  const expired = !(Date.parse(recipient.expires_at ?? '') > now)
  return (
    <>
      <span className="ir-task-status ir-sent">✓ Gönderdi</span>
      <time className="ir-time" dateTime={recipient.submitted_at}>{deliveredTime(recipient.submitted_at)}</time>
      {expired && <span className="ir-time">Dosya saklama süresi doldu</span>}
    </>
  )
}

export function IndividualResults({ tasks, students, now }: { tasks: TeacherTask[]; students: TStudent[]; now: number }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [review, setReview] = useState<{ studentId: string; taskId: string } | null>(null)
  const { rows, counts, assigned, delivered, media, closed } = useMemo(
    () => buildIndividualResults(tasks, students, now), [tasks, students, now])
  const openRow = rows.find(row => row.id === review?.studentId)
  const openIndex = openRow?.items.findIndex(item => item.task.id === review?.taskId) ?? -1

  if (review && openIndex < 0) setReview(null)

  function inspect(row: PupilResult, item?: Item) {
    const first = item ?? row.items.find(entry => entry.recipient.submitted_at) ?? row.items[0]
    setReview({ studentId: row.id, taskId: first.task.id })
  }

  const visibleRows = rows.filter(row => filter === 'all' || row.completion === filter)
  return (
    <section className="individual-results" aria-label="Bireysel ödev sonuçları">
      <div className="t-stat ir-stats">
        <div><b>{delivered} / {assigned}</b><span>Dosya teslim edildi</span></div>
        <div><b>{counts.complete} / {counts.all}</b><span>Öğrenci tamamladı</span></div>
        <div><b>{media.audio.expected ? media.audio.received + ' / ' + media.audio.expected : '—'}</b><span>Ses kaydı</span></div>
        <div><b>{media.photo.expected ? media.photo.received + ' / ' + media.photo.expected : '—'}</b><span>Fotoğraf</span></div>
      </div>
      {closed && <p className="res-note">Bu ödevin teslim süresi bitti.</p>}
      {rows.length > 0 && (
        <div className="ir-filters" role="group" aria-label="Teslim durumuna göre filtrele">
          {filters.map(({ key, label }) => (
            <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label} ({counts[key]})
            </button>
          ))}
        </div>
      )}
      {!rows.length
        ? <p className="muted">Bu ödev için öğrenci ataması yok.</p>
        : visibleRows.length === 0
          ? <p className="muted">Bu durumda öğrenci yok.</p>
          : (
            <ul className="ir-list" aria-label="Öğrenci sonuçları">
              {visibleRows.map(row => (
                <li key={row.id} className={`ir-row ir-${row.completion}`}>
                  <div className="ir-pupil">
                    <div className="t-who ir-who">
                      {row.student?.gender
                        ? <Avatar animal={row.student.animal} seed={row.id} gender={row.student.gender} size={38} />
                        : <InitialsBadge name={row.name} size={38} />}
                      <div><b>{row.name}</b>{row.student && <small>{row.student.grade}. sınıf</small>}</div>
                    </div>
                    <div className="ir-progress">
                      <span className={`status ${row.completion === 'complete' ? 'open' : row.completion === 'partial' ? 'wait' : ''}`}>
                        {row.completion === 'complete' ? 'Tamamladı' : row.completion === 'partial' ? 'Eksik teslim' : closed ? 'Gönderilmedi' : 'Bekliyor'}
                      </span>
                      <b>{row.delivered} / {row.items.length}</b>
                    </div>
                    <progress value={row.delivered} max={row.items.length} aria-label={`${row.name} teslim durumu`} />
                    <button type="button" className="btn small ir-review" aria-haspopup="dialog" onClick={() => inspect(row)}>
                      Cevapları incele
                    </button>
                  </div>
                  <ul className="ir-tasks" aria-label={`${row.name} ödev adımları`}>
                    {row.items.map(item => (
                      <li key={item.task.id}>
                        <button type="button" className={`ir-task ${item.recipient.submitted_at ? 'is-sent' : ''}`}
                          aria-haspopup="dialog" onClick={() => inspect(row, item)}>
                          <b>{item.task.title}</b>
                          <small>{item.task.kind === 'audio' ? 'Ses kaydı' : 'Fotoğraf'}</small>
                          <ItemStatus item={item} now={now} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
      {openRow && openIndex >= 0 && (
        <IndividualReviewDialog key={openRow.id}
          studentName={openRow.name} items={openRow.items} initialIndex={openIndex} onClose={() => setReview(null)} />
      )}
    </section>
  )
}
