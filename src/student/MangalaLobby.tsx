import { useState } from 'react'
import { BoardMark } from './GameNotice'
import { focusGameNotice } from './mangalaFocus'
import { MangalaPractice } from './MangalaPractice'
import { notEnoughMangalaStars } from './mangalaStake'
import type { Social } from './useSocial'
import './MangalaLobby.css'

export function MangalaLobby({ hasClassmates, social, locked, onRefresh }: {
  hasClassmates: boolean; social: Social; locked: boolean; onRefresh: () => Promise<void>
}) {
  const [refreshing, setRefreshing] = useState(false)
  const [practice, setPractice] = useState(false)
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
      <div>
        <h2 id="mangala-title">Mangala</h2>
        <p>Arkadaşınla oynarken kazanırsan 2 yıldız alırsın, kaybedersen 2 yıldız verirsin. Tek kişilik antrenman ücretsiz.</p>
      </div>
    </header>
    {!active && lowBalance && <p id="mangala-lobby-balance">{notEnoughMangalaStars}</p>}
    {social.offline && <p role="status">Bağlantı kesildi. Arkadaşınla oynamak için yeniden bağlanmayı bekle.</p>}
    <div className="game-actions">
      {(active || hasClassmates) && <button type="button"
        aria-describedby={!active && lowBalance ? 'mangala-lobby-balance' : undefined}
        disabled={locked || (!active && (!social.data || social.offline || lowBalance))}
        onClick={choose}>
        {active ? 'Davete veya oyuna dön' : 'Arkadaş seç'}
      </button>}
      {!hasClassmates && !active && <button className="quiet" type="button" disabled={locked || refreshing} onClick={async () => {
        setRefreshing(true)
        try { await onRefresh() } finally { setRefreshing(false) }
      }}>{refreshing ? 'Yenileniyor…' : 'Arkadaş listesini yenile'}</button>}
      <button type="button" className="quiet" disabled={locked} aria-haspopup="dialog" onClick={() => setPractice(true)}>Tek kişilik antrenman</button>
    </div>
    {practice && !locked && <MangalaPractice onClose={() => setPractice(false)} />}
  </section>
}
