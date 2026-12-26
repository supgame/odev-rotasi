import { useReducer, useState } from 'react'
import { drawIceDeck, initialStarState, starReducer, starScore } from './starState'
import type { StarEvent } from './starState'

// Canlı ödev ve internetsiz deneme aynı hareketi, örnekleri ve tur akışını kullanır.
export function useIceMatch(grade: 3 | 4, demo: boolean) {
  const [deck, setDeck] = useState(() => drawIceDeck(grade))
  const [state, dispatch] = useReducer(
    (s: typeof initialStarState, event: StarEvent) => starReducer(deck.rounds, s, event),
    initialStarState,
  )
  // Son gol çizgiyi geçince kayda başla. Kaleciyi ve geri bildirimi bu sırada ekranda tut.
  const [finishing, setFinishing] = useState(false)
  const score = starScore(state.picks, deck.rounds)
  const replay = () => {
    if (state.phase !== 'done') return
    setDeck(drawIceDeck(grade, deck.rest))
    dispatch({ type: 'replay' })
  }
  return { state, score, dispatch, rounds: deck.rounds, replay, demo, finishing, setFinishing }
}
