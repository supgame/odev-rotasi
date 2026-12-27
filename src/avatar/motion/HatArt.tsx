import type { CSSProperties, ReactNode } from 'react'
import './hats.css'

type Point = readonly [x: number, y: number]
type HatDesign = { draw: ReactNode; tap: Point; tapSize?: number; tapColor?: string }

const cream = '#fff5cf'
const mint = '#c7ffe4'
const gold = '#ffda79'
const pink = '#ffd2e9'
const violet = '#e6c9ff'
const ink = '#343552'
const sparkle = 'M0-10Q1.6-2 8 0Q1.6 2 0 10Q-1.6 2-8 0Q-1.6-2 0-10Z'
const heart = 'M0 7C-4 4-10 0-8-5C-6-9-1-8 0-4C2-8 7-9 9-5C11 0 4 4 0 7Z'

const delay = (seconds: number) => ({ animationDelay: `${seconds}s` })

function Gleam({ at, size = 1, color = cream, phase = 0 }: {
  at: Point; size?: number; color?: string; phase?: number
}) {
  return (
    <g transform={`translate(${at.join(' ')}) scale(${size})`}>
      <path d={sparkle} fill={color} data-hat-motion="gleam" style={delay(phase)} />
    </g>
  )
}

function Stitch({ d, color, width = 3, phase = 0 }: {
  d: string; color: string; width?: number; phase?: number
}) {
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke={color} strokeOpacity=".32" strokeWidth={width} />
      <path d={d} stroke={color} strokeWidth={width} pathLength="100"
        data-hat-motion="stitch" style={delay(phase)} />
    </g>
  )
}

function EarTrail({ at, travel, phase, shape, color }: {
  at: Point; travel: Point; phase: number; shape: string; color: string
}) {
  const style = {
    ...delay(phase),
    '--hat-trail-x': `${travel[0]}px`,
    '--hat-trail-y': `${travel[1]}px`,
  } as CSSProperties
  return (
    <g transform={`translate(${at.join(' ')})`}>
      <path d={shape} fill={color} data-hat-motion="ear-trail" style={style} />
    </g>
  )
}

function FrogEye({ x, pupil, phase }: { x: number; pupil: number; phase: number }) {
  return (
    <g transform={`translate(${x} 88)`}>
      <circle r="22.3" fill="#77c94b" />
      <path d="M-18 0Q0 6 18 0" stroke="#365027" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <g data-hat-motion="blink" style={delay(phase)}>
        <circle r="21" fill="#fffef6" stroke="#3a2318" strokeWidth="2" />
        <g data-hat-motion="gaze">
          <circle cx={pupil} cy="3" r="11" fill="#22160f" />
          <circle cx={pupil + 4} cy="-3" r="4" fill="#fff" />
        </g>
      </g>
    </g>
  )
}

function Bloom({ at, phase, color, size = 1 }: { at: Point; phase: number; color: string; size?: number }) {
  return (
    <g transform={`translate(${at.join(' ')}) scale(${size})`}>
      <g data-hat-motion="bloom" style={delay(phase)}>
        <path d="M0-2C-8-2-9-8-4-8Q0-8 0-3C0-8 7-9 8-4Q8 0 3 1Q9 2 6 6Q3 9 0 4Q-2 9-6 6Q-9 2-3 1Z"
          fill={color} opacity=".82" />
        <circle r="2.6" fill={gold} />
      </g>
    </g>
  )
}

