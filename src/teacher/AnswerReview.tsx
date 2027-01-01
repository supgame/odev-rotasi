import { questionDisplay } from '../student/questionDisplay'
// Öğretmen > Sonuçlar > Cevapları incele: bir öğrencinin cevaplarını tek tek, öğrencinin gördüğü biçimde gösterir.
// Salt okunur: hiçbir şey kaydetmez, cevabı değiştirmez.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Question, TAssignment, TStudent } from '../data/types'
import { Icon } from '../ui/Icon'
import { matchMotionWeek } from '../motion/IntegrationWeek'
import { WeekClock } from '../review/WeekClock'
import { REVIEW_PERMS, reviewItems, type ReviewItem } from '../review/ReviewBank'
import { ReviewQuestion } from '../review/ReviewItems'
import { Activity } from '../winter/Activity'
import { winterContent, type WinterItem } from '../winter/model'
import { readable } from '../winter/readable'
import {
  FILTER_ORDER, FILTER_TEXT, STATUS_TEXT, VERDICT_MARK, VERDICT_TEXT, countRows, filterRows, matchPairs, optionLetter,
  positionOf, rosterLine, shownLabel, shownOrder, startMode,
  type FilterMode, type ReviewRow, type StudentResult,
} from './resultsProgress'
import '../review/review.css'
import './results.css'

const noop = () => {}

function givenText(row: ReviewRow, q: Question | undefined, order: number[], letters = true): string {
  if (row.givenIndex !== null && q) return shownLabel(q.options, row.givenIndex, order, letters && q.type === 'mc')
  if (row.givenIndex !== null) return row.givenLabel
  if (row.open && row.givenLabel) return row.givenLabel
  if (row.partial) return `Yarım kaldı, sayılmadı: “${row.partial}”`
  if (row.broken) return row.givenLabel ? `${row.givenLabel} · kayıt bozuk, sayılmadı` : 'Kayıttaki yanıt okunamadı (bozuk), sayılmadı'
  return 'Boş bıraktı'
}

