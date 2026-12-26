import { useEffect, useId, useRef, useState } from 'react'
import { Avatar } from '../avatar/Avatar'
import type { IcePrizes, StudentHome } from '../data/types'
import { DEMO_MATES } from './gameData'
import { saveStarRound, type RankRow } from './scores'
import { Cup, PrizeStrip } from './ice/Cup'
import { prizeName } from './ice/prize'
import { IceMatch } from './IceMatch'
import { useIceMatch } from './useIceMatch'
import './starGame.css'
import './iceBackdrop.css'

type Props = {
  me: StudentHome['me']; assignmentId: string; closesAt: string; token: string | null
  closed?: boolean
  checking?: boolean
  icePrizes?: IcePrizes | null
  onDeadlineRejected?: () => void
  onExit: () => void; onSessionExpired: () => void
}

const deadlineLabel = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const formatDeadline = (closesAt: string) => deadlineLabel.format(Date.parse(closesAt))
  .replace(':', '.').replace(/ (\d{2}\.\d{2})$/, ' saat $1')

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

function StarProfile({ row, demo, cups, onClose }: { row: RankRow; demo: boolean; cups: boolean; onClose: () => void }) {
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
      <p>{row.rank}. sıra · En iyi oyun puanı{'\u00a0'}{row.score}</p>
      {cups && prizeName(row.rank) && (
        <p className="star-profile-prize"><Cup rank={row.rank} size={32} />
          {demo ? 'Örnek ödül' : 'Bu sıra kesinleşirse'} · {prizeName(row.rank)}</p>
      )}
    </dialog>
  )
}

function StarRanking({ rows, demo, closesAt, closed, prizes }: {
  rows: RankRow[]; demo: boolean; closesAt: string; closed: boolean; prizes: IcePrizes | null
}) {
  const sameContest = prizes !== null && Date.parse(prizes.closes_at) === Date.parse(closesAt)
  const cups = demo || (!closed && sameContest && prizes.final === false)
  const [profile, setProfile] = useState<RankRow | null>(null)
  const mine = rows.find((row) => row.mine)
  return (
    <div className="star-ranking">
      {demo && <p className="star-muted">Öğretmen denemesi. Profiller örnektir. Puan kaydedilmez, yıldız verilmez.</p>}
      {mine && <p className="star-my-score"><strong>{mine.rank}. sıradasın.</strong> En iyi oyun puanın{'\u00a0'}{mine.score}.</p>}
      {!mine && <p role="status">Sıran şu anda görünmüyor.</p>}
      {cups && (
        <div className="star-prizes">
          <PrizeStrip rank={mine?.rank} />
          {!demo && <p className="star-muted">Ödüller <time dateTime={closesAt}>{formatDeadline(closesAt)}</time>’de kesinleşir.</p>}
          <p className="star-muted">Puanlar eşitse ödül de aynı olur. İki kişi birinci olursa ikisi de altın kupa alır. Sıradaki oyuncu üçüncü olur.</p>
        </div>
      )}
      {!demo && closed && <p role="status" className="star-muted">Bu liste maç sonundaki sıranı gösteriyor. Kesin kupa sonuçlarına ana sayfadan bakabilirsin.</p>}
      {mine && <p className="star-muted">{rows.length > 1
        ? 'Profilini görmek için arkadaşının adına dokun.'
        : 'Şu anda sıralamada yalnız sen varsın.'}</p>}
      {rows.length > 0 && (
        <ol className="star-rows">
          {rows.map((row) => (
            <li key={row.seed} className={`star-row${row.mine ? '' : ' star-peer'}`} data-star-mine={row.mine ? '' : undefined}>
              <span className="star-rank-number">
                {cups && prizeName(row.rank) ? <>
                  <Cup rank={row.rank} size={27} />
                  <span className="ice-prize-sr">{row.rank}. sıra, {prizeName(row.rank)}</span>
                </> : <>{row.rank}.</>}
              </span>
              <div aria-hidden="true" className="star-row-avatar"><StarPortrait row={row} size={42} /></div>
              {row.mine ? <strong>{row.display_name} (sen)</strong> : (
                <button type="button" className="star-profile-button" data-star-profile="" aria-haspopup="dialog"
                  aria-label={row.display_name + ', ' + row.rank + '. sıra, ' + row.score + ' puan. ' +
                    (cups && prizeName(row.rank) ? prizeName(row.rank) + '. ' : '') + 'Profili aç'}
                  onClick={() => setProfile(row)}>{row.display_name}</button>
              )}
              <span>{row.score} puan</span>
              {!row.mine && <span aria-hidden="true" className="star-profile-arrow">›</span>}
            </li>
          ))}
        </ol>
      )}
      {profile && <StarProfile row={profile} demo={demo} cups={cups} onClose={() => setProfile(null)} />}
    </div>
  )
}

