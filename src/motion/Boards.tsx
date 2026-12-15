import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import type { Frame } from './model'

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
      <svg className="motion-clock" viewBox="0 0 216 216" role="img" aria-labelledby={id}>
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

function DigitRow({ digits, columns, kind }: { digits: string; columns: number; kind: 'top' | 'factor' | 'result' }) {
  const offset = columns - digits.length
  return (
    <div className={`motion-digits motion-digits-${kind}`}>
      {Array.from({ length: columns }, (_, index) => {
        const digit = digits[index - offset]
        if (kind === 'factor' && index === columns - 3 && digit === undefined) {
          return <span className="motion-times" key={index} aria-hidden="true">×</span>
        }
        return <span key={index} data-column={columns - index} className={digit === undefined ? 'is-empty' : undefined}>
          {kind === 'result' && digit !== undefined ? <b className="motion-pop" key={digit}>{digit}</b> : digit}
        </span>
      })}
    </div>
  )
}

export function MultiplyBoard({ frame }: { frame: Frame & { top: number } }) {
  const { top, factor, carry, result, focus } = frame
  const topDigits = String(top)
  const factorDigits = factor === undefined ? '' : String(factor)
  const columns = Math.max(3, topDigits.length, factorDigits.length, result?.length ?? 0)
  const showPositions = focus === 'left' || focus === 'right'
  const entering = factor === undefined && focus === undefined && carry === undefined && result === undefined

  return (
    <div className="motion-multiply" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      data-focus={focus} data-entering={entering || undefined} aria-label={factor === undefined ? topDigits : `${top} çarpı ${factor}`}>
      {carry !== undefined && (
        <div className="motion-carry-row">
          <span className="motion-carry motion-pop" key={carry} aria-label={`Elde ${carry}`}>{carry}</span>
        </div>
      )}
      <DigitRow digits={topDigits} columns={columns} kind="top" key={entering ? `enter-${top}` : 'top'} />
      {factor !== undefined && <DigitRow digits={factorDigits} columns={columns} kind="factor" />}
      {showPositions && (
        <div className="motion-positions" aria-hidden="true">
          <span className={focus === 'left' ? 'is-focused' : ''}><b>{focus === 'left' ? 'Burası mı?' : ''}</b></span>
          <span className={focus === 'right' ? 'is-focused' : ''}><b>{focus === 'right' ? 'Burası mı?' : ''}</b></span>
        </div>
      )}
      {factor !== undefined && (result !== undefined || !showPositions) && <div className="motion-multiply-rule" />}
      {result !== undefined && <DigitRow digits={result} columns={columns} kind="result" />}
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
