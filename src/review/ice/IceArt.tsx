import { GOAL_LINE, isWeather, parseWeatherBars, weatherNames } from './rink'
import type { Goal, Weather } from './rink'

export function WeatherMark({ weather }: { weather: Weather }) {
  return (
    <svg viewBox="0 0 32 32" className="ice-weather-mark" role="img" aria-label={weatherNames[weather]}>
      <WeatherGlyph weather={weather} />
    </svg>
  )
}

function WeatherGlyph({ weather }: { weather: Weather }) {
  if (weather === 'sun') {
    return (
      <g stroke="#ffbc38" strokeWidth="2.1" strokeLinecap="round">
        <path d="M16 2.8v3.4m0 19.6v3.4M2.8 16h3.4m19.6 0h3.4M6.7 6.7l2.4 2.4m13.8 13.8 2.4 2.4m0-18.6-2.4 2.4M9.1 22.9l-2.4 2.4" />
        <circle cx="16" cy="16" r="7.3" fill="#ffdd70" />
      </g>
    )
  }

  if (weather === 'rain') {
    return (
      <g>
        <path d="M17.5 2.5c-2.4 4.3-9.3 11.4-9.3 17.4a9.4 9.4 0 0 0 18.8 0c0-5.9-7.1-13.1-9.5-17.4Z"
          fill="#65c6f8" stroke="#b3ecff" strokeWidth="1.4" />
        <path d="M12.4 18.5c-.7 2.7.4 5.4 3 6.7M6.4 11l-2 3.7" stroke="#e6faff" strokeWidth="1.9" strokeLinecap="round" fill="none" />
      </g>
    )
  }

  if (weather === 'snow') {
    return (
      <g stroke="#d7fffc" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {[0, 60, 120].map(rotation => (
          <path key={rotation} transform={`rotate(${rotation} 16 16)`} d="M16 2.5v27M12 6l4 3.7L20 6m-8 20 4-3.7 4 3.7" />
        ))}
        <circle cx="16" cy="16" r="3.5" fill="#4eacbf" stroke="#d7fffc" strokeWidth="1.8" />
      </g>
    )
  }

  return (
    <path d="M7.4 25a6.1 6.1 0 0 1-.5-12.2 8.3 8.3 0 0 1 15.9-.4A6.3 6.3 0 1 1 25 25Z"
      fill="#d8f0ff" stroke="#81a5c8" strokeWidth="1.4" />
  )
}

const firs = [
  [0, 193, .94], [21, 192, 1.16], [48, 189, .75], [68, 191, .92],
  [92, 190, .67], [117, 192, .76], [136, 189, .55], [169, 188, .44],
  [198, 188, .54], [229, 189, .41], [255, 191, .44], [281, 189, .37],
  [456, 189, .38], [483, 189, .49], [512, 188, .46], [539, 191, .62],
  [566, 188, .54], [590, 192, .77], [610, 191, .8], [641, 193, .96],
  [667, 193, .82], [687, 197, 1.19], [717, 197, .93],
]

const skySpecks = [
  [30, 41], [73, 62], [89, 21], [140, 32], [177, 53], [208, 18], [240, 66],
  [272, 28], [304, 58], [336, 29], [380, 13], [408, 60], [449, 29], [492, 18],
  [524, 56], [556, 32], [589, 76], [665, 28], [686, 59], [714, 20],
]

function Fir({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-32 1-17-16h-9l14-17h-7L-6-50h-5L0-70l11 20H6l13 17h-7l14 17h-9L32 1Z" fill="#244d65" />
      <path d="m0-68 11 18-8-3-6 2-7 1Zm-12 35 6-10 6 2 6-2 6 10-8-2-6 1Zm-5 17 8-10 8 4 7-3 11 9-11-2-8 3Z" fill="#82b7ce" />
      <path d="m-30 2 10-5 12 1 9-5 13 5 8-1 10 5Z" fill="#50829b" />
    </g>
  )
}

