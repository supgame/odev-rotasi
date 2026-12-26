import { useEffect, useId, useReducer, useRef, useState } from 'react'
import { Avatar } from '../avatar/Avatar'
import type { StudentHome } from '../data/types'
import { DEMO_MATES } from './gameData'
import { saveStarRound, type RankRow } from './scores'
import starRounds from './starRounds.json'
import { initialStarState, starReducer, starRound, starScore } from './starState'
import { useGameClosing } from './useGameClosing'
import './starGame.css'

type Props = { me: StudentHome['me']; assignmentId: string; closesAt: string; token: string | null; onExit: () => void; onSessionExpired: () => void }

function demoRanking(me: Props['me'], best: number): RankRow[] {
  const rows: RankRow[] = [
    { rank: 0, score: best, mine: true, display_name: me.display_name, animal: me.animal, equipped: me.equipped, gender: me.gender, seed: me.id },
    ...DEMO_MATES.map((mate, index) => ({
      rank: 0, score: [6, 5, 4, 2][index], mine: false, display_name: mate.name, animal: mate.animal, equipped: mate.equipped, seed: mate.seed,
    })),
  ]
  rows.sort((a, b) => b.score - a.score)
  return rows.map((row) => ({ ...row, rank: rows.findIndex((other) => other.score === row.score) + 1 }))
}

function saveMessage(reason: string) {
  switch (reason) {
    case 'SET_KAPALI':
      return 'Ödevin süresi doldu. Bu turun puanı sıralamaya eklenemedi.'
    case 'TESLIM_YOK':
      return 'Sıralamaya girmek için önce ödevini teslim et.'
    case 'OYUN_YOK':
    case 'CEVAP_GECERSIZ':
      return 'Bu oyunun puanı sıralamaya eklenemedi.'
    default:
      return null
  }
}

function StarPortrait({ row, size }: { row: RankRow; size: number }) {
  return <Avatar animal={row.animal} equipped={row.equipped} seed={row.seed} gender={row.gender} size={size} alive={false} />
}

function StarProfile({ row, demo, onClose }: { row: RankRow; demo: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])
  return (
    <dialog ref={dialog} className="star-profile" aria-labelledby={title} onClose={onClose}>
      <header className="star-top">
        <h2 id={title}>{row.display_name}</h2>
        <button type="button" className="star-button" autoFocus onClick={() => dialog.current?.close()}>Kapat</button>
      </header>
      {demo && <p className="star-muted">Örnek oyuncu profili</p>}
      <div aria-hidden="true" className="star-profile-avatar"><StarPortrait row={row} size={140} /></div>
      <p>{row.rank}. sıra · En iyi oyun puanı {row.score}</p>
    </dialog>
  )
}

function StarRanking({ rows, demo }: { rows: RankRow[]; demo: boolean }) {
  const [profile, setProfile] = useState<RankRow | null>(null)
  const mine = rows.find((row) => row.mine)
  return (
    <div className="star-ranking">
      {demo && <p className="star-muted">Öğretmen denemesi. Sıralama ve arkadaş profilleri örnektir, puan kaydedilmez.</p>}
      {mine && <p className="star-my-score"><strong>{mine.rank}. sıradasın.</strong> En iyi oyun puanın {mine.score}.</p>}
      {!mine && <p role="status">Sıran şu anda görünmüyor.</p>}
      {mine && <p className="star-muted">{rows.length > 1
        ? 'Profilini görmek için arkadaşının adına dokun.'
        : 'Şu anda sıralamada yalnız sen varsın.'}</p>}
      {rows.length > 0 && (
        <ol className="star-rows">
          {rows.map((row) => (
            <li key={row.seed} className={`star-row${row.mine ? '' : ' star-peer'}`} data-star-mine={row.mine ? '' : undefined}>
              <span className="star-rank-number">{row.rank}.</span>
              <div aria-hidden="true" className="star-row-avatar"><StarPortrait row={row} size={42} /></div>
              {row.mine ? <strong>{row.display_name} (sen)</strong> : (
                <button type="button" className="star-profile-button" data-star-profile="" aria-haspopup="dialog"
                  aria-label={`${row.display_name}, ${row.rank}. sıra, ${row.score} puan. Profili aç`}
                  onClick={() => setProfile(row)}>{row.display_name}</button>
              )}
              <span>{row.score} puan</span>
              {!row.mine && <span aria-hidden="true" className="star-profile-arrow">›</span>}
            </li>
          ))}
        </ol>
      )}
      {profile && <StarProfile row={profile} demo={demo} onClose={() => setProfile(null)} />}
    </div>
  )
}

