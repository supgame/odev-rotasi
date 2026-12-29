import { useState } from 'react'
import { BoardMark } from './GameNotice'
import { focusGameNotice } from './mangalaFocus'
import { Mangala } from './Mangala'
import { notEnoughMangalaStars } from './mangalaStake'
import type { Social } from './useSocial'
import './MangalaLobby.css'

export function MangalaLobby({ soloOnly, hasClassmates, social, locked, onRefresh }: {
  soloOnly?: boolean; hasClassmates: boolean; social: Social; locked: boolean; onRefresh: () => Promise<void>
}) {
  const [refreshing, setRefreshing] = useState(false)
  const [solo, setSolo] = useState(false)
  const game = social.data?.game
  const active = game && game.status !== 'finished'
  const lowBalance = !!social.data && social.data.stars < 2

  function choose() {
    if (active) return focusGameNotice()
    const target = document.querySelector<HTMLElement>('.home-mates .mate-open')
    target?.scrollIntoView({ block: 'center' })
    target?.focus({ preventScroll: true })
  }

  return <section className="mangala-lobby" aria-labelledby="mangala-title" id="mangala-lobby" tabIndex={-1}>
    <header>
      <BoardMark />
      <h2 id="mangala-title">Mangala</h2>
    </header>
    {!active && lowBalance && <p id="mangala-lobby-balance">{notEnoughMangalaStars}</p>}
    {!soloOnly && social.offline && <p role="status">Arkadaş maçı için bağlantı gerekiyor.</p>}
    <div className="game-actions">
      <button type="button" disabled={locked} aria-haspopup="dialog" onClick={() => setSolo(true)}>Bilgisayarla oyna</button>
      {!soloOnly && (active || hasClassmates) && <button type="button" className="quiet"
        aria-describedby={!active && lowBalance ? 'mangala-lobby-balance' : undefined}
        disabled={locked || (!active && (!social.data || social.offline || lowBalance))}
        onClick={choose}>
        {active ? 'Davete veya oyuna dön' : 'Arkadaş seç'}
      </button>}
      {!soloOnly && !hasClassmates && !active && <button className="quiet" type="button" disabled={locked || refreshing} onClick={async () => {
        setRefreshing(true)
        try { await onRefresh() } finally { setRefreshing(false) }
      }}>{refreshing ? 'Yenileniyor…' : 'Arkadaş listesini yenile'}</button>}
    </div>
    {solo && !locked && <Mangala onClose={() => setSolo(false)} />}
  </section>
}