function Floodlights({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path d="M0 190V81m-6 109L0 87l7 103M-23 80h46" fill="none" stroke="#476884" strokeWidth="4.4" />
      <rect x="-29" y="67" width="58" height="23" rx="5" fill="#29435f" stroke="#7c9dbc" strokeWidth="2" />
      {[-20, -7, 7, 20].map(light => (
        <rect key={light} x={light - 4.7} y="72" width="9.4" height="12.4" rx="2.4" fill="#e0f7ff" />
      ))}
      <path d="M-23 82 23 82l74 141H-95Z" fill="#9ef1ff" opacity=".055" />
    </g>
  )
}

export function ArenaArt({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={id + '-sky'} x2=".28" y2="1">
          <stop stopColor="#101f43" />
          <stop offset="1" stopColor="#426f90" />
        </linearGradient>
        <linearGradient id={id + '-alpine'} x2=".19" y2=".98">
          <stop stopColor="#8aafc9" />
          <stop offset="1" stopColor="#325e80" />
        </linearGradient>
        <linearGradient id={id + '-ice'} x2=".18" y2="1">
          <stop stopColor="#93d7ed" />
          <stop offset=".39" stopColor="#d1f3ff" />
          <stop offset="1" stopColor="#a5e0f0" />
        </linearGradient>
        <linearGradient id={id + '-rail'} x2="0" y2="1">
          <stop stopColor="#e4f5ff" />
          <stop offset=".68" stopColor="#97bfd9" />
          <stop offset="1" stopColor="#779cbf" />
        </linearGradient>
        <linearGradient id={id + '-goal'} x2=".2" y2="1">
          <stop stopColor="#fa7f79" />
          <stop offset=".36" stopColor="#e34650" />
          <stop offset="1" stopColor="#be293e" />
        </linearGradient>
        <linearGradient id={id + '-puck'} x2=".22" y2="1">
          <stop stopColor="#3e5571" />
          <stop offset="1" stopColor="#1c293d" />
        </linearGradient>
        <pattern id={id + '-net'} width="8" height="7.5" patternUnits="userSpaceOnUse">
          <path d="M0 0h8m-8 7.5L8 0M0 0l8 7.5" fill="none" stroke="#e6f3ff" strokeWidth=".9" opacity=".83" />
        </pattern>
        <radialGradient id={id + '-light'}>
          <stop stopColor="#d5f8ff" stopOpacity=".7" />
          <stop offset=".42" stopColor="#9adfff" stopOpacity=".19" />
          <stop offset="1" stopColor="#92dcff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id + '-launch'}>
          <stop stopColor="#effdff" stopOpacity=".88" />
          <stop offset="1" stopColor="#effdff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M0 0h720v600H0Z" fill={`url(#${id}-sky)`} />
      <g fill="#c9e8ff">
        {skySpecks.map(([x, y], index) => <circle key={x} cx={x} cy={y} r={index % 5 === 0 ? 2.25 : 1.35} opacity={index % 3 === 0 ? .82 : .43} />)}
      </g>
      <circle cx="626" cy="49" r="44" fill={`url(#${id}-light)`} />
      <path d="M638 30a20 20 0 1 0 12 33 22 22 0 0 1-12-33" fill="#e8f6d9" />
      <path d="m0 159 84-58 37 20L196 60l36 36 28-13 57 39 38-26 57 36 72-74 44 40 28-12 67 47 33-12 64 34v55H0Z" fill="#294b6d" />
      <path d="m0 178 78-53 28 12 81-70 22 17 13 20 20-11 73 54 32-19 40 30 97-93 27 29 13 9 23-5 83 61 27-15 63 32v38H0Z" fill={`url(#${id}-alpine)`} />
      <path d="m154 97 33-30 22 17 13 20-19-9-11 4-8-12-14 10-16 5Zm296 2 34-34 27 29 13 9-19-3-18-15-15 16-9-7Z" fill="#accddd" opacity=".83" />
      <path d="M0 183q42-16 88-4t110-3 121 3q60 10 113 1t111-6 91 6q57-7 86 7v48H0Z" fill="#618fa9" />
      <path d="M0 189q52-10 107-2t144 0 178 1 137-1 154 1v51H0Z" fill="#7aa6be" />
      {firs.map(([x, y, scale]) => <Fir key={x} x={x} y={y} scale={scale} />)}
      <circle cx="73" cy="79" r="56" fill={`url(#${id}-light)`} />
      <circle cx="647" cy="79" r="56" fill={`url(#${id}-light)`} />
      <Floodlights x={73} />
      <Floodlights x={647} />
      <path d="M0 200Q360 177 720 200L720 600H0Z" fill={`url(#${id}-rail)`} />
      <path d="M0 201Q360 178 720 201" fill="none" stroke="#f3fbff" strokeWidth="5" />
      <path d="M0 207Q360 184 720 207" fill="none" stroke="#557eab" strokeWidth="3" opacity=".85" />
      <path d="M66 231Q360 211 654 231L720 362V600H0V362Z" fill={`url(#${id}-ice)`} />
      <path d="M0 345 61 225q299-22 598 0l61 120v21l-66-135q-294-20-588 0L0 366Z" fill="#8eaccc" />
      <path d="M0 366 66 231q294-20 588 0l66 135" fill="none" stroke="#edfaff" strokeWidth="3.5" />
      <path d="M75 232v-25m112 17v-25m116 22v-26m114 26v-26m116 29v-25m112 33v-25" stroke="#688fb4" opacity=".61" strokeWidth="1.8" />
      <path d="M0 428q360-49 720 0M38 287q322-26 644 0" fill="none" stroke="#729bd0" strokeWidth="3" opacity=".43" />
      <path d="M0 590q360-75 720 0" fill="none" stroke="#ee7384" strokeWidth="3.4" opacity=".55" />
      <path d="M122 327q38-9 116-11m237-8q62 2 105 10m-486 111q65-14 102-13m314-11q42 0 108 14m-584 92q68-15 122-15m407-3q67 3 114 17m-506 43q38-10 79-13m274 8q26 0 69 9"
        fill="none" stroke="#f4fcff" strokeWidth="3" strokeLinecap="round" opacity=".68" />
      <path d="M92 365l33-6m52 0 46-6m329 3 43 6m-436 98 47-5m317 4 40 5m-443 63 42-6m438 13 52 7"
        fill="none" stroke="#68b9d4" strokeWidth="2" strokeLinecap="round" opacity=".53" />
      <ellipse cx="360" cy="520" rx="142" ry="62" fill={`url(#${id}-launch)`} />
      <ellipse cx="360" cy="523" rx="80" ry="36" fill="none" stroke="#6fb9d4" strokeWidth="2.4" opacity=".66" />
      <circle cx="360" cy="523" r="4" fill="#498fab" opacity=".42" />
    </>
  )
}

