import { useEffect, useId, useRef, useState } from 'react'
import type { MangalaGame } from './socialTypes'
import { mangalaResult } from './mangalaStake'
import { computerPit, initialBoard, mangalaMove } from './mangalaRules'
import { useMangalaPlayback, type Position } from './useMangalaPlayback'
import { MangalaBoard } from './MangalaBoard'
import './Mangala.css'

type FriendMatch = {
  game: MangalaGame
  me: string
  opponent: string
  busy: boolean
  error: string
  confirmedPit?: number
  onMove: (pit: number) => void
  onResign: () => void
}

function newMatch(): Position {
  return { board: initialBoard(), version: 0, hostTurn: true, finished: false }
}

function play(position: Position, pit: number): Position {
  const { board, finished, extraTurn, steps } = mangalaMove(position.board, position.hostTurn, pit)
  return { board, finished, steps, version: position.version + 1,
    hostTurn: extraTurn ? position.hostTurn : !position.hostTurn }
}

function localResult(board: number[]) {
  return { title: board[6] === board[13] ? 'Berabere!' : board[6] > board[13] ? 'Kazandın!' : 'Bilgisayar kazandı.', detail: '' }
}

export function Mangala(props: (FriendMatch | { game?: undefined }) & { onClose: () => void }) {
  const online = props.game ? props : null
  const game = online?.game
  const host = !online || online.me === online.game.host
  const opponent = online?.opponent ?? 'Bilgisayar'
  const [local, setLocal] = useState(newMatch)
  const position = game ? {
    board: game.board, version: game.version, hostTurn: game.turn === game.host,
    confirmedPit: online?.confirmedPit, finished: game.status === 'finished', resigned: game.reason === 'resign',
  } : local
  const frame = useMangalaPlayback(position)
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const resignId = useId()
  const [confirmResign, setConfirmResign] = useState(false)
  const confirmPanel = useRef<HTMLDivElement>(null)
  const resignButton = useRef<HTMLButtonElement>(null)
  const resultButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const wasConfirming = useRef(false)
  const [now, setNow] = useState(Date.now)
  const busy = !!online?.busy || !!frame
  const finished = position.finished && !frame
  const remaining = game ? Math.max(0, Math.ceil((Date.parse(game.expires_at) - now) / 60_000)) : null
  const expired = remaining === 0 && !finished
  const confirming = confirmResign && !finished && !expired
  const active = !busy && !finished && !expired && !confirming
  const ownTurn = active && position.hostTurn === host
  const theirTurn = active && !ownTurn
  const result = finished ? online ? mangalaResult(online.game, online.me) : localResult(local.board) : null

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])
  useEffect(() => {
    if (confirming && !wasConfirming.current) {
      confirmPanel.current?.querySelector('button')?.focus({ preventScroll: true })
      confirmPanel.current?.scrollIntoView?.({ block: 'nearest' })
    } else if (finished) resultButton.current?.focus()
    else if (wasConfirming.current && !confirming) (expired || busy ? closeButton : resignButton).current?.focus()
    wasConfirming.current = confirming
  }, [confirming, expired, finished, busy])
  useEffect(() => {
    if (game?.status !== 'playing') return
    const interval = window.setInterval(() => setNow(Date.now()), 10_000)
    return () => window.clearInterval(interval)
  }, [game?.status])
  useEffect(() => {
    if (online || !theirTurn) return
    const timer = window.setTimeout(() => setLocal(play(local, computerPit(local.board))), 680)
    return () => window.clearTimeout(timer)
  }, [online, theirTurn, local])

  function move(pit: number) {
    if (!ownTurn) return
    if (online) online.onMove(pit)
    else setLocal(play(local, pit))
  }

  function restart() {
    setLocal(newMatch())
    closeButton.current?.focus({ preventScroll: true })
  }

  const close = () => dialog.current?.close()
  return (
    <dialog ref={dialog} className="mangala-dialog" aria-labelledby={titleId} onClose={props.onClose}
      onCancel={event => {
        if (confirming) {
          event.preventDefault()
          setConfirmResign(false)
        }
      }}>
      <header className="mangala-header">
        <h2 id={titleId}>Mangala</h2>
        {remaining !== null && remaining > 0 && !position.finished && (
          <span className="mangala-clock" aria-label={`Hamle için kalan süre ${Math.floor(remaining / 60)} saat ${remaining % 60} dakika`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
            {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
          </span>
        )}
        {!online && !finished && <button className="mangala-icon" type="button" aria-label="Baştan oyna"
          title="Baştan oyna" onClick={restart} disabled={!local.version}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10a8.3 8.3 0 1 1 1.6 7M4 4v6h6" /></svg>
        </button>}
        <button className="mangala-icon" type="button" ref={closeButton} autoFocus
          title={online && !finished ? 'Şimdilik kapat' : 'Oyunu kapat'}
          aria-label={online && !finished ? 'Pencereyi kapat, oyun devam etsin' : 'Oyunu kapat'} onClick={close}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </header>

      <div className="mangala-content">
        <div className="mangala-player" data-turn={theirTurn} aria-live="polite">
          <span>{opponent}{theirTurn && ' oynuyor'}</span>
        </div>
        <MangalaBoard board={frame?.board ?? position.board} host={host} enabled={ownTurn} onMove={move}
          flight={frame?.flight ?? null} landed={frame?.landed ?? null} />
        <div className="mangala-bottom">
          {online && !finished && !confirming && (
            <button type="button" className="mangala-action mangala-resign" ref={resignButton}
              disabled={busy || expired} onClick={() => setConfirmResign(true)}>Oyundan vazgeç</button>
          )}
          <div className="mangala-player mangala-you" data-turn={ownTurn} aria-live="polite">
            <span>{ownTurn ? 'Sıra sende!' : 'Sen'}</span>
          </div>
        </div>
        {online?.error && <p className="mangala-error" role="alert">{online.error}</p>}
        {expired && <p role="status">Süre doldu.</p>}
        {result ? (
          <div className="mangala-result">
            <div role="status"><strong>{result.title}</strong>{result.detail && <span>{result.detail}</span>}</div>
            <button type="button" ref={resultButton} className="mangala-action mangala-primary" onClick={online ? close : restart}>
              {online ? 'Kapat' : 'Tekrar oyna'}
            </button>
          </div>
        ) : online && confirming && (
          <div className="mangala-confirm" ref={confirmPanel} role="group" aria-label="Oyundan vazgeçme onayı">
            <p id={resignId}>Vazgeçersen arkadaşın kazanır.{game?.stake === 2 ? ' 2 yıldız kaybedersin.' : ''}</p>
            <div className="mangala-actions">
              <button type="button" className="mangala-action mangala-primary" aria-describedby={resignId} onClick={() => setConfirmResign(false)}>Oynamaya devam et</button>
              <button type="button" className="mangala-action mangala-danger" aria-describedby={resignId} disabled={busy} onClick={online.onResign}>Evet, vazgeç</button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  )
}
