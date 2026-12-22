import './week.css'

const DIAL = Array.from({ length: 60 }, (_, i) => i)
const HOURS = Array.from({ length: 12 }, (_, i) => i + 1)

function point(degrees: number, radius: number) {
  const radians = degrees * Math.PI / 180
  return { x: 120 + Math.sin(radians) * radius, y: 120 - Math.cos(radians) * radius }
}

/** Analog kadran. Alıştırmada sayısal saat veya ek dakika sayacı görünmez. */
export function WeekClock({ time, countMinutes = false, focus }: {
  time: string; countMinutes?: boolean; focus?: 'minute' | 'hour'
}) {
  const [hour, minute] = time.split(':').map(Number)
  const minuteAngle = minute * 6
  const hourAngle = (hour % 12 + minute / 60) * 30
  const hourNumber = hour % 12 || 12
  const nextHour = hourNumber === 12 ? 1 : hourNumber + 1
  const minuteNumber = Math.floor(minute / 5) || 12
  const nextMinuteNumber = minuteNumber === 12 ? 1 : minuteNumber + 1
  const minutePosition = minute % 5 === 0
    ? `${minuteNumber} sayısını`
    : `${minuteNumber} ile ${nextMinuteNumber} arasındaki ${minute % 5}. çizgiyi`
  const hourPosition = minute === 0 ? `${hourNumber} sayısını` : `${hourNumber} ile ${nextHour} arasını`
  const handLabel = `Analog saat. Uzun yelkovan ${minutePosition}, kısa akrep ${hourPosition} gösteriyor.`
  return (
    <svg className="week-clock" viewBox={countMinutes ? '-20 -20 280 280' : '0 0 240 240'} role="img" aria-label={handLabel}>
      <circle className="week-clock-face" cx="120" cy="120" r="112" />
      {DIAL.map(tick => {
        const major = tick % 5 === 0
        const a = point(tick * 6, major ? 96 : 101)
        const b = point(tick * 6, 106)
        return <line key={tick} className={major ? 'week-clock-major' : 'week-clock-tick'} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      })}
      {HOURS.map(n => {
        const p = point(n * 30, 82)
        const highlight = (focus === 'minute' && n * 5 % 60 === minute) || (focus === 'hour' && (n === hourNumber || n === nextHour))
        return (
          <g key={n}>
            {highlight && <circle className="week-clock-highlight" cx={p.x} cy={p.y} r="14" />}
            <text className="week-clock-number" x={p.x} y={p.y}>{n}</text>
            {countMinutes && n * 5 <= minute && <text className="week-clock-count" x={point(n * 30, 129).x} y={point(n * 30, 129).y}>{n * 5}</text>}
          </g>
        )
      })}
      <line className="week-clock-hour" x1="120" y1="126" x2="120" y2="69" transform={`rotate(${hourAngle} 120 120)`} />
      <line className="week-clock-minute" x1="120" y1="128" x2="120" y2="44" transform={`rotate(${minuteAngle} 120 120)`} />
      <circle className="week-clock-hub" cx="120" cy="120" r="6" />
    </svg>
  )
}
