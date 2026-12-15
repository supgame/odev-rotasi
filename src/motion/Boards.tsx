import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import type { Frame } from './model'
import './BoardDrawing.css'

function clockAngles(hour: number, minute: number): [number, number] {
  return [(hour % 12) * 30 + minute / 2, minute * 6]
}

function nextTurn(from: number, to: number) {
  const difference = (to - from) % 360
  return from + (difference > 180 ? difference - 360 : difference < -180 ? difference + 360 : difference)
}

export function ClockBoard({ clock, focus, digital, arc = false }: { clock: [number, number]; focus?: Frame['focus']; digital?: string; arc?: boolean }) {
  const [hour, minute] = clock
  const previousAngles = useRef(clockAngles(hour, minute))
  const hourHand = useRef<SVGGElement>(null)
  const minuteHand = useRef<SVGGElement>(null)
  const id = useId()
  const shownHour = hour % 12 || 12
  const nextHour = hour % 12 + 1
  const hourPosition = minute === 0 ? `${shownHour} üzerinde`
    : minute === 30 ? `${shownHour} ile ${nextHour} arasında, tam ortada`
      : `${shownHour} ile ${nextHour} arasında, ${minute < 30 ? shownHour : nextHour} sayısına daha yakın`
  const minutePosition = minute % 5 === 0 ? `${minute / 5 || 12} üzerinde`
    : `${Math.floor(minute / 5) || 12} ile ${Math.ceil(minute / 5) || 12} arasında`

  useLayoutEffect(() => {
    const [hourAngle, minuteAngle] = clockAngles(hour, minute)
    const [previousHour, previousMinute] = previousAngles.current
    const newHour = nextTurn(previousHour, hourAngle)
    const newMinute = nextTurn(previousMinute, minuteAngle)
    previousAngles.current = [newHour, newMinute]
    hourHand.current?.style.setProperty('transform', `rotate(${newHour}deg)`)
    minuteHand.current?.style.setProperty('transform', `rotate(${newMinute}deg)`)
  }, [hour, minute])

  return (
    <div className="motion-clock-board">
      <svg className="motion-clock" viewBox="0 0 216 216" data-hand-focus={focus === 'hour' || focus === 'minute' ? focus : undefined} role="img" aria-labelledby={id}>
        <title id={id}>{`Akrep ${hourPosition}. Yelkovan ${minutePosition}.`}</title>
        <circle className="motion-clock-shadow" cx="108" cy="113" r="99" />
        <circle className="motion-clock-face" cx="108" cy="108" r="99" />
        <circle className="motion-clock-ring" cx="108" cy="108" r="88" />
        {Array.from({ length: 60 }, (_, index) => (
          <line key={index} className={index % 5 === 0 ? 'motion-tick-major' : 'motion-tick'}
            x1="108" y1="22" x2="108" y2={index % 5 === 0 ? 29 : 25}
            transform={`rotate(${index * 6} 108 108)`} />
        ))}
        {Array.from({ length: 12 }, (_, index) => {
          const angle = index * Math.PI / 6
          return <text key={index} x={108 + 68 * Math.sin(angle)} y={108 - 68 * Math.cos(angle)}
            dominantBaseline="central" textAnchor="middle">{index || 12}</text>
        })}
        {arc && minute > 0 && (
          <g className="motion-arc" aria-hidden="true">
            <circle className="motion-arc-track" cx="108" cy="108" r="50" />
            <circle className="motion-arc-path" cx="108" cy="108" r="50" pathLength="60"
              strokeDasharray={`${minute} 60`} transform="rotate(-90 108 108)" />
            {[15, 30, 45].map(mark => <circle key={mark} className={minute >= mark ? 'motion-arc-mark is-reached' : 'motion-arc-mark'}
              cx={108 + 50 * Math.sin(mark * Math.PI / 30)} cy={108 - 50 * Math.cos(mark * Math.PI / 30)} r="4.5" />)}
          </g>
        )}
        <g className={`motion-hand motion-hand-hour${focus === 'hour' ? ' is-focused' : ''}`}
          ref={hourHand}>
          <line className="motion-hand-halo" x1="108" y1="115" x2="108" y2="65" />
          <line className="motion-hand-shaft" x1="108" y1="115" x2="108" y2="65" />
        </g>
        <g className={`motion-hand motion-hand-minute${focus === 'minute' ? ' is-focused' : ''}`}
          ref={minuteHand}>
          <line className="motion-hand-halo" x1="108" y1="118" x2="108" y2="54" />
          <line className="motion-hand-shaft" x1="108" y1="118" x2="108" y2="54" />
        </g>
        <circle className="motion-clock-pin" cx="108" cy="108" r="5" />
      </svg>
      <div className="motion-clock-key">
        <span className={focus === 'hour' ? 'is-focused' : ''}><i /> Akrep</span>
        <span className={focus === 'minute' ? 'is-focused' : ''}><i /> Yelkovan</span>
        {arc && minute > 0 && <span className="is-arc"><i /> Geçen süre</span>}
      </div>
      {digital && <output className="motion-digital motion-pop" key={digital}>{digital}</output>}
    </div>
  )
}