/** Öğrencinin gördüğü soru; yalnız bakılır. */
function QuestionView({ q, row, item, winter, order, grade }: {
  q: Question; row: ReviewRow; item: ReviewItem | null; winter?: WinterItem; order: number[]; grade: 3 | 4
}) {
  if (winter) {
    return (
      <section className={'winter-page res-rq v-' + row.verdict} aria-label="Öğrencinin gördüğü soru"
        data-key={row.correctIndex ?? undefined}>
        {winter.kind !== 'pick' && <p className="res-links-label">Öğrenci görünümü · Salt okunur</p>}
        <Activity item={winter} options={q.options} value={row.givenIndex ?? undefined} disabled onPick={noop} />
      </section>
    )
  }
  if (item) {
    return (
      <div className={'rv-page res-rq v-' + row.verdict + (item.subject ? ' rv-week-page' : grade === 4 ? ' rv-math-page' : ' rv-turkish-page')}
        data-key={row.correctIndex ?? undefined}>
        <section className={'rv-q rv-kind-' + item.kind + (!item.subject && grade === 4 ? ' rv-math' : '')} aria-label="Öğrencinin gördüğü soru">
          <p className={item.id === 'sunu1-4-11' ? 'rv-screen-reader' : item.text.length > 90 ? 'q-text big rv-long' : 'q-text big'}>{item.text}</p>
          {item.clock && <WeekClock time={item.clock} />}
          {item.kind === 'choice' && item.scene && <p className="rv-board rv-choice-scene">{item.scene}</p>}
          {item.kind === 'match' && row.givenIndex !== null && <p className="res-links-label">Öğrencinin eşleştirmeleri</p>}
          <ReviewQuestion key={item.id} q={item} answer={row.givenIndex ?? undefined} partial={undefined} disabled onAnswer={noop} onPartial={noop} />
        </section>
      </div>
    )
  }
  const keyAt = row.correctIndex === null ? -1 : order.indexOf(row.correctIndex)
  return (
    <div className={'res-rq res-classic v-' + row.verdict} data-key={keyAt >= 0 ? keyAt : undefined}>
      <section aria-label="Öğrencinin gördüğü soru">
        <p className="q-text big">{questionDisplay(q.text, row.no - 1).text}</p>
        {q.type !== 'open' && (
          <div className={'options' + (q.type === 'tf' ? ' tf' : '')} role="list">
            {order.map((orig, d) => (
              <div key={orig} role="listitem" className={'option' + (row.givenIndex === orig ? ' picked' : '')}>
                {q.type === 'tf'
                  ? <span className="tf-ic"><Icon name={orig === 0 ? 'check' : 'x'} size={28} /></span>
                  : <span className="opt-letter">{optionLetter(d)}</span>}
                <span>{q.options[orig]}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function AnswerLines({ row, q, item, winter, order }: { row: ReviewRow; q: Question | undefined; item: ReviewItem | null; winter?: WinterItem; order: number[] }) {
  if (item?.kind === 'match' && item.left && item.right) {
    const pairs = matchPairs(item.left, item.right, REVIEW_PERMS, row.givenIndex, row.correctIndex)
    return (
      <div className="res-ans">
        <p className="res-ans-title">Eşleştirme kontrolü</p>
        {row.givenIndex === null && <p className="res-ans-note">{givenText(row, q, order)}</p>}
        <ol className="res-pairs">
          {pairs.map((p, i) => (
            <li key={i} className={p.ok === true ? 'ok' : p.ok === false ? 'no' : ''}>
              <span className="res-pair-left"><b>{i + 1}</b>{p.left}</span>
              {row.givenIndex !== null && (
                <span className="res-pair-given">
                  <span className="res-tag">{p.ok === true ? '✓' : p.ok === false ? '✗' : ''} Öğrenci</span>
                  {p.given ?? 'bağ yok'}
                </span>
              )}
              {p.correct !== null && p.ok !== true && (
                <span className="res-pair-key"><span className="res-tag">✓ Doğrusu</span>{p.correct}</span>
              )}
            </li>
          ))}
        </ol>
      </div>
    )
  }
  const letters = winter ? winter.kind === 'pick' : !item || item.kind === 'choice'
  const keyText = row.correctIndex !== null && q ? shownLabel(q.options, row.correctIndex, order, q.type === 'mc' && letters) : row.correctLabel
  const given = givenText(row, q, order, letters)
  const unit = winter?.kind === 'fill' && winter.labels?.[0] ? ' ' + winter.labels[0] : ''
  const mark = row.verdict === 'dogru' ? '✓ ' : row.verdict === 'yanlis' ? '✗ ' : ''
  return (
    <dl className="res-ans">
      <div className={'res-ans-given v-' + row.verdict}>
        <dt>{row.open ? 'Yazdığı yanıt' : 'Verdiği cevap'}</dt>
        <dd className={row.open && row.givenLabel ? 'res-written' : undefined}>{mark}{winter && row.givenIndex !== null ? readable(given + unit) : given}</dd>
      </div>
      {!row.open && (
        <div className="res-ans-key">
          <dt>{row.teacherAccepted ? 'Cevap anahtarı' : 'Doğru cevap'}</dt>
          <dd>{keyText ? <>{!row.teacherAccepted && '✓ '}{winter ? readable(keyText + unit) : keyText}</> : <i className="muted">Anahtar kayıtlı değil</i>}</dd>
        </div>
      )}
    </dl>
  )
}

export function AnswerReviewDialog({ student, result, assignment, versionLabel, onClose }: {
  student: TStudent; result: StudentResult; assignment: TAssignment; versionLabel?: string; onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLElement>(null)
  const jumpRef = useRef<HTMLOListElement>(null)
  const closeRef = useRef(onClose)
  const [mode, setMode] = useState<FilterMode>(() => startMode(result.rows))
  const [cur, setCur] = useState(() => ({ id: filterRows(result.rows, mode)[0]?.id ?? '', pos: 0 }))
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

  const items = useMemo(() => reviewItems(assignment.grade, assignment.questions), [assignment.grade, assignment.questions])
  const winter = useMemo(() => winterContent(assignment, assignment.grade), [assignment])
  const motion = useMemo(() => matchMotionWeek(assignment), [assignment])
  const counts = useMemo(() => countRows(result.rows), [result.rows])
  const shown = useMemo(() => filterRows(result.rows, mode), [result.rows, mode])
  const pos = positionOf(shown, cur.id, cur.pos)
  const row = pos >= 0 ? shown[pos] : null
  const qIndex = row ? assignment.questions.findIndex((x) => x.id === row.id) : -1
  const q = qIndex >= 0 ? assignment.questions[qIndex] : undefined
  const item = items && qIndex >= 0 ? items[qIndex] ?? null : null
  const winterItem = winter?.questions[qIndex]
  const order = q ? shownOrder(q.options.length, item || winterItem ? null : motion?.optionOrder[qIndex]) : []

  const go = (p: number) => { const r = shown[p]; if (r) setCur({ id: r.id, pos: p }) }
  function pickMode(m: FilterMode) {
    const next = filterRows(result.rows, m)
    const at = row ? next.findIndex((r) => r.id === row.id) : -1
    setMode(m)
    setCur(at >= 0 ? { id: next[at].id, pos: at } : { id: next[0]?.id ?? '', pos: 0 })
  }
  function onKey(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.target instanceof HTMLSelectElement || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || pos < 0) return
    if (e.key === 'ArrowRight' && pos < shown.length - 1) { e.preventDefault(); go(pos + 1) }
    else if (e.key === 'ArrowLeft' && pos > 0) { e.preventDefault(); go(pos - 1) }
  }

  // Yeni soruda: hızlı geçişte o soru görünsün, sorunun başı kaydırılmışsa geri gelsin.
  const rowId = row?.id
  useEffect(() => {
    const strip = jumpRef.current
    const on = strip?.querySelector<HTMLElement>('[aria-current="true"]')
    if (strip && on) {
      const s = strip.getBoundingClientRect(), b = on.getBoundingClientRect()
      if (b.left < s.left || b.right > s.right) strip.scrollLeft += b.left - s.left - (s.width - b.width) / 2
    }
    const body = bodyRef.current, card = cardRef.current
    if (body && card) {
      const top = card.getBoundingClientRect().top - body.getBoundingClientRect().top
      if (top < 0) body.scrollTop += top - 8
    }
  }, [rowId, mode])

  const titleId = `res-title-${student.id}`
  const posId = `res-pos-${student.id}`
  const hasRows = result.rows.length > 0
  const noWrong = counts.wrong === 0
  // Başarı işareti yalnız her şey kesinleştiyse: anahtar tam, açık/yarım/boş yok, teslim edilmiş.
  const clean = hasRows && result.status === 'teslim' && result.rows.every(r => r.verdict === 'dogru')
  const first = pos <= 0, last = pos < 0 || pos >= shown.length - 1
  return (
    <dialog ref={ref} className="res-dialog" aria-labelledby={titleId} onKeyDown={onKey}
      onClick={(e) => { if (e.target === ref.current) ref.current?.close() }}>
      <div className="res-dlg-in">
        <header className="res-dlg-head">
          <h2 id={titleId}>{student.display_name}{versionLabel && ` · ${versionLabel}`}</h2>
          <span className="res-dlg-status">{STATUS_TEXT[result.status]}</span>
          <button type="button" className="btn small res-close" onClick={() => ref.current?.close()}>Kapat</button>
        </header>

        <div className="res-dlg-body" ref={bodyRef} tabIndex={0} role="region" aria-label="Cevaplar">
          <p className="res-sum">{rosterLine(result)}{result.stars !== null && <span className="res-stars"> · +{result.stars} yıldız</span>}</p>
          {result.keyMissing && <p className="res-note">Bazı soruların doğru cevabı kayıtlı değil. Onlar doğru ya da yanlış sayılmadı.</p>}
          {!hasRows ? <p className="res-empty">Bu kayıtta soru soru ayrıntı yok.</p> : (
            <>
              {noWrong && (
                <p className={clean ? 'res-good' : 'res-note'}>
                  <b>{clean ? '✓ Yanlışı yok.' : 'Yanlış olarak değerlendirilen soru yok.'}</b>
                  {counts.open > 0 && ` ${counts.open} yazılı yanıt incelenmeyi bekliyor.`}
                  {counts.empty > 0 && ` ${counts.empty} soru boş ya da yarım.`}
                  {result.rows.some(r => r.broken) && ' Bazı yanıtlar okunamadı.'}
                </p>
              )}
              <div className="res-mobile-controls">
                <select className="res-filter-select" aria-label="Soru süzgeci" value={mode} onChange={(e) => pickMode(e.target.value as FilterMode)}>
                  {FILTER_ORDER.map((m) => <option key={m} value={m}>{FILTER_TEXT[m]} ({counts[m]})</option>)}
                </select>
                {shown.length > 1 && (
                  <select className="res-question-select" aria-label="Soruya git" value={pos} onChange={(e) => go(Number(e.target.value))}>
                    {shown.map((r, p) => <option key={r.id} value={p}>Soru {r.no}</option>)}
                  </select>
                )}
              </div>
              <div className="res-filters" role="group" aria-label="Soru süzgeci">
                {FILTER_ORDER.map((m) => (
                  <button key={m} type="button" className="res-chip" aria-pressed={mode === m} onClick={() => pickMode(m)}>
                    {FILTER_TEXT[m]} <b>{counts[m]}</b>
                  </button>
                ))}
              </div>

              {shown.length > 1 && (
                <nav className="res-jump-wrap" aria-label="Hızlı soru geçişi">
                  <ol className="res-jump" ref={jumpRef}>
                    {shown.map((r, p) => (
                      <li key={r.id}>
                        <button type="button" className={'res-jump-btn v-' + r.verdict} aria-current={p === pos ? 'true' : undefined}
                          aria-label={`Soru ${r.no}, ${VERDICT_TEXT[r.verdict]}`} onClick={() => go(p)}>
                          <span aria-hidden="true">{r.no}<small>{VERDICT_MARK[r.verdict]}</small></span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </nav>
              )}

              {!row ? (
                <div className="res-empty res-none">
                  <p>Bu süzgeçte soru yok.</p>
                  <button type="button" className="btn small ghost" onClick={() => pickMode('all')}>Tüm soruları gör</button>
                </div>
              ) : (
                <article ref={cardRef} data-accepted={row.teacherAccepted} className={'res-qcard v-' + row.verdict} aria-labelledby={posId}>
                  <header className="res-qcard-head">
                    <p className="res-qno"><b>Soru {row.no}</b><span> / {result.total}{winterItem && ' · ' + winterItem.subject}</span></p>
                    <span className={'pill ' + row.verdict}>{row.teacherAccepted ? '✓ Öğretmen doğru kabul etti' : row.broken ? 'Yanıt okunamadı' : `${VERDICT_MARK[row.verdict]} ${VERDICT_TEXT[row.verdict]}`}</span>
                  </header>
                  {q ? <QuestionView key={row.id} q={q} row={row} item={item} winter={winterItem} order={order} grade={assignment.grade} />
                    : <p className="q-text big res-rq">{row.text}</p>}
                  <AnswerLines row={row} q={q} item={item} winter={winterItem} order={order} />
                  {row.teacherAccepted && row.feedback && (
                    <p className="hint"><b>Öğrenciye gösterilen açıklama</b> {row.feedback}</p>
                  )}
                </article>
              )}
            </>
          )}
        </div>

        {hasRows && row && (
          <nav className="res-nav" aria-label="Sorular arası geçiş">
            <button type="button" className="btn small ghost" aria-label="Önceki soru" aria-disabled={first} onClick={() => { if (!first) go(pos - 1) }}>
              <Icon name="back" size={20} /><span className="res-nav-txt">Önceki</span>
            </button>
            <p id={posId} className="res-pos" aria-live="polite">
              <b>Soru {row.no}</b> <span>{FILTER_TEXT[mode]} · {pos + 1}/{shown.length}</span>
            </p>
            <button type="button" className="btn small" aria-label="Sonraki soru" aria-disabled={last} onClick={() => { if (!last) go(pos + 1) }}>
              <span className="res-nav-txt">Sonraki</span><Icon name="next" size={20} />
            </button>
          </nav>
        )}
      </div>
    </dialog>
  )
}
