import bank from './pairs.json' with { type: 'json' }

export type RaceScore = { correct: number; seconds: number; points: number }
export type Rank = RaceScore & { rank: number; name: string; mine: boolean }
export type Pair = [number, number]
export type RaceState = {
  state: 'ready' | 'playing' | 'finished'
  remainingMs: number
  serverMs?: number
  questions: Pair[]
  answers: number[]
  rows: Rank[]
  practiceScore?: RaceScore
}
export type Action = 'read' | 'start' | 'save'
export type RaceClient = {
  request: (action: Action, answers: number[]) => Promise<RaceState>
  readRanks?: () => Promise<Rank[]>
  draftKey?: string
  practice?: { fill: () => void; reset: () => void }
}

export const emptyRace = (rows: Rank[]): RaceState =>
  ({ state: 'ready', remainingMs: 300_000, questions: [], answers: [], rows })

export function rankForPoints(rows: Rank[], points: number) {
  return 1 + rows.filter(row => row.points > points).length
}

export function extendsAnswers(next: number[], previous: number[]) {
  return next.length >= previous.length && next.length <= 20 &&
    next.every(n => Number.isInteger(n) && n >= 0 && n <= 9999) &&
    previous.every((value, i) => value === next[i])
}

// Demo ve öğretmen denemesi. Gerçek yarışmanın sırasını ve süresini yalnız sunucu belirler.
export type DemoRace = { id: string; start: number; finish?: number; questions: Pair[]; answers: number[] }
type Pupil = { id: string; display_name: string; grade: number }
export function demoRanks(races: DemoRace[], students: Pupil[], mine?: string, now = Date.now()) {
  const rows = races.flatMap(race => {
    const student = students.find(s => s.id === race.id && s.grade === 4)
    if (!student || (race.finish === undefined && now < race.start + 300_000)) return []
    const seconds = race.finish === undefined ? 300 : Math.min(300, Math.max(0, Math.ceil((race.finish - race.start) / 1000)))
    const correct = race.questions.filter(([a, b], i) => race.answers[i] === a * b).length
    return [{ rank: 0, name: student.display_name, mine: race.id === mine, correct, seconds, points: correct * 1000 + 300 - seconds }]
  }).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, 'tr'))
  rows.forEach((row, i) => { row.rank = i && rows[i - 1].points === row.points ? rows[i - 1].rank : i + 1 })
  return rows
}

export function demoRace(races: DemoRace[], students: Pupil[], id: string, action: Action, answers: number[], now = Date.now(), mix = true): RaceState {
  if (!students.some(s => s.id === id && s.grade === 4)) throw new Error('YETKISIZ')
  let race = races.find(r => r.id === id)
  if (action === 'start' && !race) {
    const questions = [...bank] as Pair[]
    if (mix) for (let i = questions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const saved = questions[i]
      questions[i] = questions[j]
      questions[j] = saved
    }
    race = { id, start: now, questions, answers: [] }
    races.push(race)
  }
  if (!race) return emptyRace(demoRanks(races, students, id, now))
  const remainingMs = Math.max(0, race.start + 300_000 - now)
  if (action === 'save' && remainingMs && race.finish === undefined && extendsAnswers(answers, race.answers)) {
    race.answers = answers.slice()
    if (answers.length === 20) race.finish = now
  }
  const rows = demoRanks(races, students, id, now)
  if (race.finish !== undefined || !remainingMs) return { ...emptyRace(rows), state: 'finished', remainingMs: 0 }
  return { state: 'playing', remainingMs, questions: race.questions, answers: race.answers, rows }
}

export function previewRace(name: string): RaceClient {
  const races: DemoRace[] = []
  const people = [{ id: 'sample', grade: 4, display_name: name }]
  return { request: async (action, answers) => demoRace(races, people, 'sample', action, answers, Date.now(), false) }
}

// Yalnız deneme girişinin belleğinde. Bu kısayollar ağ isteği, token
// veya gerçek bir kayıt anahtarı alamaz. Puan normal deneme yolundan gelir.
export function testRace(name: string, readRanks?: () => Promise<Rank[]>): RaceClient {
  const runs: DemoRace[] = []
  const people = [{ id: 'test', grade: 4, display_name: name }]
  const act = (action: Action, answers: number[] = []) => demoRace(runs, people, 'test', action, answers)
  const reset = () => { runs.length = 0 }
  return {
    readRanks,
    request: async (action, answers) => {
      const state = act(action, answers)
      if (!readRanks) return state
      const result = state.rows[0]
      return {
        ...state,
        rows: [],
        practiceScore: result && { correct: result.correct, seconds: result.seconds, points: result.points },
      }
    },
    practice: {
      reset,
      fill() {
        // Denemede yanlış girilmiş yanıtları da yenile. İki adımın
        // arasında süre aşımı olmaması için tek zaman örneği kullan.
        const now = Date.now()
        if (runs[0]?.finish !== undefined || (runs[0] && now - runs[0].start >= 300_000)) reset()
        const started = demoRace(runs, people, 'test', 'start', [], now)
        runs[0].answers = []
        demoRace(runs, people, 'test', 'save', started.questions.map(([left, right]) => left * right), now)
      },
    },
  }
}

// Cihazın duvar saati yanlış olabilir. Görülen en kısa dönüş gecikmesi
// bitiş için bir üst sınır verir. Sonraki hiçbir okuma süre ekleyemez.
export function raceClock() {
  let offset = Infinity
  let deadline = Infinity
  return (state: RaceState, received: number) => {
    if (state.serverMs !== undefined) offset = Math.min(offset, received - state.serverMs)
    if (state.state === 'playing') {
      const measured = state.serverMs === undefined ? received : state.serverMs + offset
      deadline = Math.min(deadline, measured + state.remainingMs)
    }
    return deadline
  }
}
