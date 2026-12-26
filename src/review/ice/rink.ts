export const RINK_WIDTH = 720
export const RINK_HEIGHT = 600
export const PUCK_START = { x: 360, y: 516 }
export const GOAL_LINE = 241
export const KEEPER_LINE = 324
export const SHOT_MS = 780

export type Point = { x: number; y: number }
export type ShotResult = 'goal' | 'save' | 'miss'
export type Weather = 'sun' | 'cloud' | 'rain' | 'snow'

export const weatherNames: Record<Weather, string> = {
  sun: 'Güneşli',
  cloud: 'Bulutlu',
  rain: 'Yağmurlu',
  snow: 'Karlı',
}

export function isWeather(value: string): value is Weather {
  return Object.hasOwn(weatherNames, value)
}

export function parseWeatherBars(value: string): { weather: Weather; count: number }[] | null {
  const [kind, labels = '', heights = ''] = value.split(':')
  if (kind !== 'bars' || !/^[1-4]{3}$/.test(heights)) return null
  const symbols = labels.split(',')
  if (symbols.length !== 3 || !symbols.every(isWeather)) return null
  return symbols.map((weather, index) => ({ weather, count: Number(heights[index]) }))
}

export type Goal = {
  x: number
  halfOpening: number
}

export type Shot = {
  result: ShotResult
  choice: number
  impact: Point
  impactAfter: number
}

const BOARD_TAPER = 66 / 135
const BOARD_NEAR_Y = 366
const KEEPER_REACH = 41
const GOAL_FORGIVENESS = 6

export function makeGoals(count: number): Goal[] {
  const stride = count === 4 ? 155 : 188
  const halfOpening = count === 4 ? 57 : 67
  return Array.from({ length: count }, (_, index) => ({
    x: PUCK_START.x + (index - (count - 1) / 2) * stride,
    halfOpening,
  }))
}

export function keeperPosition(time: number, reducedMotion: boolean, introductory = false): number {
  if (reducedMotion) return 84
  const basePeriod = 7050
  const period = introductory ? basePeriod * 1.18 : basePeriod
  return PUCK_START.x + 181 * Math.sin((time / period + 0.16) * Math.PI * 2)
}

// Hareket azaltıldığında penguen sabit durur. Kalkanlı kale bir süre sonra açılır.
export function guardPeriod(introductory: boolean) {
  return introductory ? 3900 : 3100
}

export function guardedGoal(time: number, count: number, introductory = false) {
  return Math.floor(time / guardPeriod(introductory)) % count
}

export function limitAim(x: number): number {
  return Math.max(-70, Math.min(RINK_WIDTH + 70, x))
}

export function aimFromDrag(start: Point, current: Point): number | null {
  const rise = start.y - current.y
  if (rise < 22) return null
  if (current.y <= GOAL_LINE) return limitAim(current.x)
  const run = current.x - start.x
  // Kısa kaydırmayı hareket yönünde uzat. Çizgiye gelince parmağın x değeriyle birleşir.
  const fraction = rise / (start.y - GOAL_LINE)
  return limitAim(PUCK_START.x + run / fraction + (start.x - PUCK_START.x) * fraction)
}

export function traceShot(
  aim: number,
  goals: readonly Goal[],
  time: number,
  hasKeeper: boolean,
  reducedMotion: boolean,
  introductory = false,
): Shot {
  const travelY = PUCK_START.y - GOAL_LINE
  const travelX = aim - PUCK_START.x
  const keeperProgress = (PUCK_START.y - KEEPER_LINE) / travelY
  const sideProgress = (RINK_WIDTH / 2 + (PUCK_START.y - BOARD_NEAR_Y) * BOARD_TAPER) /
    (Math.abs(travelX) + travelY * BOARD_TAPER)
  const keeperAfter = keeperProgress * SHOT_MS
  const crossX = PUCK_START.x + travelX * keeperProgress

  if (hasKeeper && !reducedMotion && keeperProgress < sideProgress &&
      Math.abs(crossX - keeperPosition(time + keeperAfter, reducedMotion, introductory)) <= KEEPER_REACH) {
    return {
      result: 'save',
      choice: -1,
      impact: { x: crossX, y: KEEPER_LINE },
      impactAfter: keeperAfter,
    }
  }

  if (sideProgress < 1) {
    return {
      result: 'miss',
      choice: -1,
      impact: { x: PUCK_START.x + sideProgress * travelX, y: PUCK_START.y - sideProgress * travelY },
      impactAfter: sideProgress * SHOT_MS,
    }
  }

  const choice = goals.findIndex(goal => Math.abs(aim - goal.x) <= goal.halfOpening + GOAL_FORGIVENESS)
  if (reducedMotion && hasKeeper && choice === guardedGoal(time, goals.length, introductory)) {
    return { result: 'save', choice: -1, impact: { x: crossX, y: KEEPER_LINE }, impactAfter: keeperAfter }
  }
  return {
    result: choice < 0 ? 'miss' : 'goal',
    choice,
    impact: { x: aim, y: GOAL_LINE },
    impactAfter: SHOT_MS,
  }
}

export function shotPosition(shot: Shot, elapsed: number): Point {
  if (elapsed <= shot.impactAfter) {
    const progress = elapsed / shot.impactAfter
    return interpolate(PUCK_START, shot.impact, progress)
  }
  if (shot.result === 'goal') {
    const progress = Math.min(1, (elapsed - shot.impactAfter) / 146)
    return interpolate(shot.impact, { x: shot.impact.x, y: shot.impact.y - 25 }, progress)
  }

  const reboundTime = elapsed - shot.impactAfter
  const rebound = {
    x: shot.impact.x + (shot.impact.x < PUCK_START.x ? 1 : -1) * 63,
    y: Math.min(PUCK_START.y - 25, shot.impact.y + 105),
  }
  if (reboundTime <= 340) {
    const progress = reboundTime / 340
    return interpolate(shot.impact, rebound, 1 - (1 - progress) ** 2)
  }

  return interpolate(rebound, PUCK_START, Math.min(1, (reboundTime - 340) / 350))
}

function interpolate(from: Point, to: Point, progress: number): Point {
  return {
    x: from.x + (to.x - from.x) * progress,
    y: from.y + (to.y - from.y) * progress,
  }
}