const punctuationNames: Record<string, string> = { '.': 'nokta', '!': 'ünlem', '?': 'soru işareti' }

function StarText({ text }: { text: string }) {
  const spoken = /^[.!? ]+(?:ve [.!? ]+)?$/.test(text)
    ? text.replace(/[.!?]/g, (mark) => punctuationNames[mark])
    : text.replaceAll('□', ' boşluk ').replaceAll('☁', ' bulut simgesi ')
      .replaceAll('❄', ' kar simgesi ').replaceAll('☂', ' yağmur simgesi ').replaceAll(' | ', ', ')
  if (/^[☁❄☂ |]+$/.test(text)) return (
    <><span aria-hidden="true" className="star-weather">{text.split(' | ').map(group => (
      <span key={group}>{[...group].join(' ')}</span>
    ))}</span><span className="star-reader">{spoken}</span></>
  )
  if (spoken === text) return text
  return <><span aria-hidden="true">{text}</span><span className="star-reader">{spoken}</span></>
}

function StarTrack({ warm, round, still, onHit, onToggle }: {
  warm: boolean; round: number; still: boolean; onHit: () => void; onToggle: () => void
}) {
  const [missed, setMissed] = useState(false)
  return (
    <>
      <p>Yıldıza dokun. Klavyede Tab ile yıldıza gel, Enter ya da boşluk tuşuna bas.</p>
      <div className={`star-track${still ? ' star-still' : ''}${round % 2 ? ' star-reverse' : ''}`} onClick={(event) => {
        if (event.target === event.currentTarget) setMissed(true)
      }}>
        <div className="star-track-sky" aria-hidden="true" />
        <button type="button" className="star-target" data-star-action="hit"
          aria-label={warm ? 'Isınma yıldızını yakala' : 'Turun yıldızını yakala'} onClick={onHit}>
          <span aria-hidden="true">★</span>
        </button>
      </div>
      <button type="button" className="star-button" data-star-action="motion" onClick={() => { setMissed(false); onToggle() }}>
        {still ? 'Yıldızı hareket ettir' : 'Yıldızı durdur'}
      </button>
      <p className="star-track-hint" role="status">{missed ? 'Yıldızın dışına dokundun. Bir daha dene.' : 'Acele etmene gerek yok.'}</p>
    </>
  )
}

export function StarGame(props: Props) {
  // Öğrenci, oturum veya ödev değişince önceki oyunun görünümünü bırak.
  return <StarSession key={JSON.stringify([props.me.id, props.assignmentId, props.token])} {...props} />
}

