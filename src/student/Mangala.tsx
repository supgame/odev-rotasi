import { useEffect, useId, useRef, useState } from 'react'
import type { MangalaGame } from './socialTypes'
import { heldMangalaStars, legacyMangalaGame, mangalaResult } from './mangalaStake'
import './Mangala.css'

type MangalaProps = {
  game: MangalaGame
  me: string
  opponent: string
  busy: boolean
  error: string
  onMove: (pit: number) => void
  onResign: () => void
  onClose: () => void
}

export function Stones({ count, store = false }: { count: number; store?: boolean }) {
  const shown = Math.min(count, store ? 20 : 12)
  return (
    <span className="mangala-stones" aria-hidden="true" data-dense={shown > 6}>
      <span className="mangala-pebbles">
        {Array.from({ length: shown }, (_, index) => <i className="mangala-pebble" key={index} />)}
      </span>
      {count > shown && <span className="mangala-extra">+{count - shown}</span>}
    </span>
  )
}

function timeRemaining(expiresAt: string, now: number) {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 60_000))
}

export function Mangala({ game, me, opponent, busy, error, onMove, onResign, onClose }: MangalaProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const statusId = useId()
  const resignId = useId()
  const [confirmResign, setConfirmResign] = useState(false)
  const confirmPanel = useRef<HTMLDivElement>(null)
  const resignButton = useRef<HTMLButtonElement>(null)
  const resultButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const wasConfirming = useRef(false)
  const [now, setNow] = useState(Date.now)
  const previous = useRef({ id: game.id, version: game.version, board: [...game.board] })
  const [changed, setChanged] = useState<number[]>([])
  const ownPits = me === game.host ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12]
  const opponentPits = me === game.host ? [12, 11, 10, 9, 8, 7] : [5, 4, 3, 2, 1, 0]
  const ownStore = me === game.host ? 6 : 13
  const opponentStore = me === game.host ? 13 : 6
  const finished = game.status === 'finished'
  const starsAtStake = game.stake === 2
  const remaining = timeRemaining(game.expires_at, now)
  const expired = remaining === 0
  const confirming = confirmResign && !finished && !expired
  const ownTurn = game.status === 'playing' && game.turn === me && !expired
  const hours = Math.floor(remaining / 60)
  const minutes = remaining % 60
  const timerText = `${hours ? `${hours} sa ` : ''}${minutes || !hours ? `${minutes} dk` : ''}`.trim()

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
    if (game.status !== 'playing') return
    const interval = window.setInterval(() => setNow(Date.now()), 10_000)
    return () => window.clearInterval(interval)
  }, [game.status])
  useEffect(() => {
    const last = previous.current
    if (last.id === game.id && last.version !== game.version) {
      setChanged(game.board.flatMap((count, index) => count !== last.board[index] ? [index] : []))
    } else if (last.id !== game.id) {
      setChanged([])
    }
    previous.current = { id: game.id, version: game.version, board: [...game.board] }
  }, [game.id, game.version, game.board])

  let status = ownTurn ? 'Sıra sende!' : `${opponent} oynuyor.`
  let instruction = ownTurn ? 'Alt sırada taş olan bir kuyuya dokun.' : 'Arkadaşının hamlesini bekle.'
  if (busy && !finished) {
    status = 'Hamle işleniyor…'
    instruction = 'Biraz bekle.'
  }
  if (expired && !finished) {
    status = 'Oyun süresi doldu.'
    instruction = '24 saattir hamle görünmüyor. Son durumu kontrol ediyoruz.'
  }
  if (finished) {
    const result = mangalaResult(game, me)
    status = result.title
    instruction = result.detail
  }

  function pit(index: number, place: number, own: boolean) {
    const count = game.board[index]
    const enabled = own && ownTurn && !busy && !confirming && count > 0
    return (
      <button
        key={index}
        type="button"
        className={`mangala-well ${own ? 'mangala-own' : 'mangala-opponent'}`}
        data-changed={changed.includes(index)}
        data-active={enabled}
        aria-label={`${own ? place + '. kuyun' : 'Arkadaşının ' + place + '. kuyusu'}, ${count} taş`}
        aria-disabled={!enabled}
        disabled={!enabled}
        onClick={() => onMove(index)}
      >
        <span className="mangala-count">{count}</span>
        <Stones count={count} />
      </button>
    )
  }

  function store(index: number, own: boolean) {
    const count = game.board[index]
    return (
      <div
        className={`mangala-store ${own ? 'mangala-own' : 'mangala-opponent'}`}
        data-changed={changed.includes(index)}
        role="group"
        aria-label={`${own ? 'Hazinen' : 'Arkadaşının hazinesi'}, ${count} taş`}
      >
        <span className="mangala-store-label">Hazine</span>
        <span className="mangala-count">{count}</span>
        <Stones count={count} store />
      </div>
    )
  }

  return (
    <dialog
      ref={dialog}
      className="mangala-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={event => {
        if (confirming) {
          event.preventDefault()
          setConfirmResign(false)
        }
      }}
    >
      <header className="mangala-header">
        <h2 id={titleId}><span aria-hidden="true" className="mangala-emblem"><i /><i /><i /></span>Mangala</h2>
        <button type="button" className="mangala-close" ref={closeButton} aria-label={finished ? 'Oyunu kapat' : 'Pencereyi kapat, oyun devam etsin'} autoFocus onClick={() => dialog.current?.close()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </header>

      <div className="mangala-content">
        <div className="mangala-status" data-own-turn={ownTurn} data-finished={finished}>
          <div role="status" aria-live="polite" id={statusId} className="mangala-status-copy">
            <strong>{status}</strong>
            {instruction && <span>{instruction}</span>}
            {!finished && !expired && <span>{starsAtStake ? heldMangalaStars : legacyMangalaGame}</span>}
          </div>
          {!finished && !expired && Number.isFinite(remaining) && <div className="mangala-clock" aria-label={`Hamle için kalan süre ${hours} saat ${minutes} dakika`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></svg>
            <span>{timerText}</span>
          </div>}
        </div>

        <div className="mangala-player mangala-player-opponent" data-turn={!finished && !expired && game.turn !== me}>
          <span className="mangala-player-name"><i aria-hidden="true" />{opponent}</span>
          <span className="mangala-player-score">Hazine <b>{game.board[opponentStore]}</b></span>
        </div>
        <section className="mangala-board" aria-label="Mangala tahtası" aria-describedby={statusId}>
          {store(opponentStore, false)}
          <div className="mangala-pit-row mangala-upper">
            {opponentPits.map((index, place) => pit(index, 6 - place, false))}
          </div>
          <div className="mangala-direction" aria-hidden="true">
            <span className="mangala-direction-opponent">←</span>
            <span>Üst sıra sola · Alt sıra sağa</span>
            <span className="mangala-direction-own">→</span>
          </div>
          <div className="mangala-pit-row mangala-lower">
            {ownPits.map((index, place) => pit(index, place + 1, true))}
          </div>
          {store(ownStore, true)}
        </section>
        <div className="mangala-player mangala-player-own" data-turn={ownTurn}>
          <span className="mangala-player-name"><i aria-hidden="true" />Sen</span>
          <span className="mangala-player-score">Hazine <b>{game.board[ownStore]}</b></span>
        </div>
        <p className="mangala-board-note" role="status">
          {changed.length > 0 ? <><span className="mangala-changed-key" aria-hidden="true" />Işıklı kuyular son hamlede değişti.</> : <>Alt sıra ve <span className="mg-wide">sağdaki</span><span className="mg-small">alttaki</span> hazine senin.</>}
        </p>
        {error && <p className="mangala-error" role="alert">{error}</p>}

        <details className="mangala-rules">
          <summary>Nasıl oynanır?</summary>
          <p>Amacın hazinende arkadaşından daha çok taş biriktirmek. Oyuna kimin başlayacağı rastgele seçilir.</p>
          <ol>
            <li>Sıra sendeyken kendi kuyularından birini seç. Tek taş varsa sonraki kuyuya bırak. Birden fazla taş varsa birini seçtiğin kuyuya bırak ve kalanları birer birer dağıt. Alt sırada sağa, üst sırada sola doğru ilerle.</li>
            <li>Kendi hazinene taş bırak, arkadaşının hazinesini atla. Son taş kendi hazinene gelirse tekrar oyna.</li>
            <li>Son taş, arkadaşının kuyusundaki taş sayısını çift yaparsa o kuyudaki bütün taşları hazinene al.</li>
            <li>Son taş kendi boş kuyuna düşer ve karşı kuyuda taş varsa hem son taşı hem karşı kuyudaki taşları hazinene al.</li>
            <li>Tüm kuyularını ilk boşaltan oyuncu, arkadaşının kalan taşlarını da kendi hazinesine alır. En çok taşı olan kazanır. Taş sayıları eşitse oyun berabere biter.</li>
          </ol>
          <p>24 saat boyunca hiçbir hamle yapılmazsa oyun kapanır{starsAtStake ? ' ve ayrılan yıldızlar geri döner' : ''}. Pencereyi kapatsan da oyun devam eder.</p>
        </details>
        {finished ? <button type="button" ref={resultButton} className="mangala-action mangala-primary" onClick={() => dialog.current?.close()}>Kapat</button> : confirming ? (
          <div className="mangala-confirm" ref={confirmPanel} role="group" aria-label="Oyundan vazgeçme onayı">
            <p id={resignId}><strong>Oyundan vazgeçmek istiyor musun?</strong> Arkadaşın kazanır.{starsAtStake ? ' 2 yıldız kaybedersin.' : ''}</p>
            <div className="mangala-actions">
              <button type="button" className="mangala-action mangala-primary" aria-describedby={resignId} onClick={() => setConfirmResign(false)}>Oynamaya devam et</button>
              <button type="button" className="mangala-action mangala-danger" aria-describedby={resignId} disabled={busy} onClick={onResign}>Evet, vazgeç</button>
            </div>
          </div>
        ) : (
          <footer className="mangala-actions">
            <button type="button" className="mangala-action" onClick={() => dialog.current?.close()}>Şimdilik kapat</button>
            <button type="button" className="mangala-action mangala-resign" ref={resignButton} disabled={busy || expired} onClick={() => setConfirmResign(true)}>Oyundan vazgeç</button>
          </footer>
        )}
      </div>
    </dialog>
  )
}
