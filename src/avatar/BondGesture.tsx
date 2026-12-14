// Dokunuşun el/nesne çizimi: çocuk çiziminin 512 koordinatında, aynı kutuyla (kidStyle) ölçeklenir.
import { useId, type CSSProperties } from 'react'
import type { Gesture } from './bond'

const LINE = '#4a2618'
const SHADE = '#7a3b22'
// Bilek çizgisi (409,390)-(426,411).
/** İşaret eli tek kontur: işaret parmağı elin parçası (uç 472,361), altında üç kıvrık parmak. */
const POINT = 'M408 389C413 380 424 373 436 373C446 371 456 360 464 356C471 353 477 360 471 366C465 372 457 378 451 385C462 385 466 394 458 398C465 401 462 411 453 410C456 420 443 424 435 421C431 419 428 415 426 411Z'

function PointHand({ skin }: { skin: string }) {
  const id = useId()
  return <g strokeLinecap="round" strokeLinejoin="round">
    <radialGradient id={id} gradientUnits="userSpaceOnUse" cx="440" cy="396" r="34">
      <stop offset="0" stopColor="#fff" stopOpacity=".24" />
      <stop offset="1" stopColor="#fff" stopOpacity="0" />
    </radialGradient>
    <path d={POINT} fill={skin} />
    <path d={POINT} fill={`url(#${id})`} />
    {/* Dış çizgi bilek tarafında açık kalır (sondaki Z atılır): el koldan kopuk görünmesin. */}
    <path d={POINT.slice(0, -1)} fill="none" stroke={LINE} strokeWidth="2" />
    {/* Kıvrık parmak araları ve üstlerine kapanan başparmak; bileğe kadar uzanmaz. */}
    <g fill="none" stroke={LINE} strokeWidth="1.85" opacity=".78">
      <path d="M458 398Q452 397 446 399M453 410Q448 408 442 409" />
      <path d="M429 386C434 386 439 389 442 392C445 397 442 402 437 400C434 398 432 398 430 398" />
    </g>
  </g>
}

/** Avuçtaki oyuncak top: şeritler döner, ışık ve gölge yerinde kalır. */
function Ball({ playing }: { playing: boolean }) {
  const id = useId()
  return <g strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="0" cy="19" rx="16" ry="4" fill={SHADE} opacity=".35" />
    <clipPath id={`${id}c`}><circle r="20" /></clipPath>
    <radialGradient id={`${id}s`} gradientUnits="userSpaceOnUse" cx="-7" cy="-8" r="31">
      <stop offset=".45" stopColor="#3a1408" stopOpacity="0" />
      <stop offset="1" stopColor="#3a1408" stopOpacity=".45" />
    </radialGradient>
    <g clipPath={`url(#${id}c)`}>
      <g className={playing ? 'av-bond-ball-playing' : undefined}>
        <circle r="21" fill="#e5443a" />
        <path d="M-22-9Q0 3 22-11V3Q0 17-22 5Z" fill="#ffd23f" />
        <path d="M-22 5Q0 17 22 3V24H-22Z" fill="#3679d8" />
      </g>
    </g>
    <circle r="20" fill={`url(#${id}s)`} />
    <circle r="20" fill="none" stroke={LINE} strokeWidth="2.4" />
    <path d="M-13-6Q-10-13-2-14" fill="none" stroke="#fff" strokeWidth="4" opacity=".85" />
    <circle cx="-13.5" cy="1" r="1.8" fill="#fff" opacity=".8" />
  </g>
}

function Apple() {
  return <g stroke={LINE} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="0" cy="20" rx="17" ry="4" fill={SHADE} opacity=".35" stroke="none" />
    <path d="M0-12C9-21 22-14 21 0C20 14 10 23 0 18C-10 23-20 14-21 0C-22-14-9-21 0-12Z" fill="#d93a30" />
    <path d="M10-13C20-6 19 12 8 18C13 8 15-4 10-13Z" fill="#9d1f24" opacity=".65" stroke="none" />
    <path d="M-13-6Q-10-12-3-11" fill="none" stroke="#ffd0bd" strokeWidth="4" />
    <path d="M0-12Q0-20 5-25" fill="none" />
    <path d="M3-20Q11-28 19-21Q11-14 3-20Z" fill="#5fa63f" />
  </g>
}

function Flower() {
  return <g stroke={LINE} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="-2" cy="22" rx="18" ry="3.5" fill={SHADE} opacity=".3" stroke="none" />
    <path d="M-20 24Q-6 20 2 4" fill="none" stroke="#3f7f36" strokeWidth="5" />
    <path d="M-9 17Q-9 4-24 7Q-21 20-9 17Z" fill="#6bb04a" />
    <g transform="translate(4 -3)">
      {[0, 72, 144, 216, 288].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 0C-14-8-12-23 0-21C12-23 14-8 0 0Z" fill="#f48bb8" />)}
      <circle r="7" fill="#ffd34d" />
      <path d="M-3-2Q0-4 3-2" fill="none" stroke="#fff3b0" strokeWidth="2" />
    </g>
  </g>
}

export function BondGesture({ gesture, at, skin, playing, style }: {
  gesture: Gesture
  /** Nesnenin merkezi (512 koordinatı). */ at?: [number, number]
  /** Ten rengi (# olmadan, manifestteki gibi). */ skin?: string
  playing: boolean
  style: CSSProperties
}) {
  if (gesture === 'lean' || gesture === 'perch') return null
  const tone = `#${(skin ?? 'e0ac80').replace('#', '')}`
  return <svg className="av-bond-gesture" viewBox="0 0 512 512" style={style} aria-hidden="true">
    {gesture === 'point' ? <PointHand skin={tone} />
      : at && <g transform={`translate(${at[0]} ${at[1]})`}>
        {gesture === 'ball' ? <Ball playing={playing} />
          : <g className={playing ? 'av-bond-prop-playing' : undefined}>{gesture === 'apple' ? <Apple /> : <Flower />}</g>}
      </g>}
  </svg>
}