function StarSession({ me, assignmentId, closesAt, token, onExit, onSessionExpired }: Props) {
  const questions = starRounds[me.grade]
  const [state, dispatch] = useReducer((current: typeof initialStarState, event: Parameters<typeof starReducer>[2]) =>
    starReducer(questions, current, event), initialStarState)
  const { phase, picks } = state
  const round = starRound(state)
  const question = questions[round]
  const score = starScore(picks, questions)
  const demo = token === null
  const closed = useGameClosing(demo ? undefined : closesAt)
  const last = questions.at(-1)!
  const lastCorrect = picks.at(-1) === last.answer
  const leave = useRef<HTMLDialogElement>(null)
  const [best, setBest] = useState(0)
  const [rows, setRows] = useState<RankRow[]>([])
  const [still, setStill] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const inflight = useRef<{ state: typeof state; request: Promise<RankRow[]> } | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const feedback = useRef<HTMLDivElement>(null)
  const title = useId()
  const terminalError = saveMessage(state.error)

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const adapt = (event: MediaQueryListEvent) => setStill(event.matches)
    preference.addEventListener('change', adapt)
    return () => preference.removeEventListener('change', adapt)
  }, [])

  useEffect(() => {
    // Süre bittiğinde kaldırılan tekrar düğmesinin odağını geri al, açık profili bölme.
    if (closed && phase === 'done' && document.activeElement !== document.body) return
    (phase === 'feedback' && !closed ? feedback : heading).current?.focus()
  }, [phase, closed])

  useEffect(() => {
    if (state.phase !== 'saving' || token === null) return
    // React etkiyi tekrar kurduğunda aynı isteği kullan.
    if (inflight.current?.state !== state) inflight.current = { state, request: saveStarRound(token, assignmentId, state.picks) }
    let mounted = true
    inflight.current.request.then((saved) => {
      if (!mounted) return
      if (!saved.some((row) => row.mine)) {
        dispatch({ type: 'save-failed', error: '' })
        return
      }
      setRows(saved)
      dispatch({ type: 'saved' })
    }, (error: unknown) => {
      if (!mounted) return
      const reason = error instanceof Error ? error.message : ''
      if (reason === 'OTURUM_YOK') { onSessionExpired(); return }
      dispatch({ type: 'save-failed', error: reason })
    })
    return () => { mounted = false }
  }, [assignmentId, state, token, onSessionExpired])

  const warm = phase === 'warm-ready' || phase === 'warm-catch' || phase === 'warm-hit'
  const track = phase === 'warm-catch' || phase === 'catch'
  const answering = phase === 'question' || phase === 'feedback'
  const results = phase === 'saving' || phase === 'save-error' || phase === 'done'
  const right = phase === 'feedback' && picks[round] === question.answer
  const needsConfirmation = !closed && !warm && phase !== 'done' && !terminalError
  if (closed && !results) return (
    <section className="star-game" data-star-phase="closed" aria-labelledby={title}>
      <div className="star-panel">
        <h2 id={title} ref={heading} tabIndex={-1}>Oyunun süresi doldu</h2>
        <p>Ödevin teslim edildi. Oyun puanı için süre sona erdi.</p>
        <button type="button" className="star-button star-primary" data-star-action="exit" onClick={onExit}>Ödev sonucuna dön</button>
      </div>
    </section>
  )

  return (
    <section className="star-game" data-star-phase={phase} aria-labelledby={title}>
      <header className="star-top">
        <p className="star-brand"><span aria-hidden="true">✦</span> Yıldızı Yakala</p>
        <button type="button" className="star-button" data-star-action="exit" disabled={phase === 'saving'}
          onClick={() => needsConfirmation ? leave.current?.showModal() : onExit()}>Çık</button>
      </header>
      <dialog className="star-profile" ref={leave} aria-labelledby={title + '-exit'}>
        <h2 id={title + '-exit'}>Oyundan çıkmak istiyor musun?</h2>
        <p>Bu oyunun puanı kaydedilmeyecek. Ödevin teslim edildi.</p>
        <div className="star-actions">
          <button type="button" className="star-button star-primary" autoFocus onClick={() => leave.current?.close()}>Oyuna dön</button>
          <button type="button" className="star-button" onClick={onExit}>Oyundan çık</button>
        </div>
      </dialog>
      <div className="star-panel">
        {!demo && !results && <p className="star-muted">Oyunun son günü <time dateTime={closesAt}>{new Intl.DateTimeFormat('tr-TR', {
          timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        }).format(new Date(closesAt)).replace(':', '.').replace(/ (\d{2}\.\d{2})$/, ' saat $1')}</time></p>}
        {warm && <p className="star-kicker">Puansız ısınma</p>}
        {(phase === 'catch' || answering) && (
          <div className="star-tally">
            <span>Tur {round + 1} / {questions.length}</span><span>{score} puan</span>
          </div>
        )}
        {warm && <h2 id={title} ref={heading} tabIndex={-1}>{phase === 'warm-hit' ? 'Yıldızı yakaladın!' : 'Yıldızı yakalamayı dene'}</h2>}
        {phase === 'warm-ready' && (
          <>
            <p>Isınmada yıldızı yakala. Hazır olduğunda altı turluk oyun başlayacak.</p>
            <button type="button" className="star-button star-primary" data-star-action="warm-start"
              onClick={() => dispatch({ type: 'warm-start' })}>Isınmayı başlat</button>
          </>
        )}
        {phase === 'warm-hit' && (
          <div className="star-actions">
            <button type="button" className="star-button star-primary" data-star-action="ready" onClick={() => dispatch({ type: 'start' })}>Hazırım</button>
            <button type="button" className="star-button" data-star-action="warm-start" onClick={() => dispatch({ type: 'warm-start' })}>Bir daha dene</button>
          </div>
        )}
        {phase === 'catch' && <h2 id={title} ref={heading} tabIndex={-1}>Soruyu açmak için yıldızı yakala</h2>}
        {track && <StarTrack key={`${phase}-${round}`} warm={warm} round={round} still={still}
          onHit={() => dispatch({ type: 'hit', phase, round })} onToggle={() => setStill((value) => !value)} />}
        {answering && (
          <>
            <h2 id={title} ref={heading} tabIndex={-1} className="star-prompt"><StarText text={question.text} /></h2>
            <ul className="star-choices">
              {question.options.map((option, choice) => {
                const correct = phase === 'feedback' && choice === question.answer
                const incorrect = phase === 'feedback' && choice === picks[round] && !right
                return (
                  <li key={choice}>
                    <button type="button" className="star-choice" data-star-choice={choice} disabled={phase === 'feedback'}
                      data-answer={correct ? 'correct' : incorrect ? 'incorrect' : undefined}
                      onClick={() => dispatch({ type: 'pick', round, choice, demo })}>
                      <span className="star-choice-letter" aria-hidden="true">{['A', 'B', 'C', 'D'][choice]}</span>
                      <span><StarText text={option} /></span>
                      {correct && <span className="star-choice-mark">Doğru</span>}
                      {incorrect && <span className="star-choice-mark">Seçimin</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
            {phase === 'feedback' && (
              <>
                <div className="star-feedback" tabIndex={-1} ref={feedback} data-correct={right}>
                  <p><strong>{right ? 'Doğru, 1 puan!' : <>Doğru cevap <StarText text={question.options[question.answer]} /></>}</strong></p>
                  <p>{question.why}</p>
                </div>
                <button type="button" className="star-button star-primary" data-star-action="next"
                  onClick={() => dispatch({ type: 'next', round })}>
                  Sonraki tur
                </button>
              </>
            )}
          </>
        )}
        {results && (
          <>
            <h2 id={title} ref={heading} tabIndex={-1}>{demo ? 'Örnek oyun sıralaması' : 'Oyun sıralaması'}</h2>
            <p className="star-total"><b>{score}</b> / {questions.length} <span>oyun puanı</span></p>
            <div className="star-feedback" data-correct={lastCorrect}>
              <p><strong>{lastCorrect ? 'Son soruyu doğru bildin!' : <>Son sorunun doğru cevabı <StarText text={last.options[last.answer]} /></>}</strong></p>
              <p>{last.why}</p>
            </div>
            {phase === 'saving' && <p role="status">Puanın kaydediliyor…</p>}
            {phase === 'save-error' && (
              <>
                <p className="star-feedback" role="alert">{terminalError ?? (closed ? 'Puan kaydı süresi doldu.' : 'Puanın kaydedilemedi. Bağlantını kontrol edip yeniden dene.')}</p>
                {!closed && !terminalError && <button type="button" className="star-button star-primary" data-star-action="retry-save"
                  onClick={() => dispatch({ type: 'retry-save' })}>Tekrar kaydet</button>}
              </>
            )}
            {phase === 'done' && (
              <>
                <StarRanking demo={demo} rows={demo ? demoRanking(me, Math.max(score, best)) : rows} />
                {!closed && <button type="button" className="star-button star-primary" data-star-action="replay" onClick={() => {
                  if (demo) setBest((previous) => Math.max(previous, score))
                  setRows([])
                  inflight.current = null
                  dispatch({ type: 'replay' })
                }}>Yeniden oyna</button>}
              </>
            )}
          </>
        )}
      </div>
    </section>
  )
}
