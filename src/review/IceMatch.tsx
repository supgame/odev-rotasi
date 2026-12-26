import { useEffect, useState } from 'react'
import { IceRink } from './ice/IceRink'
import type { useIceMatch } from './useIceMatch'

const practice = { text: 'Diski bayraklı kaleye kaydır.', options: ['', '', '⚑'], answer: 2, why: '' }

export function IceMatch({ match, paused, onExit }: {
  match: ReturnType<typeof useIceMatch>
  paused: boolean
  onExit: () => void
}) {
  const { state, score, dispatch, rounds, demo } = match
  const [aimButtons, setAimButtons] = useState(false)
  useEffect(() => { window.scrollTo(0, 0) }, [])
  const round = state.phase === 'warm' ? -1 : state.picks.length - Number(match.finishing)
  const last = round === rounds.length - 1
  const record = (choice: number) => dispatch({ type: 'goal', round, choice, demo })
  return <IceRink key={round} question={round === -1 ? practice : rounds[round]} round={round}
    aimButtons={aimButtons} onAimButtons={setAimButtons}
    score={score} paused={paused} onExit={onExit} onReady={() => dispatch({ type: 'start' })}
    onImpact={last ? choice => { match.setFinishing(true); record(choice) } : undefined}
    onGoal={last ? () => match.setFinishing(false) : record} />
}
