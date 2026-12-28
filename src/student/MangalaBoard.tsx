import { useLayoutEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import type { Flight } from './mangalaRules'
import './MangalaBoard.css'

type MangalaBoardProps = {
  board: number[]
  host: boolean
  enabled: boolean
  onMove: (pit: number) => void
  flight: Flight | null
  landed: number | null
}

type Point = readonly [number, number]

const wells = [0, 1, 2, 3, 4, 5]
const pitStones: readonly Point[] = [
  [28, 27], [72, 72], [70, 26], [27, 73], [50, 50], [50, 8],
  [51, 94], [14, 50], [86, 50], [33, 47], [64, 44], [47, 72],
]
const storeStones: readonly Point[] = [
  [30, 40], [70, 60], [70, 39], [31, 61], [50, 50], [50, 26],
  [51, 73], [17, 50], [84, 50], [18, 26], [82, 25], [18, 72],
  [82, 73], [34, 14], [66, 14], [34, 86], [66, 86], [52, 4],
  [51, 96], [20, 6], [80, 6], [20, 94], [80, 94], [50, 39],
]

function Pebble({ left, top, index }: { left: number; top: number; index: number }) {
  return <i className="mangala-board-pebble" style={{
    left: `${left}%`,
    top: `${top}%`,
    '--stone-turn': `${(index * 29 + 151) % 113 - 55}deg`,
  } as CSSProperties} />
}

function Pile({ count, pit, store = false }: { count: number; pit: number; store?: boolean }) {
  const slots = store ? storeStones : pitStones
  return (
    <span className="mangala-pile" aria-hidden="true" data-dense={count > 4}>
      {Array.from({ length: count }, (_, index) => {
        const [x, y] = slots[index % slots.length]
        const angle = pit * 2.3 + index * 4
        const shift = index >= slots.length ? 9 : 3
        return <Pebble key={index} index={index + pit}
          left={count === 1 ? 50 : x + Math.sin(angle) * shift}
          top={count === 1 ? 50 : y + Math.cos(angle) * shift} />
      })}
    </span>
  )
}

function MovingStones({ flight }: { flight: Flight }) {
  return Array.from({ length: flight.count }, (_, index) => {
    const few = flight.count <= 4
    const radius = flight.count === 1 ? 0 : few ? 36 : 37 * Math.sqrt(index / flight.count)
    const angle = few ? .65 + index * 2 * Math.PI / flight.count : index * 2.4
    return <Pebble key={index} index={index} left={50 + radius * Math.cos(angle)} top={50 + radius * Math.sin(angle)} />
  })
}

export function MangalaBoard({ board, host, enabled, onMove, flight, landed }: MangalaBoardProps) {
  const boardRef = useRef<HTMLElement>(null)
  const keyboardPit = useRef<number | null>(null)
  const movingRef = useRef<HTMLSpanElement>(null)
  const shadowRef = useRef<HTMLSpanElement>(null)
  const ownStart = host ? 0 : 7
  const otherStart = host ? 7 : 0
  const ownStore = ownStart + 6
  const otherStore = otherStart + 6

  // Klavye ile seçilen kuyu kilitlenirken odağın pencere dışına düşmesini önle.
  useLayoutEffect(() => {
    const field = boardRef.current
    if (!field || !enabled || keyboardPit.current === null) return
    const pit = keyboardPit.current
    keyboardPit.current = null
    if (document.activeElement !== field) return
    const next = field.querySelector<HTMLButtonElement>(`button[data-pit="${pit}"]:enabled`) ??
      field.querySelector<HTMLButtonElement>('button:enabled')
    next?.focus({ preventScroll: true })
  }, [enabled])

  useLayoutEffect(() => {
    const field = boardRef.current
    const moving = movingRef.current
    const shadow = shadowRef.current
    if (!flight || !field || !moving || !shadow) return

    const sourcePile = field.querySelector(`[data-pit="${flight.from}"] .mangala-pile`)
    const targetPile = field.querySelector(`[data-pit="${flight.to}"] .mangala-pile`)
    if (!sourcePile || !targetPile) return

    const origin = field.getBoundingClientRect()
    const center = (element: Element) => {
      const bounds = element.getBoundingClientRect()
      return {
        x: bounds.left + bounds.width / 2 - origin.left - field.clientLeft,
        y: bounds.top + bounds.height / 2 - origin.top - field.clientTop,
      }
    }
    const from = center(sourcePile)
    const to = center(targetPile)
    const lift = Math.min(58, Math.min(from.y, to.y) * .68, 24 + Math.hypot(to.x - from.x, to.y - from.y) * .17)
    const straight = flight.from === flight.to || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const points = [0, .16, .33, .5, .67, .84, 1].map((progress) => {
      const arc = straight ? 0 : Math.sin(progress * Math.PI)
      return {
        x: from.x + (to.x - from.x) * progress,
        y: from.y + (to.y - from.y) * progress,
        arc,
      }
    })
    const position = (x: number, y: number) => `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`
    const options = { duration: flight.duration, fill: 'both' } as const
    const flightAnimation = moving.animate(points.map(({ x, y, arc }) => ({
      visibility: 'visible',
      transform: `${position(x, y - lift * arc)} scale(${.82 + .34 * arc}) rotate(${-13 * arc}deg)`,
    })), options)
    const shadowAnimation = shadow.animate(points.map(({ x, y, arc }) => ({
      visibility: 'visible',
      opacity: .32 - .15 * arc,
      transform: `${position(x, y)} scale(${.72 + .38 * arc})`,
    })), options)
    return () => {
      flightAnimation.cancel()
      shadowAnimation.cancel()
    }
  }, [flight])

  function pit(index: number, place: number, own: boolean) {
    const count = board[index]
    const active = own && enabled && count > 0
    return (
      <button
        key={index}
        type="button"
        className={`mangala-well ${own ? 'mangala-own' : 'mangala-opponent'}`}
        data-pit={index}
        data-active={active}
        data-landed={landed === index}
        aria-label={`${own ? place + '. kuyun' : 'Rakibin ' + place + '. kuyusu'}, ${count} taş`}
        aria-disabled={!active}
        disabled={!active}
        onClick={event => {
          if (!active) return
          if (event.detail === 0) {
            keyboardPit.current = index
            boardRef.current?.focus({ preventScroll: true })
          }
          onMove(index)
        }}
      >
        <span className="mangala-count">{count}</span>
        <Pile count={count} pit={index} />
      </button>
    )
  }

  function store(index: number, own: boolean) {
    const count = board[index]
    return (
      <div
        className={`mangala-store ${own ? 'mangala-own' : 'mangala-opponent'}`}
        data-pit={index}
        data-landed={landed === index}
        role="group"
        aria-label={`${own ? 'Kalen' : 'Rakibin kalesi'}, ${count} taş`}
      >
        <span className="mangala-count">{count}</span>
        <Pile count={count} pit={index} store />
        <svg className="mangala-tower" aria-hidden="true" viewBox="0 0 24 24">
          <path fill="currentColor" d="M3 3h4v4h3V3h4v4h3V3h4v7l-3 3v5h2v3h-6v-5a2 2 0 0 0-4 0v5H4v-3h2v-5l-3-3z" />
        </svg>
      </div>
    )
  }

  return (
    <section className="mangala-board" ref={boardRef} tabIndex={-1} aria-label="Mangala tahtası">
      {store(otherStore, false)}
      <div className="mangala-pit-row mangala-upper">
        {wells.map((place) => pit(otherStart + 5 - place, 6 - place, false))}
      </div>
      <div className="mangala-pit-row mangala-lower">
        {wells.map((place) => pit(ownStart + place, place + 1, true))}
      </div>
      {store(ownStore, true)}
      {flight && (
        <span className="mangala-motion" aria-hidden="true">
          <span className="mangala-flight-shadow" ref={shadowRef} />
          <span
            className="mangala-flight"
            ref={movingRef}
            data-kind={flight.kind}
            data-tint={flight.to === ownStore ? 'aqua' : 'amber'}
            data-single={flight.count === 1}
            data-dense={flight.count > 12}
          >
            <MovingStones flight={flight} />
          </span>
        </span>
      )}
    </section>
  )
}