export function StarGame(props: Props) {
  // Öğrenci, oturum veya ödev değişince önceki oyunun görünümünü bırak.
  return <StarSession key={JSON.stringify([props.me.id, props.assignmentId, props.token])} {...props} />
}

function StarSession({
  me, assignmentId, closesAt, token, closed: contestClosed = false, checking = false, icePrizes = null,
  onDeadlineRejected, onExit, onSessionExpired,
}: Props) {
  const demo = token === null
  const match = useIceMatch(me.grade, demo)
  const { state, dispatch, score } = match
  const { phase } = state
  const closed = !demo && (contestClosed || state.error === 'SET_KAPALI')
  const [leaving, setLeaving] = useState(false)
  const leave = useRef<HTMLDialogElement>(null)
  const [best, setBest] = useState(0)
  const [rows, setRows] = useState<RankRow[]>([])
  const inflight = useRef<{ state: typeof state; request: Promise<RankRow[]> } | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const title = useId()
  const terminalError = saveMessage(state.error)

  useEffect(() => {
    // Süre bittiğinde kaldırılan tekrar düğmesinin odağını geri al, açık profili bölme.
    if (closed && phase === 'done' && document.activeElement !== document.body) return
    heading.current?.focus()
  }, [phase, closed, match.finishing])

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
      if (reason === 'SET_KAPALI') onDeadlineRejected?.()
      dispatch({ type: 'save-failed', error: reason })
    })
    return () => { mounted = false }
  }, [assignmentId, state, token, onDeadlineRejected, onSessionExpired, dispatch])

  const active = phase === 'warm' || phase === 'playing'
  if (!demo && checking && !closed && phase === 'warm') return (
    <section className="star-game" data-star-phase="checking" aria-label="Buzda Gol">
      <div className="star-panel">
        <p role="status">Oyun süresi kontrol ediliyor…</p>
        <button type="button" className="star-button" onClick={onExit}>Ödev sonucuna dön</button>
      </div>
    </section>
  )
  if (closed && active) return (
    <section className="star-game" data-star-phase="closed" aria-labelledby={title}>
      <div className="star-panel">
        <h2 id={title} ref={heading} tabIndex={-1}>Oyunun süresi doldu</h2>
        <p>Ödevin teslim edildi. Oyun puanı için süre sona erdi.</p>
        <button type="button" className="star-button star-primary" data-star-action="exit" onClick={onExit}>Ödev sonucuna dön</button>
      </div>
    </section>
  )

  const askExit = () => {
    if (phase === 'warm' || phase === 'done' || terminalError || closed) return onExit()
    setLeaving(true)
    leave.current?.showModal()
  }
  const confirm = (
    <dialog className="star-profile" ref={leave} aria-labelledby={title + '-exit'} onClose={() => setLeaving(false)}>
      <h2 id={title + '-exit'}>Oyundan çıkmak istiyor musun?</h2>
      <p>{demo ? 'Bu denemeden çıkınca maç bitecek.' : 'Bu maçın puanı kaydedilmeyecek. Ödevin teslim edildi.'}</p>
      <div className="star-actions">
        <button type="button" className="star-button star-primary" autoFocus onClick={() => leave.current?.close()}>Oyuna dön</button>
        <button type="button" className="star-button" onClick={onExit}>Oyundan çık</button>
      </div>
    </dialog>
  )

  if (active || match.finishing) return (
    <div className="ice-session" data-star-phase={match.finishing ? 'finishing' : phase}>
      {confirm}
      <IceMatch match={match} paused={leaving} onExit={askExit} />
      {!demo && phase === 'warm' && <p className="ice-deadline">Oyunun son günü <time dateTime={closesAt}>{formatDeadline(closesAt)}</time>.</p>}
    </div>
  )

  return (
    <section className="star-game" data-star-phase={phase} aria-labelledby={title}>
      <header className="star-top">
        <p className="star-brand">Buzda Gol</p>
        <button type="button" className="star-button" data-star-action="exit" disabled={phase === 'saving'} onClick={askExit}>Çık</button>
      </header>
      {confirm}
      <div className="star-panel">
        <h2 id={title} ref={heading} tabIndex={-1}>{demo ? 'Örnek oyun sıralaması' : closed ? 'Maç sonundaki sıran' : 'Geçici sınıf sıralaması'}</h2>
        <p className="star-total"><span>Bu maç</span> <b>{score}</b> / 6 <span>puan</span></p>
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
            <StarRanking demo={demo} closesAt={closesAt} closed={closed} prizes={checking ? null : icePrizes} rows={demo ? demoRanking(me, Math.max(score, best)) : rows} />
            {checking && !closed && <p role="status">Oyun süresi kontrol ediliyor…</p>}
            {!closed && !checking && <button type="button" className="star-button star-primary" data-star-action="replay" onClick={() => {
              if (demo) setBest((previous) => Math.max(previous, score))
              setRows([])
              inflight.current = null
              match.replay()
            }}>Yeniden oyna</button>}
          </>
        )}
      </div>
    </section>
  )
}
