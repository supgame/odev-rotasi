import bank from './starRounds.json' with { type: 'json' }

export type StarQuestion = {
  text: string
  options: readonly string[]
  answer: number
  why: string
  weather?: readonly ('sun' | 'cloud' | 'rain' | 'snow')[]
}

type Pack = { grade: 3 | 4; draw: number[][] }
type QuestionGroup = StarQuestion & { variants: StarQuestion[] }
type Random = () => number

// Sadece sahadaki kale sırası değişir. Sunucu her zaman özgün seçimi alır.
export type IceRound = StarQuestion & { original: number[] }
export type IceDeck = { rounds: IceRound[]; rest: Pack }

function shuffled(count: number, random: Random) {
  const order = Array.from({ length: count }, (_, i) => i)
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const previous = order[j]
    order[j] = order[i]
    order[i] = previous
  }
  return order
}

/** Her beceri kendi sırasını korur. Sekiz maç boyunca o becerinin örneği değişir. */
export function drawIceDeck(grade: 3 | 4, last?: Pack, random: Random = Math.random): IceDeck {
  const groups = bank[grade] as QuestionGroup[]
  const rest: Pack = { grade, draw: [] }
  const rounds: IceRound[] = []
  for (const [index, group] of groups.entries()) {
    const draw = last?.grade === grade ? last.draw[index] : undefined
    const numbers = draw?.length ? draw : shuffled(group.variants.length + 1, random)
    rest.draw.push(numbers.slice(1))
    const q = numbers[0] ? group.variants[numbers[0] - 1] : group
    const original = shuffled(q.options.length, random)
    let answer = original.indexOf(q.answer)
    // Aynı noktaya üst üste üç kez atmak üst üste üç gol getirmesin.
    if (index >= 2 && rounds[index - 1].answer === answer && rounds[index - 2].answer === answer) {
      const next = (answer + 1 + Math.floor(random() * (original.length - 1))) % original.length
      original[answer] = original[next]
      original[next] = q.answer
      answer = next
    }
    rounds.push({ text: q.text, why: q.why, weather: q.weather, options: original.map(n => q.options[n]), original, answer })
  }
  return { rounds, rest }
}

export const initialStarState: {
  phase: 'warm' | 'playing' | 'saving' | 'save-error' | 'done'
  picks: number[]
  error: string
} = { phase: 'warm', picks: [], error: '' }

type StarState = typeof initialStarState
export type StarEvent =
  | { type: 'start' | 'saved' | 'retry-save' | 'replay' }
  | { type: 'goal'; round: number; choice: number; demo: boolean }
  | { type: 'save-failed'; error: string }

export function starScore(picks: readonly number[], questions: readonly IceRound[]): number {
  return picks.filter((answer, i) => {
    const q = questions[i]
    return q && answer === q.original[q.answer]
  }).length
}

export function starReducer(questions: readonly IceRound[], state: StarState, event: StarEvent): StarState {
  switch (event.type) {
    case 'start':
      return state.phase === 'warm' ? { ...state, phase: 'playing' } : state
    case 'goal': {
      if (state.phase !== 'playing' || state.picks.length !== event.round || !Number.isInteger(event.choice)) return state
      const choice = questions[event.round]?.original[event.choice]
      if (choice === undefined) return state
      const picks = [...state.picks, choice]
      const phase = picks.length < questions.length ? 'playing' : event.demo ? 'done' : 'saving'
      return { ...state, phase, picks }
    }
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