type Place = 'tens' | 'ones'
type BoardTone = Place | 'neutral'
type MultiplyFrame = Frame & { top: number }

const onesX = 259
const tensX = 205
const stepX = onesX - tensX
const topY = 99
const factorY = 171
const resultY = 249

function DigitRow({ digits, y, toneByPlace = true, activeColumn, reveal = false }: {
  digits: string
  y: number
  toneByPlace?: boolean
  activeColumn?: number | 'all' | 'left-of-ones'
  reveal?: boolean
}) {
  return (
    <g>
      {Array.from(digits).reverse().map((digit, column) => {
        const x = onesX - column * stepX
        const tone = toneByPlace ? (column === 0 ? 'ones' : column === 1 ? 'tens' : 'neutral') : 'neutral'
        return (
          <g key={`${column}-${digit}`} className={reveal ? 'motion-board-reveal' : undefined} data-tone={tone}>
            {(activeColumn === column || activeColumn === 'all' || (activeColumn === 'left-of-ones' && column > 0)) && (
              <rect className="motion-board-marker" x={x - 24} y={y - 24} width="48" height="48" rx="11" />
            )}
            <text className="motion-board-digit" x={x} y={y}>{digit}</text>
          </g>
        )
      })}
    </g>
  )
}

function BoardArrow({ path, tip, tone }: { path: string; tip: string; tone: BoardTone }) {
  return (
    <g data-tone={tone}>
      <path className="motion-board-arrow" d={path} pathLength="1" />
      <path className="motion-board-arrow-tip" d={tip} />
    </g>
  )
}

function BoardLabel({ lines, x, y, tone = 'neutral' }: { lines: string[]; x: number; y: number; tone?: BoardTone }) {
  return (
    <text className="motion-board-label" data-tone={tone} x={x} y={y}>
      {lines.map((line, index) => <tspan key={index} x={x} dy={index ? 25 : 0}>{line}</tspan>)}
    </text>
  )
}

function OperandArrow({ place, label }: { place: Place; label?: string }) {
  const lines = label && place === 'tens' && label.includes('=') ? ['Onluklar', label] : label?.split(/ (?==)/) ?? []
  return place === 'tens' ? (
    <>
      <BoardArrow path="M 104 75 Q 139 73 168 96" tip="m 157 95 11 1 -4 -10" tone="tens" />
      {label && <BoardLabel lines={lines} x={90} y={lines.length > 1 ? 30 : 54} tone="tens" />}
    </>
  ) : (
    <>
      <BoardArrow path="M 352 75 Q 321 73 298 96" tip="m 308 94 -10 2 4 -10" tone="ones" />
      {label && <BoardLabel lines={lines} x={340} y={lines.length > 1 ? 41 : 55} tone="ones" />}
    </>
  )
}

function splitUnits(note?: string) {
  const parts = note?.split(/\s*[=+]\s*/)
  if (parts?.length !== 3) return undefined
  const [total, tens, ones] = parts
  return { total: /\d$/.test(total) ? `${total} birlik` : total, tens, ones }
}

