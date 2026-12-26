import { initialBoard, mangalaMove } from '../data/demoSocial'

export type PracticeRound = {
  goal: 'practice' | 'store' | 'even' | 'empty'
  instruction: string
  board: number[]
}

export const practiceRounds: PracticeRound[] = [
  {
    goal: 'practice',
    instruction: 'Alt sıradaki 1. kuyuyu seç. Taşların nereye gittiğine bak.',
    board: initialBoard(),
  },
  {
    goal: 'store',
    instruction: 'Son taşı kendi hazinene gönderen kuyuyu seç.',
    board: [2, 0, 5, 0, 2, 3, 6, 4, 4, 4, 4, 4, 4, 6],
  },
  {
    goal: 'even',
    instruction: 'Son taşla üst sıradaki bir kuyunun sayısını çift yap ve taşlarını al.',
    board: [2, 0, 1, 0, 5, 3, 7, 3, 4, 5, 4, 4, 4, 6],
  },
  {
    goal: 'empty',
    instruction: 'Son taşı kendi boş kuyuna bırak ve tam karşısındaki kuyunun taşlarını al.',
    board: [3, 0, 0, 1, 2, 4, 7, 4, 4, 4, 4, 4, 4, 7],
  },
]

export type PracticeAttempt = ReturnType<typeof mangalaMove> & { correct: boolean }
type PracticeState = { round: number; attempt: PracticeAttempt | null; tries: number; score: number }
type PracticeAction = { type: 'choose'; pit: number } | { type: 'continue' } | { type: 'restart' }

export const initialPracticeState: PracticeState = { round: 0, attempt: null, tries: 0, score: 0 }

export function tryPracticeMove(round: PracticeRound, pit: number): PracticeAttempt {
  const move = mangalaMove(round.board, true, pit)
  let correct = false
  switch (round.goal) {
    case 'practice': correct = move.lastPit === 3; break
    case 'store': correct = move.extraTurn; break
    case 'even':
    case 'empty': correct = move.capture === round.goal; break
  }
  return { ...move, correct }
}

export function canChoosePracticePit(round: PracticeRound, pit: number) {
  return Number.isInteger(pit) && pit >= 0 && pit < 6 && round.board[pit] > 0 &&
    (round.goal !== 'practice' || pit === 0)
}

export function practiceReducer(state: PracticeState, action: PracticeAction): PracticeState {
  if (action.type === 'restart') return initialPracticeState
  const round = practiceRounds[state.round]
  if (!round) return state

  if (action.type === 'continue') {
    if (!state.attempt) return state
    if (!state.attempt.correct) return { ...state, attempt: null }
    return { ...state, round: state.round + 1, attempt: null, tries: 0 }
  }

  if (state.attempt || !canChoosePracticePit(round, action.pit)) return state
  const attempt = tryPracticeMove(round, action.pit)
  const firstTry = state.round > 0 && state.tries === 0 && attempt.correct
  return { ...state, attempt, tries: state.tries + 1, score: state.score + (firstTry ? 1 : 0) }
}

export function practiceFeedback(round: PracticeRound, attempt: PracticeAttempt) {
  const why = moveExplanation(round, attempt)
  if (attempt.correct) return why
  if (round.goal === 'even' && attempt.lastPit < 6) return why + ' Son taş üst sıraya ulaşmadı.'
  if (round.goal === 'store') return why + ' Son taşı doğrudan hazinene bırakmalısın.'
  if (round.goal === 'empty') return why + ' Son taşın kendi boş kuyuna düşmeli.'
  return why
}

function moveExplanation(round: PracticeRound, attempt: PracticeAttempt) {
  if (round.goal === 'practice') {
    return 'Bir taş 1. kuyuda kaldı. Diğer üç taş sağa doğru birer birer dağıldı. Son taş 4. kuyuna geldi.'
  }
  if (attempt.extraTurn) return 'Son taş hazinene geldi. Bir maçta sıra yine sende kalır.'
  if (attempt.capture === 'even') {
    const before = round.board[attempt.lastPit]
    const gain = attempt.board[6] - round.board[6]
    return `Üst kuyuda ${before} + 1 = ${before + 1} taş oldu. ${before + 1} çift olduğu için hepsini aldın. Dağıtırken hazinene bıraktığın 1 taşla birlikte ${gain} taş kazandın.`
  }
  if (attempt.capture === 'empty') {
    const opposite = round.board[12 - attempt.lastPit]
    return `Son taş boş kuyuna geldi. O taşı ve karşıdaki ${opposite} taşı aldın. Hazinene 1 + ${opposite} = ${opposite + 1} taş ekledin.`
  }
  const count = attempt.board[attempt.lastPit]
  if (attempt.lastPit < 6) {
    return `Son taş ${attempt.lastPit + 1}. kuyuna geldi. O kuyuda önceden taş vardı, bu yüzden taş alamadın.`
  }
  return `Son taş üst sıraya geldi. Kuyuda ${count} taş oldu. Sayı tek olduğu için oradan taş alamadın.`
}
