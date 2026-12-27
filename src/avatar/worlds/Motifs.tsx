import type { CSSProperties, ReactNode } from 'react'

interface PlacedProps {
  x: number
  y: number
  size?: number
  turn?: number
  children: ReactNode
}

export function Placed({ x, y, size = 1, turn = 0, children }: PlacedProps) {
  return <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>{children}</g>
}

interface MotionProps extends PlacedProps {
  motion: string
  xTravel?: number
  yTravel?: number
  duration?: number
  phase?: number
  origin?: string
}

export function Motion({
  x, y, size, turn, children, motion, xTravel = 0, yTravel = 0, duration = 6, phase = 0, origin,
}: MotionProps) {
  const style = {
    '--world-motion': `world-${motion}`,
    '--world-duration': `${duration}s`,
    '--world-phase': `${-phase}s`,
    '--world-x': `${xTravel}px`,
    '--world-y': `${yTravel}px`,
    '--world-origin': origin,
  } as CSSProperties

  return (
    <Placed x={x} y={y} size={size} turn={turn}>
      <g className="av-world__motion" style={style}>{children}</g>
    </Placed>
  )
}

export function Glint({ color = '#fff5c9' }: { color?: string }) {
  return <path d="M0-4C.55-.9 1.4-.55 4 0 1.4.55.55.9 0 4-.55.9-1.4.55-4 0-1.4-.55-.55-.9 0-4Z" fill={color} />
}

export function Fish({ color = '#ffce75', fin = '#e96c66' }: { color?: string; fin?: string }) {
  return (
    <g strokeLinejoin="round">
      <path d="M-3 0-8-3-7 0-8 3Z" fill={fin} stroke="#514065" strokeWidth=".45" />
      <path d="M-5 0C-2-5 2-5 5-1S1 5-5 0Z" fill={color} stroke="#514065" strokeWidth=".45" />
      <path d="M-2-.5 1 .4-.6 2Z" fill={fin} /><circle cx="3" cy="-1.1" r=".62" fill="#26304c" />
    </g>
  )
}

export function Bird({ color = '#293959', light = '#fff4d9' }: { color?: string; light?: string }) {
  return (
    <g>
      <path d="M-7-2c3.7-.3 5.1.7 7.4 2.6C2.7.3 5.1-1.3 7-2.5 6.5.6 2.9 2.9-.7 2.5-2.9 1.3-4.5-.6-7-2Z" fill={color} />
      <path d="M-6-1.8c2.4 0 4.1.8 6.4 2.4C2.9 0 5.5-1.4 7-2.5 4.9.4 2.5 1.1.2 1.2-1.7.7-3.7-1.3-6-1.8Z" fill={light} />
    </g>
  )
}

export function Leaf({ color = '#e47736', vein = '#ffe1a0' }: { color?: string; vein?: string }) {
  return (
    <g>
      <path d="M-4 3c-1.8-1.4-1.7-3.4-.4-5l1.1 1.1L-2-4l1.3 1L2-5l.1 2.2 2-.1-.55 2.4 1.35.2C3.3 2.8-.7 4.1-4 3Z" fill={color} />
      <path d="M-5 4 2.4-3M-2 1l-.9-2M-.1-.7l2.2 0" stroke={vein} strokeWidth=".45" fill="none" strokeLinecap="round" />
    </g>
  )
}

export function Snowflake() {
  return (
    <path d="M0-4v8M-3.5-2l7 4M-3.5 2l7-4M-1-3l1 .9L1-3M-1 3l1-.9L1 3M-3.1-1l1.35 0-.25-1.2M3.1 1H1.75L2 2.2M-3.1 1h1.35L-2 2.2M3.1-1H1.75L2-2.2"
      fill="none" stroke="#fff9f2" strokeWidth=".62" strokeLinecap="round" />
  )
}

export function Firefly() {
  return (
    <g>
      <circle r="3.2" fill="#f7e98f" opacity=".18" /><circle r="1.8" fill="#ffef98" opacity=".43" />
      <circle r=".9" fill="#fffcd1" /><path d="M-2 0q-2-2-.4-2 .8.2 1.4 1M2 0q2-2 .4-2-.8.2-1.4 1" stroke="#fff8ba" strokeWidth=".45" fill="none" />
    </g>
  )
}

export function Bubble({ color = '#a35190', water = false }: { color?: string; water?: boolean }) {
  return (
    <g>
      <circle r="4" fill={water ? '#a3fbf4' : '#fff8ff'} fillOpacity=".27" stroke={color} strokeWidth=".56" />
      <path d="M-2.9-1A3.15 3.15 0 0 1-.95-2.9" stroke="#fffdf6" strokeWidth=".65" strokeLinecap="round" fill="none" />
      <path d="M2.65.7q-.37 1.3-1.64 1.98" stroke={water ? '#8fffde' : '#eb83a6'} strokeWidth=".55" strokeLinecap="round" fill="none" />
      <circle cx="-2.95" cy=".3" r=".27" fill="#fff" />
    </g>
  )
}