export function MultiplyBoard({ frame }: { frame: MultiplyFrame }) {
  const { top, factor, carry, result, focus, cue, note } = frame
  const topDigits = String(top)
  const place = focus === 'tens' || focus === 'ones' ? focus : undefined
  const candidate = focus === 'left' || focus === 'right' ? focus : undefined
  const split = cue === 'split' ? splitUnits(note) : undefined
  const mathNote = /[×=]/.test(note ?? '')
  const operation = factor !== undefined && place !== undefined && Boolean(cue === 'write' || split || mathNote)
  const labelPlace = place && (factor === undefined || operation) ? place : undefined
  const focusedDigit = place === 'tens' ? topDigits.at(-2) : topDigits.at(-1)
  const placeLabel = focusedDigit && factor === undefined ? `${focusedDigit} ${place === 'tens' ? 'onluk' : 'birlik'}` : undefined
  const topLabel = labelPlace && !split && (cue !== 'write' || mathNote) ? note ?? placeLabel : undefined
  const showFactorArrow = factor !== undefined && (cue === 'factor' || operation)
  const activeTop = place && (result === undefined || operation) ? (place === 'ones' ? 0 : 1) : undefined
  const showCarryArrow = focus === 'carry' && carry !== undefined
  const showResultArrow = result !== undefined && cue === 'write'
  const writeLabel = showResultArrow && !topLabel ? note : undefined
  const writePlace = place === 'tens' || focus === 'result' ? 'tens' : 'ones'
  const carryLabel = note?.includes('=') ? ['Onluklar', note] : note?.split(/(?<=^Elde) /)
  const spareNote = !topLabel && !split && !showCarryArrow && !writeLabel && cue !== 'factor' ? note : undefined
  const promptOnly = factor === undefined
  const accessibleLabel = [
    factor === undefined ? topDigits : `${top} çarpı ${factor}`,
    carry === undefined ? undefined : `Elde ${carry}`,
    result === undefined ? undefined : `Yazılan sonuç ${result}`,
    candidate === undefined ? undefined : `${candidate === 'left' ? 'Sol' : 'Sağ'} kutu. Buraya mı?`,
    note ?? topLabel,
  ].filter(Boolean).join('. ')

  return (
    <div className="motion-calculation">
      <svg viewBox="0 0 408 308" role="img" aria-label={accessibleLabel}>
        {carry !== undefined && (
          <g data-tone="tens" key={carry} className="motion-board-reveal">
            {showCarryArrow && <rect className="motion-board-marker" x={tensX - 17} y="19" width="34" height="34" rx="9" />}
            <text className="motion-board-digit motion-board-carry" x={tensX} y="36">{carry}</text>
          </g>
        )}
        <DigitRow digits={topDigits} y={topY} activeColumn={activeTop} />
        {factor !== undefined && !candidate && (
          <>
            <text className="motion-board-digit motion-board-times" x={tensX - stepX} y={factorY}>×</text>
            <DigitRow digits={String(factor)} y={factorY} activeColumn={showFactorArrow ? 0 : undefined} reveal />
            <path className="motion-board-rule" d="M 119 209 H 292" />
          </>
        )}
        {result !== undefined && (
          <DigitRow digits={result} y={resultY} reveal activeColumn={
            focus === 'result'
              ? (showResultArrow ? 'left-of-ones' : 'all')
              : showResultArrow ? (writePlace === 'tens' ? 1 : 0) : undefined
          } />
        )}

        <g key={[top, factor, cue, focus, note].join('|')}>
          {labelPlace && <OperandArrow place={labelPlace} label={topLabel} />}
          {showFactorArrow && (
            <>
              {cue === 'factor' && note ? (
                <>
                  <BoardLabel lines={[note]} x={347} y={220} tone="ones" />
                  <BoardArrow path="M 347 200 Q 343 173 299 171" tip="m 310 164 -11 7 10 8" tone="ones" />
                </>
              ) : <BoardArrow path="M 345 123 Q 352 148 299 168" tip="m 310 158 -11 10 14 0" tone="ones" />}
            </>
          )}
          {showResultArrow && (
            <>
              {focus === 'result'
                ? <BoardArrow path="M 55 208 Q 70 234 119 246" tip="m 112 236 7 10 -13 3" tone="tens" />
                : writePlace === 'tens'
                  ? <BoardArrow path="M 107 225 Q 123 250 167 249" tip="m 157 243 10 6 -9 6" tone="tens" />
                  : <BoardArrow path="M 350 218 Q 343 241 300 248" tip="m 309 239 -9 9 12 3" tone="ones" />}
              {writeLabel && <BoardLabel lines={[writeLabel]} x={writePlace === 'tens' ? 107 : 340} y={285} tone={writePlace} />}
            </>
          )}
          {showCarryArrow && (
            <>
              <BoardArrow path="M 99 97 Q 106 45 173 37" tip="m 162 33 11 4 -8 8" tone="tens" />
              {carryLabel && <BoardLabel lines={carryLabel} x={90} y={105} tone="tens" />}
            </>
          )}
          {split && (
            <>
              <BoardLabel lines={[split.total]} x={231} y={238} />
              <BoardArrow path="M 172 237 Q 124 234 107 265" tip="m 117 260 -10 5 0 -11" tone="tens" />
              <BoardArrow path="M 294 237 Q 327 237 334 265" tip="m 337 254 -3 11 -8 -8" tone="ones" />
              <BoardLabel lines={[split.tens]} x={105} y={285} tone="tens" />
              <BoardLabel lines={[split.ones]} x={334} y={285} tone="ones" />
            </>
          )}
          {candidate && (
            <>
              <text className="motion-board-digit motion-board-times" x={tensX - stepX} y={factorY}>×</text>
              <rect className="motion-board-candidate" data-current={candidate === 'left'} x={tensX - 24} y={factorY - 24} width="48" height="48" rx="7" />
              <rect className="motion-board-candidate" data-current={candidate === 'right'} x={onesX - 24} y={factorY - 24} width="48" height="48" rx="7" />
              {candidate === 'left'
                ? <BoardArrow path="M 108 224 Q 165 229 198 201" tip="m 185 201 13 0 -3 12" tone="neutral" />
                : <BoardArrow path="M 345 224 Q 300 232 268 201" tip="m 271 213 -3 -12 13 1" tone="neutral" />}
              <BoardLabel lines={['Buraya mı?']} x={candidate === 'left' ? 95 : 329} y={249} />
            </>
          )}
          {spareNote && <BoardLabel lines={[spareNote]} x={promptOnly ? 78 : 204} y={promptOnly ? 99 : 287} />}
        </g>
      </svg>
    </div>
  )
}

export function Emphasis({ children }: { children: string }) {
  const segments: ReactNode[] = []
  let end = 0
  for (const match of children.matchAll(/\*([^*]+)\*/g)) {
    segments.push(children.slice(end, match.index), <mark key={match.index}>{match[1]}</mark>)
    end = match.index + match[0].length
  }
  segments.push(children.slice(end))
  return <>{segments}</>
}
