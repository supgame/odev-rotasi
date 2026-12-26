export type StarQuestion = { text: string; options: readonly string[]; answer: number; why: string }

export type StarPhase = 'warm-ready' | 'warm-catch' | 'warm-hit' | 'catch' | 'question' | 'feedback' | 'saving' | 'save-error' | 'done'

type StarState = {
  phase: StarPhase
  picks: number[]
  error: string
}

type StarEvent =
  | { type: 'warm-start' | 'start' | 'saved' | 'retry-save' | 'replay' }
  | { type: 'hit'; phase: 'warm-catch' | 'catch'; round: number }
  | { type: 'pick'; round: number; choice: number; demo: boolean }
  | { type: 'next'; round: number }
  | { type: 'save-failed'; error: string }

export const initialStarState: StarState = { phase: 'warm-ready', picks: [], error: '' }

// Dönüt gösterilirken son cevap seçimlere eklenmiş durumdadır.
export function starRound(state: StarState): number {
  return state.picks.length - Number(state.phase === 'feedback')
}

export function starScore(picks: readonly number[], questions: readonly StarQuestion[]): number {
  return picks.filter((answer, round) => answer === questions[round]?.answer).length
}

export function starReducer(questions: readonly StarQuestion[], state: StarState, event: StarEvent): StarState {
  switch (event.type) {
    case 'warm-start':
      return state.phase === 'warm-ready' || state.phase === 'warm-hit' ? { ...state, phase: 'warm-catch' } : state
    case 'hit':
      if (state.phase !== event.phase || starRound(state) !== event.round) return state
      return { ...state, phase: event.phase === 'warm-catch' ? 'warm-hit' : 'question' }
    case 'start':
      return state.phase === 'warm-hit' ? { ...state, phase: 'catch' } : state
    case 'pick': {
      if (state.phase !== 'question' || starRound(state) !== event.round || !questions[event.round]?.options[event.choice]) return state
      const picks = [...state.picks, event.choice]
      // Son yanıtın kendisi oyunu tamamlar. Puanın kaydı bir sonraki tıklamaya bağlı değildir.
      const phase = picks.length < questions.length ? 'feedback' : event.demo ? 'done' : 'saving'
      return { ...state, phase, picks }
    }
    case 'next':
      if (state.phase !== 'feedback' || starRound(state) !== event.round) return state
      return { ...state, phase: 'catch' }
    case 'saved':
      return state.phase === 'saving' ? { ...state, phase: 'done' } : state
    case 'save-failed':
      return state.phase === 'saving' ? { ...state, phase: 'save-error', error: event.error } : state
    case 'retry-save':
      return state.phase === 'save-error' ? { ...state, phase: 'saving', error: '' } : state
    case 'replay':
      return state.phase === 'done' ? initialStarState : state
  }
}