export function Rocket() {
  return (
    <g strokeLinejoin="round">
      <path d="M-4 2c-2-.5-3 1.5-4.4 3 1.9.1 4.5-.3 5.2-2.2Z" fill="#ffd286" />
      <path d="M-3 1-5-.1-3.5-2 0-2M-2 1-2.4 3.6.2 3.1 1.5.5" fill="#f487a4" stroke="#554177" strokeWidth=".52" />
      <path d="M-4 2C-4-2 1-5 6-4 5 .2 1.5 3.4-3 3Z" fill="#fff1d0" stroke="#554177" strokeWidth=".56" />
      <path d="M2.5-3.9 4.6-.8 6-4Z" fill="#f487a4" />
      <circle cx=".55" cy="-.6" r="1.35" fill="#87d2df" stroke="#554177" strokeWidth=".53" />
    </g>
  )
}

export function PaperPlane() {
  return (
    <g stroke="#4e6994" strokeWidth=".5" strokeLinejoin="round">
      <path d="M-7-1 7-4 1.5 4-1 .9-4.4 2.4-3.7.4Z" fill="#fff6dc" />
      <path d="M-3.7.4 7-4-1 .9-4.4 2.4Z" fill="#abcedf" />
    </g>
  )
}

export function Butterfly({ color = '#f9b152' }: { color?: string }) {
  return (
    <g stroke="#764265" strokeWidth=".5">
      <path d="M0 1C-9 1-6-8-2-5-.3-3 0-1 0 1ZM0 1C8-1 6-8 2-5 .4-3 0-1 0 1ZM0 1C-7-.1-5 5-2 4-.5 3 0 2 0 1ZM0 1C7-1 5 5 2 4 .5 3 0 2 0 1Z" fill={color} />
      <path d="M0 2.5V-1.3L-1.1-3M0-1.3 1.15-3" fill="none" strokeLinecap="round" />
    </g>
  )
}

export function Flower({ color = '#f38e9c' }: { color?: string }) {
  return (
    <g>
      <path d="M0 6Q-.9 2 0 0M0 4q1.25-2.25 2.8-1.5-.8 1.55-2.8 1.5M-.25 4.4Q-2.8 2-3 3.5q1.1 1.2 2.75.9" fill="#578f68" stroke="#386f55" strokeWidth=".42" />
      <path d="M0-1.22Q-1.8-4 0-4.45 1.9-4.4 1-2q3.2-1.2 3.05.7-.45 1.6-2.6 1.48 1.65 2.2 0 2.62-1.42.25-2.05-1.72Q-2.3 3-3.25 1.76-4 .4-1.6-.25-3.9-1-3-2.45-1.85-3.55 0-1.22Z" fill={color} />
      <circle cx=".12" cy="-.55" r=".88" fill="#fce09c" />
    </g>
  )
}

export function Candy({ color = '#ee759b' }: { color?: string }) {
  return (
    <g stroke="#a75781" strokeWidth=".42" strokeLinejoin="round">
      <path d="M-2.4-.6-6.8-2.1-6 0l-.8 2.1 4.4-1.5M2.4-.6l4.4-1.5L6 0l.8 2.1L2.4.6" fill="#fff2d1" />
      <path d="M-3.5 0c0-3.7 7-3.7 7 0s-7 3.7-7 0Z" fill={color} />
      <path d="M-2.3-1.1q2-1.5 3.8 0" fill="none" stroke="#fff1e0" strokeLinecap="round" />
    </g>
  )
}

export function GoldStar() {
  return (
    <g>
      <path d="m0-5 1.55 3 3.3.42L2.5.7l.6 3.25L0 2.4l-3.1 1.55.6-3.25-2.35-2.28 3.3-.42Z" fill="#ffe7a1" stroke="#a6652b" strokeWidth=".65" strokeLinejoin="round" />
      <path d="M0-3.35-.95-1.45-2.9-1.2" fill="none" stroke="#fffbe2" strokeWidth=".61" strokeLinecap="round" />
    </g>
  )
}

export function Kite() {
  return (
    <g stroke="#704d82" strokeWidth=".45" strokeLinejoin="round">
      <path d="M0 4c-1 3 4.2 3.6 2.9 6S1 12 2.8 13.7" strokeLinecap="round" fill="none" />
      <path d="M3.1 8.3 1.2 6.8 1.45 9.4 4.6 9.7ZM2.5 12l-1.7.6 2.2.9 1.4-1.1Z" fill="#f6a587" />
      <path d="M0-5 4.1-1 0 5-4.1-1Z" fill="#fff1b6" />
      <path d="M0-5 0 5-4.1-1Z" fill="#f08da5" />
      <path d="M-4.1-1q4.2-1.1 8.2 0" fill="none" />
    </g>
  )
}

export function Pinwheel() {
  return (
    <g stroke="#7a5d97" strokeWidth=".35" strokeLinejoin="round">
      <path d="M0 0Q1.6-3 0-5.6L4.2-4.2Q3.5-.7 0 0ZM0 0Q3 1.6 5.6 0L4.2 4.2Q.7 3.5 0 0ZM0 0Q-1.6 3 0 5.6L-4.2 4.2Q-3.5.7 0 0ZM0 0Q-3-1.6-5.6 0L-4.2-4.2Q-.7-3.5 0 0Z"
        fill="#ffd395" />
      <path d="M0 0Q3 1.6 5.6 0L4.2 4.2Q.7 3.5 0 0ZM0 0Q-3-1.6-5.6 0L-4.2-4.2Q-.7-3.5 0 0Z" fill="#e997ba" />
      <circle r=".89" fill="#fff6dc" />
    </g>
  )
}