// Coordinates match the source WebP canvas, before the avatar's hat placement.
const designs: Record<string, HatDesign> = {
  cap: {
    draw: <>
      <g transform="translate(256 111)">
        <path d="M-25 2Q0-19 25 2L20 18Q0 27-20 18Z" fill="#293353" stroke={cream} strokeWidth="2.4" />
        <g data-hat-motion="plane">
          <path d="M-17 7l12-4-3-9 5-2 9 8 9-3q5-1 5 2t-5 4l-9 3-4 10-5 1 1-9-11 3z"
            fill={cream} stroke="#252d4b" strokeLinejoin="round" strokeWidth="1.4" />
        </g>
      </g>
      <Stitch d="M206 123Q223 120 231 120" color={cream} phase={-1.25} />
      <Stitch d="M281 114Q293 111 304 113" color={cream} phase={-0.15} />
    </>,
    tap: [300, 108],
  },
  pom: {
    draw: <>
      <path d="M256 112v32m-14-24 28 16m-28 0 28-16" stroke={cream} strokeOpacity=".62" strokeWidth="2.5" strokeLinecap="round" />
      <Gleam at={[256, 128]} size={1.1} color="#fff7e8" />
      <Stitch d="M188 155Q256 142 324 155" color={gold} width={3.5} phase={-2} />
    </>,
    tap: [256, 62],
  },
  earflap: {
    draw: <>
      <Stitch d="M175 156Q214 139 256 147Q298 139 337 156" color={cream} width={3.6} />
      <EarTrail at={[155, 201]} travel={[5, 18]} phase={-1.7} shape={sparkle} color={mint} />
      <EarTrail at={[357, 201]} travel={[-5, 18]} phase={-3.8} shape={sparkle} color={mint} />
    </>,
    tap: [256, 124],
  },
  cat: {
    draw: <>
      <EarTrail at={[166, 67]} travel={[21, 17]} phase={-1.2} shape={sparkle} color={cream} />
      <EarTrail at={[346, 68]} travel={[-21, 16]} phase={-3.4} shape={sparkle} color={pink} />
    </>,
    tap: [346, 77],
    tapSize: .8,
  },
  bunny: {
    draw: <>
      <EarTrail at={[178, 44]} travel={[16, 37]} phase={-.4} shape={heart} color="#e26490" />
      <EarTrail at={[334, 44]} travel={[-16, 37]} phase={-2.7} shape={heart} color="#ca5aaa" />
    </>,
    tap: [191, 71],
    tapSize: .8,
    tapColor: '#c84183',
  },
  bucket: {
    draw: <>
      <g transform="translate(256 116)" fill="none" strokeLinecap="round">
        <path d="M-22 2Q-15-6-7 2T8 2T23 2M-16 12Q-10 6-4 12T8 12T20 12"
          stroke={ink} strokeOpacity=".6" strokeWidth="6" />
        <path d="M-22 2Q-15-6-7 2T8 2T23 2M-16 12Q-10 6-4 12T8 12T20 12"
          data-hat-motion="wave" stroke={mint} strokeWidth="3" />
      </g>
    </>,
    tap: [293, 112],
    tapColor: '#f5fff8',
  },
  cowboy: {
    draw: <>
      <path d="M241 137Q256 128 271 137V149Q256 158 241 149Z" fill="#633e32" stroke="#ffbc68" strokeWidth="3" />
      <path d="M245 143H267M256 135V152" stroke="#ffbc68" strokeWidth="2" strokeLinecap="round" />
      <Gleam at={[256, 143]} size={.83} color="#fff0b3" />
      <Stitch d="M177 153Q208 145 233 143M279 143Q305 145 334 153" color="#f4b573" width={2.5} phase={-2} />
    </>,
    tap: [256, 142],
  },
  wizard: {
    draw: <>
      <Gleam at={[295, 55]} size={.85} phase={-4.9} />
      <Gleam at={[232, 75]} size={1.05} phase={-3.9} />
      <Gleam at={[256, 114]} size={1.45} phase={-2.9} />
      <Gleam at={[184, 138]} size={.95} phase={-1.9} />
      <Gleam at={[325, 138]} size={.95} phase={-.9} />
    </>,
    tap: [256, 112],
    tapSize: 1.15,
  },
  pirate: {
    draw: <>
      <Stitch d="M147 137Q189 168 215 107M297 107Q323 168 365 137" color={gold} phase={-1.75} />
      <Gleam at={[254, 94]} size={.64} color="#fff3c7" phase={-2.7} />
    </>,
    tap: [256, 78],
  },
  crown: {
    draw: <>
      <Gleam at={[196, 119]} size={1.05} color="#ceffad" phase={-4.55} />
      <Gleam at={[256, 108]} size={1.4} color="#fff0c8" phase={-3.15} />
      <Gleam at={[316, 119]} size={1.05} color="#ceffad" phase={-1.75} />
      <Stitch d="M201 158Q256 144 311 158" color="#fff5a8" width={3.2} phase={-3.4} />
    </>,
    tap: [256, 111],
    tapSize: 1.05,
  },
  pilot: {
    draw: <>
      <g fill="none" stroke="#fff5ce" strokeLinecap="round">
        <path d="M183 140l24-18m-16 23 24-18" strokeWidth="3.6" data-hat-motion="lens" />
        <path d="M294 136l20-16m-13 22 23-17" strokeWidth="3.6" data-hat-motion="lens" style={delay(-.8)} />
      </g>
      <Stitch d="M253 96Q251 105 253 118" color="#ffc18e" width={2.5} phase={-1} />
    </>,
    tap: [308, 135],
  },
  bear: {
    draw: <>
      <g transform="translate(256 131)" fill={cream}>
        <path d="M-10 7Q-10 3-6 2Q0-6 6 2Q10 3 10 7Q10 12 4 10Q0 8-4 10Q-10 12-10 7Z" />
        <circle cx="-12" cy="-2" r="3.5" />
        <circle cx="-5" cy="-9" r="3.5" />
        <circle cx="5" cy="-9" r="3.5" />
        <circle cx="12" cy="-2" r="3.5" />
        <Gleam at={[0, 4]} size={.6} color="#fff" phase={-2} />
      </g>
      <Gleam at={[178, 116]} size={.72} color="#eda467" phase={-3.5} />
      <Gleam at={[333, 116]} size={.72} color="#eda467" phase={-1.1} />
    </>,
    tap: [256, 130],
  },
  beret: {
    draw: <>
      <Stitch d="M173 145Q213 126 256 130Q295 129 338 147" color={cream} width={3.4} />
      <path d="M244 137Q247 121 269 116Q269 131 249 135Z" fill="#8de2bd" stroke="#294538" strokeWidth="2" />
      <Stitch d="M246 136L265 120" color="#e7fff5" phase={-2.1} />
    </>,
    tap: [258, 127],
  },
  straw: {
    draw: <>
      <Stitch d="M179 127Q222 116 291 123" color={cream} width={3.4} phase={-2.5} />
      <Gleam at={[318, 126]} size={1.2} color="#fff1bb" />
      <Gleam at={[340, 128]} size={.8} color={gold} phase={-1} />
    </>,
    tap: [319, 126],
  },
  bow_band: {
    draw: <>
      <Stitch d="M270 93Q288 88 302 95M329 106Q339 103 352 106" color={cream} width={3.3} />
      <Gleam at={[320, 109]} size={.56} color={pink} phase={-1.6} />
    </>,
    tap: [320, 109],
    tapSize: .54,
  },
  flower_crown: {
    draw: <>
      <Bloom at={[159, 143]} color="#fff7b8" phase={-4.8} size={.61} />
      <Bloom at={[183, 121]} color="#ffd1dc" phase={-4} size={.74} />
      <Bloom at={[211, 113]} color="#fff7de" phase={-3.2} size={.68} />
      <Bloom at={[256, 109]} color="#ffe0ed" phase={-2.4} size={1.04} />
      <Bloom at={[301, 113]} color="#fff7de" phase={-1.6} size={.68} />
      <Bloom at={[331, 121]} color="#ffd1dc" phase={-.8} size={.74} />
      <Bloom at={[351, 143]} color="#fff7b8" phase={0} size={.61} />
    </>,
    tap: [256, 108],
    tapSize: .71,
    tapColor: '#fff6ab',
  },
  party: {
    draw: <>
      <Gleam at={[291, 15]} size={.6} color={pink} phase={-3} />
      <Gleam at={[286, 32]} size={.53} color="#fff4ac" phase={-2.15} />
      <Gleam at={[280, 51]} size={.65} color="#fff" phase={-1.1} />
      <Gleam at={[301, 60]} size={.43} color={mint} />
    </>,
    tap: [278, 51],
    tapSize: .55,
  },
  chef: {
    draw: <>
      <g transform="translate(256 115)">
        <path d="M-14 17Q-12 29 0 30Q12 29 14 17Z" fill="#f7d9bf" stroke="#a05d68" strokeWidth="2.5" />
        <path d="M-8 13Q-14 7-8 2T-7-9M3 13Q-4 6 3 0T4-11" fill="none" stroke="#a05d68"
          strokeWidth="3.5" strokeLinecap="round" data-hat-motion="steam" />
      </g>
    </>,
    tap: [271, 120],
    tapColor: '#ba6577',
  },
  fire: {
    draw: <>
      <path d="M256 98C252 106 244 108 244 117A12 12 0 0 0 268 117C268 113 265 108 261 105Q262 113 258 114Q252 108 256 98Z"
        fill="#b4232b" stroke="#ffef96" strokeWidth="2" />
      <path d="M255 112C256 117 261 117 261 122A5 5 0 0 1 251 122Q251 117 255 112Z"
        fill="#ffe983" data-hat-motion="flame" />
      <Stitch d="M194 157Q245 146 318 157" color="#ffe6a0" width={3.5} phase={-1.3} />
    </>,
    tap: [256, 119],
    tapColor: '#fffaca',
  },
  grad: {
    draw: <>
      <Stitch d="M256 92L313 109Q337 116 348 127L350 149" color="#ffcc68" width={3.2} />
      <Gleam at={[351, 155]} size={.59} color={gold} phase={-3} />
      <Gleam at={[256, 123]} size={.8} color={violet} phase={-.4} />
    </>,
    tap: [256, 123],
  },
  viking: {
    draw: <>
      <Stitch d="M256 85V117M160 163Q256 124 352 163" color="#ebdefe" width={3.2} phase={-2.6} />
      <Gleam at={[256, 141]} size={.85} color="#fff1da" phase={-1.7} />
    </>,
    tap: [256, 141],
  },
  bike: {
    draw: <>
      <Stitch d="M163 159Q204 139 236 150M244 145Q256 142 268 145M276 150Q308 139 349 159"
        color={mint} width={5.5} phase={-1} />
      <Stitch d="M169 166Q211 151 239 158M246 154H266M273 158Q306 151 343 166"
        color="#f9e4aa" width={2.8} phase={-1.4} />
    </>,
    tap: [256, 152],
  },
  sailor: {
    draw: <>
      <g transform="translate(256 122)">
        <path d="M0-10V9M-6-3H6M-12 3Q-10 13 0 13Q10 13 12 3M-12 3l-3 3m27-3 3 3"
          fill="none" stroke="#293c66" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3.2" />
        <circle cy="-12" r="2.8" stroke="#293c66" strokeWidth="2.2" fill="none" />
      </g>
      <path d="M202 158Q214 152 226 156T250 156T274 156T298 156T313 159"
        fill="none" stroke={mint} strokeWidth="3.8" strokeLinecap="round" data-hat-motion="wave" />
    </>,
    tap: [255, 151],
    tapSize: .75,
    tapColor: '#edfff7',
  },
  frog: {
    draw: <>
      <FrogEye x={212} pupil={3} phase={0} />
      <FrogEye x={300} pupil={-3} phase={-.045} />
    </>,
    tap: [256, 134],
    tapSize: .88,
    tapColor: '#fff8b9',
  },
  tophat: {
    draw: <>
      <Stitch d="M173 122Q230 133 280 129" color={violet} width={3.4} phase={-1.6} />
      <Stitch d="M304 129Q316 129 337 123" color={violet} width={3.4} phase={-2.1} />
      <Gleam at={[214, 129]} size={.72} color={gold} phase={-4.1} />
      <Gleam at={[292, 128]} size={1.13} color="#fff5b3" phase={-2.2} />
    </>,
    tap: [292, 128],
  },
  dino: {
    draw: <>
      <Gleam at={[181, 91]} size={.62} color="#fff1b3" phase={-4.65} />
      <Gleam at={[217, 60]} size={.73} color="#fff1b3" phase={-4} />
      <Gleam at={[256, 48]} size={.84} color="#fff1b3" phase={-3.35} />
      <Gleam at={[295, 61]} size={.73} color="#fff1b3" phase={-2.7} />
      <Gleam at={[331, 89]} size={.62} color="#fff1b3" phase={-2.05} />
      <Stitch d="M178 137Q183 132 190 136M320 136Q329 132 335 137"
        color="#d6ffb9" width={3} phase={-2.7} />
    </>,
    tap: [256, 48],
    tapSize: .8,
  },
  propeller: {
    draw: <>
      <Stitch d="M166 151Q176 137 199 128M231 119Q244 115 251 115" color={cream} width={4} phase={-1.5} />
      <Stitch d="M266 114Q294 120 311 131M324 137Q339 147 349 159" color={mint} width={4} phase={-2.1} />
    </>,
    tap: [287, 139],
  },
  unicorn: {
    draw: <>
      <Stitch d="M232 96Q239 91 248 93" color="#ffadd5" width={3.3} phase={-4.5} />
      <Stitch d="M233 84Q239 79 247 81" color="#ffb493" width={3.3} phase={-3.9} />
      <Stitch d="M235 72Q240 68 245 69" color="#fffcc1" width={3.3} phase={-3.3} />
      <Stitch d="M237 59Q240 56 243 57" color="#bcffe0" width={3.1} phase={-2.7} />
      <Stitch d="M238 48Q240 46 242 46" color="#cbbcff" width={2.6} phase={-2.1} />
      <Bloom at={[178, 114]} color="#ffe1f4" phase={-2} size={.96} />
      <Stitch d="M254 102Q283 106 325 143" color={pink} width={3.4} phase={-.9} />
    </>,
    tap: [239, 93],
    tapSize: .65,
  },
}

const families = Object.keys(designs)

export function HatArt({ id, pulse }: { id: string; pulse: number }) {
  const name = id.startsWith('hat_') ? id.slice(4) : ''
  const family = families.find(candidate => name === candidate || name.startsWith(`${candidate}_`))
  if (!family) return null

  const { draw, tap, tapSize = 1, tapColor = cream } = designs[family]
  return (
    <svg className="hat-art" viewBox="0 0 512 512" preserveAspectRatio="none" width="100%" height="100%"
      aria-hidden="true" focusable="false">
      {draw}
      {pulse > 0 && (
        <g key={pulse} transform={`translate(${tap.join(' ')}) scale(${tapSize})`}>
          <path d={sparkle} fill={tapColor} data-hat-motion="tap" />
        </g>
      )}
    </svg>
  )
}