export function GoalArt({
  goal, option, id, choice, status,
}: {
  goal: Goal
  option: string
  id: string
  choice: number
  status: 'correct' | 'wrong' | undefined
}) {
  const width = goal.halfOpening
  const signWidth = 2 * width + 12
  const bars = parseWeatherBars(option)
  const signTop = bars ? -187 : -136
  const signHeight = -62 - signTop
  const outline = `M${-width} 0l-6-13 17-46h${2 * width - 22}l17 46-6 13Z`
  const color = status === 'correct' ? '#adffc2' : status === 'wrong' ? '#ffb6aa' : '#7ea6c9'
  const fog = status === 'correct' ? '#76e7a1' : status === 'wrong' ? '#e45d6a' : '#5689b7'
  const line = status === 'correct' ? '#b1ffca' : status === 'wrong' ? '#ffc0b1' : '#e5f7ff'
  return (
    <g transform={`translate(${goal.x} ${GOAL_LINE})`} data-ice-goal={choice} data-ice-goal-state={status}>
      <ellipse cy="3" rx={width + 13} ry="12" fill="#517b9c" opacity=".28" />
      <path d={outline} fill="#355f81" stroke="#587c98" strokeWidth="3" />
      <path d={outline} fill={`url(#${id}-net)`} />
      <path d={`M${-width} 0l11-17h${2 * width - 22}l11 17M${-width + 11} -17v-42m${2 * width - 22} 42v-42`}
        stroke="#c3dbe9" strokeWidth="1.1" fill="none" opacity=".64" />
      <path d={`M${-width} 0v-39q0-8 8-8h${2 * width - 16}q8 0 8 8V0`}
        stroke={`url(#${id}-goal)`} strokeWidth="9.5" strokeLinecap="round" fill="none" />
      <path d={`M${-width + 2} -39q0-6 8-6h${2 * width - 20}q8 0 8 6`}
        stroke="#ffc0ad" strokeWidth="2" strokeLinecap="round" fill="none" opacity=".78" />
      <path d={`M${-width - 3} -20h6m-6 10h6 M${width - 3} -20h6m-6 10h6`}
        stroke="#f8efee" strokeWidth="4.4" />
      <path d="M-14-54v-15h28v15" fill="#36587b" />
      <rect x={-signWidth / 2} y={signTop} width={signWidth} height={signHeight} rx="14" fill="#193853" stroke={color} strokeWidth={status ? 3.8 : 2.2} />
      <rect x={2 - signWidth / 2} y={signTop + 2} width={signWidth - 4} height={signHeight - 4} rx="12" fill={fog} opacity={status ? .28 : .11} />
      {bars ? (
        <WeatherBars bars={bars} />
      ) : isWeather(option) ? (
        <g transform="translate(-27 -126) scale(1.6875)"><WeatherGlyph weather={option} /></g>
      ) : option === '⚑' ? (
        <g transform="translate(0 -98) scale(1.55)" stroke="#e9f8ff" strokeWidth="2.1" strokeLinecap="round">
          <path d="M-11 13v-27m0 0c9-5 13 6 23 2v14c-10 4-14-7-23-2Z" fill="#ffcf63" />
        </g>
      ) : (
        <text y="-84" textAnchor="middle" fill={line}
          className={option.length > 1 ? 'ice-goal-text ice-goal-text-pair' : 'ice-goal-text'}>{option}</text>
      )}
      {status && (
        <g transform={`translate(${signWidth / 2 - 1} ${signTop + 1})`}>
          <circle r="12" fill={color} stroke="#23435f" strokeWidth="2" />
          <path d={status === 'correct' ? 'm-5 0 3 4 7-8' : 'm-4-4 8 8m0-8-8 8'} fill="none" stroke="#233f4a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </g>
  )
}

const barColors: Record<Weather, string> = {
  sun: '#ffce60',
  cloud: '#c7dff6',
  rain: '#65c6f8',
  snow: '#a9efe6',
}

function WeatherBars({ bars }: { bars: { weather: Weather; count: number }[] }) {
  return (
    <g>
      <path d="M-63-100H63" stroke="#8babca" strokeWidth="1.6" />
      {bars.map(({ weather, count }, index) => (
        <g key={index} transform={`translate(${(index - 1) * 40} 0)`}>
          {Array.from({ length: count }, (_, level) => (
            <rect key={level} x="-14" y={-120 - 21 * level} width="28" height="17" rx="3" fill={barColors[weather]} />
          ))}
          <g transform="translate(-17 -98) scale(1.0625)"><WeatherGlyph weather={weather} /></g>
        </g>
      ))}
    </g>
  )
}

export function PenguinArt() {
  return (
    <g>
      <ellipse cy="4" rx="49" ry="10" fill="#547b9b" opacity=".27" />
      <path d="M-32-10v9m20-14v12m28-10v11m20-7v8M-39 0q1 4 7 4h26m17 0h24q8 0 9-4"
        stroke="#486589" strokeWidth="4.1" strokeLinecap="round" fill="none" />
      <path d="M-37-10q7-12 21-3l6 6v5h-28q-5-2 1-8Zm50-4q13-9 22 3 5 5 4 8H12q-2-4 1-11Z"
        fill="#f9a950" stroke="#6f4962" strokeWidth="2.3" />
      <path d="M-28-36q-9 2-15 12m17-19q-10 0-23 12m77-8q10 1 17 12m-14-19q8 1 18 10"
        fill="none" stroke="#1f3d5a" strokeWidth="9" strokeLinecap="round" />
      <path d="M-33-32q1-30 17-42h32q16 12 17 42v14q-33 20-66 0Z"
        fill="#4078b2" stroke="#243f62" strokeWidth="2.7" />
      <path d="M-31-33q31 12 62 0v7q-31 13-62 0Z" fill="#cfeeff" />
      <path d="M-32-25q32 12 64 0v4q-32 11-64 0Z" fill="#8bc8f1" />
      <path d="m0-54 3.1 6.1 6.6.9-4.9 4.8 1.2 6.6-6-3.1-6 3.1 1.2-6.6-4.9-4.8 6.6-.9Z"
        fill="#ffe594" stroke="#d4994d" strokeWidth="1.35" strokeLinejoin="round" />
      <path d="M-45-34q-7 10 0 14 8 4 13-6l2-5q-5-7-10-2Zm89-2q-7-5-12 3l2 7q5 9 12 4 7-6-2-14Z"
        fill="#ff8d83" stroke="#984c60" strokeWidth="2.25" />
      <path d="m-43-26 5-3m77-2 5 3" stroke="#ffd0b1" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M-31-69c-2-20 12-31 31-31s33 11 31 31C28-57 13-52 0-52s-28-5-31-17Z"
        fill="#263c59" stroke="#1c3049" strokeWidth="2.6" />
      <path d="M0-80c-7-12-26-6-25 7 0 11 12 17 25 17s25-6 25-17c1-13-18-19-25-7Z" fill="#fff2da" />
      <circle cx="-11" cy="-76" r="2.9" fill="#1d3046" />
      <circle cx="11" cy="-76" r="2.9" fill="#1d3046" />
      <circle cx="-10" cy="-77" r=".78" fill="#fff" />
      <circle cx="12" cy="-77" r=".78" fill="#fff" />
      <path d="M-6-69q6-6 12 0L0-63Z" fill="#ffaf59" stroke="#cc7844" strokeWidth="1.2" />
      <ellipse cx="-17" cy="-69" rx="3.8" ry="2.2" fill="#ff9ba0" opacity=".72" />
      <ellipse cx="17" cy="-69" rx="3.8" ry="2.2" fill="#ff9ba0" opacity=".72" />
      <path d="M-31-82c2-18 16-26 31-26s29 8 31 26c-19-10-43-10-62 0Z"
        fill="#6db6e3" stroke="#314e78" strokeWidth="2.5" />
      <path d="M-17-97q17-10 33 0" stroke="#a5e3fb" strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <path d="M26-81v10m-52-10v10" stroke="#79c5ef" strokeWidth="4.5" strokeLinecap="round" />
    </g>
  )
}

export function PuckArt({ id }: { id: string }) {
  return (
    <g className="ice-puck-art">
      <ellipse cy="11" rx="26" ry="9" fill="#2e5b7d" opacity=".30" />
      <path d="M-25-4v10c0 16 50 16 50 0V-4" fill="#1a2b42" stroke="#152237" strokeWidth="2" />
      <path d="M-20 5v3m9 0v3m11-3v4m11-4v3m9-5v3" stroke="#58728b" strokeWidth="1.7" strokeLinecap="round" opacity=".72" />
      <ellipse cy="-4" rx="25" ry="12" fill={`url(#${id}-puck)`} stroke="#152942" strokeWidth="2.3" />
      <path d="M-18-8q11-9 28-4" fill="none" stroke="#afcde3" strokeWidth="2.5" strokeLinecap="round" opacity=".8" />
    </g>
  )
}
